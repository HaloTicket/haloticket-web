// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PaymentCallback from "../../src/features/tickets/PaymentCallback";

const api = vi.hoisted(() => ({
  verifyPaymentStatus: vi.fn(),
  confirmVnPayReturn: vi.fn(),
  getBookingById: vi.fn(),
  getResalePurchaseStatus: vi.fn(),
}));

vi.mock("../../src/services/paymentApi", () => ({
  paymentApi: { verifyPaymentStatus: api.verifyPaymentStatus, confirmVnPayReturn: api.confirmVnPayReturn },
}));
vi.mock("../../src/services/bookingApi", () => ({ bookingApi: { getBookingById: api.getBookingById } }));
vi.mock("../../src/services/marketplaceApi", () => ({ marketplaceApi: { getResalePurchaseStatus: api.getResalePurchaseStatus } }));

function renderAt(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/payment/callback${search}`]}>
      <PaymentCallback />
    </MemoryRouter>
  );
}

/** chạy hết vòng thăm dò 10 lần cách nhau 1 giây */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(12000);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  api.verifyPaymentStatus.mockReset();
  api.confirmVnPayReturn.mockReset();
  api.getBookingById.mockReset();
  api.getResalePurchaseStatus.mockReset().mockResolvedValue(null);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PaymentCallback", () => {
  it("payment not confirmed within the polling window is shown as processing, not as a failure", async () => {
    api.verifyPaymentStatus.mockResolvedValue({ status: "PENDING" });

    renderAt("?bookingId=b-1");
    await settle();

    expect(screen.getByText("Giao dịch đang được xử lý")).toBeTruthy();
    expect(screen.queryByText("Thanh toán thất bại")).toBeNull();
    expect(screen.queryByText(/payment-service/)).toBeNull();
    expect(screen.getByRole("button", { name: "Xem vé của tôi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kiểm tra lại" })).toBeTruthy();
  });

  it("a declined VNPay code is still a failure", async () => {
    renderAt("?vnp_ResponseCode=24&vnp_TxnRef=b-1");
    await settle();

    expect(screen.getByText("Thanh toán thất bại")).toBeTruthy();
    expect(api.verifyPaymentStatus).not.toHaveBeenCalled();
  });

  it("shows a successful VNPay return with a missing order as needing reconciliation", async () => {
    api.getBookingById.mockResolvedValue(null);

    renderAt("?vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=b-1");
    await settle();

    expect(screen.getByText(/Chưa tìm thấy đơn tương ứng/)).toBeTruthy();
    expect(api.confirmVnPayReturn).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Thử lại thanh toán" })).toBeNull();
  });

  it("verifies the signed VNPay reference and accepts an already confirmed transaction", async () => {
    api.getBookingById.mockResolvedValue({ id: "b-1", bookingCode: "HALO-1" });
    api.confirmVnPayReturn.mockResolvedValue({ RspCode: "02" });
    api.verifyPaymentStatus.mockResolvedValue({ status: "SUCCESS" });

    renderAt("?vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=b-1&bookingId=other");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(api.getBookingById).toHaveBeenCalledWith("b-1");
    expect(api.verifyPaymentStatus).toHaveBeenCalledWith("b-1");
    expect(screen.getByText("Thanh toán thành công!")).toBeTruthy();
  });

  it("checks the transfer of a resale order after a successful VNPay confirmation", async () => {
    api.getBookingById.mockResolvedValue(null);
    api.getResalePurchaseStatus
      .mockResolvedValueOnce({ transactionId: "resale-1", status: "PAYMENT_PROCESSING" })
      .mockResolvedValueOnce({ transactionId: "resale-1", status: "COMPLETED" });
    api.confirmVnPayReturn.mockResolvedValue({ RspCode: "00" });

    renderAt("?vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=resale-1");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(api.verifyPaymentStatus).not.toHaveBeenCalled();
    expect(screen.getByText("Vé mới đã được cấp vào Vé của tôi.")).toBeTruthy();
  });

  it("a confirmed payment shows success", async () => {
    api.verifyPaymentStatus.mockResolvedValue({ status: "SUCCESS" });
    api.getBookingById.mockResolvedValue({ bookingCode: "HALO-1" });

    renderAt("?bookingId=b-1");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getByText("Thanh toán thành công!")).toBeTruthy();
  });
});
