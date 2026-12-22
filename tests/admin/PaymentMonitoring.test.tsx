// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import PaymentMonitoring from "@/features/admin/PaymentMonitoring";
import { setLanguage } from "@/i18n";
import { payoutApi } from "@/services/payoutApi";
import type { AdminFinanceSummary, AdminPayoutDetail, AdminPayoutRow } from "@/types";
import { writeAdminExcel } from "@/utils/adminExcel";

vi.mock("@/services/payoutApi", () => ({
  payoutApi: { getAdminPayoutQueue: vi.fn(), getAdminFinanceSummary: vi.fn(), getAdminPayout: vi.fn(), approvePayout: vi.fn(), verifyAdminPayoutAccount: vi.fn() },
}));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: vi.fn() }));
vi.mock("@/features/organizer/finance/FinanceInsights", () => ({
  FinanceCharts: ({ title, bars }: { title: string; bars: { first: number }[] }) => <div>{title} · {bars[0]?.first}</div>,
}));

const row = (index: number, status = "COMPLETED"): AdminPayoutRow => ({
  id: `request-${index}`, eventId: `event-${index}`, eventName: `Sân khấu ${index}`,
  organizerUserId: "private-id", organizerName: index % 2 ? "Đoàn Kịch Sao" : "Nhà hát khác",
  grossAmount: index * 1000, platformFee: 0, netAmount: index * 1000, requestType: "FINAL_SETTLEMENT",
  status, createdAt: "2026-11-10T20:03:39", updatedAt: "2026-11-10T20:03:39",
  transferredAt: status === "COMPLETED" ? "2026-11-11T09:00:00" : undefined,
  maskedAccountNumber: "•••• 9999", bankNameSnapshot: "Metadata only",
});

const summary: AdminFinanceSummary = {
  collectedRevenue: "48000", platformFees: "0", paidAmount: "19000", heldAmount: "0", processingAmount: "29000",
  countsByStatus: { PENDING: 1, DISPUTE: 1, APPROVED: 1 },
};

const detail = (payout: AdminPayoutRow, actions: string[]): AdminPayoutDetail => ({
  ...payout, timeline: [], allowedActions: actions,
});

async function setup(rows: AdminPayoutRow[], initialEntry = "/admin/finance") {
  await setLanguage("vi");
  vi.mocked(payoutApi.getAdminPayoutQueue).mockResolvedValue(rows);
  vi.mocked(payoutApi.getAdminFinanceSummary).mockResolvedValue(summary);
  render(<MemoryRouter initialEntries={[initialEntry]}><PaymentMonitoring /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("merges old links, opens charts on demand, and keeps overview totals independent of filters", async () => {
  await setup([row(1, "PENDING"), row(2, "APPROVED"), row(3, "DISPUTE"), row(4)], "/admin/finance?tab=overview");
  const table = await screen.findByRole("table");
  await within(table).findByText("Sân khấu 4");
  expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  expect(screen.queryByText(/Giải ngân theo ngày ·/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mở rộng" }));
  expect(screen.getByText("Giải ngân theo ngày · 4000")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Đang giữ \/ xử lý/ }));
  expect(within(table).queryByText("Sân khấu 4")).not.toBeInTheDocument();
  expect(within(table).getByText("Sân khấu 3")).toBeVisible();
  expect(screen.getByText("19.000 ₫")).toBeVisible();
  expect(screen.getByText("Giải ngân theo ngày · 4000")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Đang giữ \/ xử lý/ }));
  expect(within(table).getByText("Sân khấu 4")).toBeVisible();

  const status = screen.getByRole("combobox", { name: "Trạng thái xử lý" });
  expect(status).toBeVisible();
  expect(status.closest(".blog-filter-fields")).not.toBeNull();
  fireEvent.change(status, { target: { value: "APPROVED" } });
  expect(within(table).queryByText("Sân khấu 3")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Từ số tiền" }), { target: { value: "2000" } });
  fireEvent.change(screen.getByLabelText("Ngày gửi đến ngày"), { target: { value: "2026-11-10" } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  expect(within(table).getByText("Sân khấu 2")).toBeVisible();
  expect(within(table).queryByText("Sân khấu 3")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await waitFor(() => expect(payoutApi.getAdminFinanceSummary).toHaveBeenCalledTimes(2));
  expect(await within(table).findByText("Sân khấu 2")).toBeVisible();
  expect(within(table).queryByText("Sân khấu 3")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
  expect(within(table).getByText("Sân khấu 3")).toBeVisible();
});

it("sorts and pages the filtered list and exports all matches without financial account fields", async () => {
  await setup(Array.from({ length: 60 }, (_, index) => row(index + 1)));
  const table = await screen.findByRole("table");
  await within(table).findByText("Sân khấu 1");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "doan kich sao" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(within(table).queryByText("Sân khấu 2")).not.toBeInTheDocument();
  fireEvent.click(within(table).getByRole("button", { name: "Số tiền" }));
  expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Sân khấu 1");
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Sân khấu 21");
  expect(within(within(table).getAllByRole("row")[1]).getAllByRole("cell")[0]).toHaveTextContent("11");
  expect(within(table).queryByText("private-id")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledTimes(1));
  const rows = vi.mocked(writeAdminExcel).mock.calls[0][0];
  expect(rows).toHaveLength(31);
  expect(rows[30]).toContain("request-59");
  expect(rows.flat()).not.toContain("•••• 9999");
  expect(rows.flat()).not.toContain("Metadata only");
  expect(within(table).getByRole("separator", { name: /Mã yêu cầu/ })).toBeInTheDocument();
});

it("requires bank review before approval and sends the selected payout ID", async () => {
  const request = row(43, "PENDING");
  vi.mocked(payoutApi.getAdminPayout).mockResolvedValue({
    ...detail(request, ["VERIFY_ACCOUNT", "DISPUTE", "REJECT"]), payoutAccountVerified: false,
  });
  vi.mocked(payoutApi.verifyAdminPayoutAccount).mockResolvedValue(undefined);
  await setup([], "/admin/finance?payoutId=request-43");
  const save = await screen.findByRole("button", { name: "Ghi nhận đã xác minh" });
  expect(save).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Phê duyệt yêu cầu" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Mã tham chiếu xác minh"), { target: { value: "bank-reference" } });
  vi.mocked(payoutApi.getAdminPayout).mockResolvedValue({
    ...detail(request, ["APPROVE", "DISPUTE", "REJECT"]), payoutAccountVerified: true,
  });
  fireEvent.click(save);
  expect(await screen.findByRole("button", { name: "Phê duyệt yêu cầu" })).toBeVisible();
  expect(payoutApi.verifyAdminPayoutAccount).toHaveBeenCalledWith("private-id", "bank-reference", "request-43");
  expect(payoutApi.approvePayout).not.toHaveBeenCalled();
});

it("opens a linked payout even outside the filtered queue and refreshes both datasets after approval", async () => {
  const request = { ...row(42, "PENDING"), payoutAccountVerified: true };
  vi.mocked(payoutApi.getAdminPayout).mockResolvedValue(detail(request, ["APPROVE", "DISPUTE", "REJECT"]));
  vi.mocked(payoutApi.approvePayout).mockResolvedValue({ ...request, status: "APPROVED" });
  await setup([], "/admin/finance?tab=requests&status=COMPLETED&payoutId=request-42");
  expect(await screen.findByRole("heading", { name: "Sân khấu 42" })).toBeVisible();
  expect(payoutApi.getAdminPayout).toHaveBeenCalledWith("request-42");
  fireEvent.click(screen.getByRole("button", { name: "Phê duyệt yêu cầu" }));
  const dialog = screen.getByRole("dialog", { name: "Phê duyệt yêu cầu rút tiền" });
  expect(payoutApi.approvePayout).not.toHaveBeenCalled();
  vi.mocked(payoutApi.getAdminPayout).mockResolvedValue(detail({ ...request, status: "APPROVED" }, ["RECORD_TRANSFER"]));
  fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận phê duyệt" }));
  expect(await screen.findByRole("button", { name: "Xác nhận chuyển tiền" })).toBeVisible();
  await waitFor(() => expect(payoutApi.getAdminFinanceSummary).toHaveBeenCalledTimes(2));
  expect(payoutApi.getAdminPayoutQueue).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Quay lại danh sách" }));
  expect(screen.getByRole("heading", { name: "Quản lý tài chính" })).toBeVisible();
});

it("shows a retryable queue error independently of the summary and handles an empty retry", async () => {
  await setLanguage("vi");
  vi.mocked(payoutApi.getAdminPayoutQueue).mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue([]);
  vi.mocked(payoutApi.getAdminFinanceSummary).mockResolvedValue(summary);
  render(<MemoryRouter><PaymentMonitoring /></MemoryRouter>);
  expect(await screen.findByText("Không thể tải yêu cầu tài chính. Vui lòng thử lại.")).toBeVisible();
  expect(screen.getByText("19.000 ₫")).toBeVisible();
  expect(screen.getByRole("button", { name: "Xuất Excel" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Chưa có yêu cầu rút tiền.")).toBeVisible();
});

it("shows recorded completion separately when a legacy transfer time precedes submission", async () => {
  const payout = {
    ...row(5),
    organizerName: "Đoàn Kịch Sao",
    transferredAt: "2026-11-10T13:13:19",
    updatedAt: "2026-11-10T20:13:21",
    transferReference: "BANK-REF",
  };
  vi.mocked(payoutApi.getAdminPayout).mockResolvedValue({
    ...detail(payout, []),
    timeline: [
      { status: "PENDING", occurredAt: payout.createdAt },
      { status: "COMPLETED", occurredAt: payout.transferredAt },
    ],
    accountSnapshot: { bankName: "Ngân hàng kiểm thử", accountHolder: "BTC", accountNumberMasked: "•••• 1234" },
  });
  await setup([payout], "/admin/finance?payoutId=request-5");
  expect(await screen.findByRole("heading", { name: "Sân khấu 5" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Chi tiết yêu cầu rút tiền" })).toBeVisible();
  expect(screen.getByText("Ghi nhận chi trả lúc")).toBeVisible();
  expect(screen.getByText("Giờ chuyển lưu trong hồ sơ cũ")).toBeVisible();
  expect(screen.getByText("Ghi nhận đã chi trả")).toBeVisible();
  expect(screen.getByText("BANK-REF")).toBeVisible();
  expect(screen.getByText("•••• 1234")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Xem biên nhận" })).not.toBeInTheDocument();
});
