// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@/i18n";
import OrderReconciliation from "@/features/admin/OrderReconciliation";
import { adminNavGroups } from "@/features/admin/components/AdminSidebar";
import { PATHS } from "@/routes/paths";

const api = vi.hoisted(() => ({
  getSummary: vi.fn(),
  getExceptions: vi.fn(),
  resolveException: vi.fn(),
  republishConfirmed: vi.fn(),
  getPaidWithoutTickets: vi.fn(),
  getStockDiscrepancies: vi.fn(),
  fixStock: vi.fn(),
}));
vi.mock("@/services/adminReconciliationApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/adminReconciliationApi")>();
  return { ...actual, adminReconciliationApi: api };
});
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));
const excelMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: excelMock }));

const exception: import("@/services/adminReconciliationApi").PaymentExceptionItem = {
  id: "11111111-2222-3333-4444-555555555555", bookingId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", bookingCode: "HT-1001",
  paymentId: "99999999-8888-7777-6666-555555555555", kind: "LATE_PAYMENT_NO_STOCK", amount: 500000, provider: "VNPAY",
  status: "OPEN", detail: "no stock", createdAt: "2026-10-30T01:00:00Z",
};
const page = (items: import("@/services/adminReconciliationApi").PaymentExceptionItem[] = [exception], total = items.length) => ({ items, total, page: 0, size: 10 });

async function openExceptionResolveDialog() {
  render(<OrderReconciliation />);
  const viewBtn = await screen.findByRole("button", { name: "Xem" });
  fireEvent.click(viewBtn);
  const detailDialog = await screen.findByRole("dialog");
  fireEvent.click(within(detailDialog).getByRole("button", { name: "Đánh dấu đã xử lý" }));
  return screen.findByRole("alertdialog");
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  Object.values(toasts).forEach((f) => f.mockReset());
  excelMock.mockReset();
  excelMock.mockResolvedValue(undefined);
  api.getSummary.mockResolvedValue({ openExceptions: 1, paidWithoutTickets: 2, stockDiscrepancies: 3 });
  api.getExceptions.mockResolvedValue(page());
  api.getPaidWithoutTickets.mockResolvedValue({ items: [], total: 0 });
  api.getStockDiscrepancies.mockResolvedValue({ items: [] });
});
afterEach(cleanup);

describe("OrderReconciliation", () => {
  it("renders breadcrumb, page header, clickable stat cards, and tab badges (0 hidden, 99+ cap)", async () => {
    api.getSummary.mockResolvedValue({ openExceptions: 120, paidWithoutTickets: 0, stockDiscrepancies: 4 });
    render(<OrderReconciliation />);
    expect(screen.getByText("Tài chính & Rút tiền")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Đối soát đơn hàng" })).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId("tab-badge-exceptions").textContent).toBe("99+"));
    expect(screen.queryByTestId("tab-badge-paid")).toBeNull();
    expect(screen.getByTestId("tab-badge-stock").textContent).toBe("4");

    // Clicking stat cards switches directly to the corresponding tab
    fireEvent.click(screen.getByTestId("summary-paidWithoutTickets"));
    expect(screen.getByRole("tab", { name: /Đơn thiếu vé/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByTestId("summary-stockDiscrepancies"));
    expect(screen.getByRole("tab", { name: /Lệch kho/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows loading, then the exceptions with shortened ids", async () => {
    render(<OrderReconciliation />);
    expect(screen.getAllByRole("status").some((el) => /Đang tải/.test(el.textContent || ""))).toBe(true);
    expect(await screen.findByText("HT-1001")).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getByText("99999999…")).toBeTruthy();
    expect(within(table).queryByText(exception.paymentId!)).toBeNull();
    expect(within(table).getByText("Thanh toán muộn, hết vé")).toBeTruthy();
  });

  it("shows 'không rõ' (not 0) when a summary count is null", async () => {
    api.getSummary.mockResolvedValue({ openExceptions: null, paidWithoutTickets: 0, stockDiscrepancies: null });
    render(<OrderReconciliation />);
    await waitFor(() => expect(within(screen.getByTestId("summary-openExceptions")).getByText("không rõ")).toBeTruthy());
    expect(within(screen.getByTestId("summary-stockDiscrepancies")).getByText("không rõ")).toBeTruthy();
    expect(within(screen.getByTestId("summary-paidWithoutTickets")).getByText("0")).toBeTruthy();
  });

  it("shows the empty state", async () => {
    api.getExceptions.mockResolvedValue(page([]));
    render(<OrderReconciliation />);
    expect(await screen.findByText("Không có mục nào cần xử lý")).toBeTruthy();
  });

  it("shows a real error for RECONCILIATION_SOURCE_UNAVAILABLE and retries", async () => {
    api.getExceptions.mockRejectedValueOnce({ response: { status: 503, data: { code: "RECONCILIATION_SOURCE_UNAVAILABLE" } } });
    render(<OrderReconciliation />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Không đọc được một nguồn dữ liệu đối soát/);
    expect(screen.queryByText("Không có mục nào cần xử lý")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("HT-1001")).toBeTruthy();
    expect(api.getExceptions).toHaveBeenCalledTimes(2);
  });

  it("covers loading, empty, error and retry on the other two tabs", async () => {
    api.getPaidWithoutTickets.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ items: [{ bookingId: "bbbbbbbb-1", bookingCode: "HT-2", expectedTickets: 2, issuedTickets: 1, minutesSincePaid: 42 }], total: 1 });
    api.getStockDiscrepancies.mockResolvedValue({ items: [] });
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Đơn thiếu vé/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Không thể tải dữ liệu đối soát/);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("HT-2")).toBeTruthy();
    expect(screen.getByText("42 phút")).toBeTruthy();
    expect(screen.getByText("Thiếu 1 vé")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Lệch kho/ }));
    expect(await screen.findByText("Không có mục nào cần xử lý")).toBeTruthy();
  });

  it("lists stock discrepancies with unknown numbers shown as 'không rõ'", async () => {
    api.getStockDiscrepancies.mockResolvedValue({ items: [{ ticketTypeId: "cccccccc-1", eventId: "dddddddd-1111-2222-3333-444444444444", name: "VIP", initial: 1000, remaining: 1000, held: 0, issued: 1, heldByReservations: null, diffStockVsIssued: 1, diffHeldVsReservations: null, note: "INITIAL_QUANTITY_NULL; SOMETHING_NEW" }] });
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Lệch kho/ }));
    const table = screen.getByRole("table");
    expect(await within(table).findByText("VIP")).toBeTruthy();
    expect(within(table).getAllByText("không rõ").length).toBeGreaterThanOrEqual(1);
    expect(within(table).getByText("dddddddd…")).toBeTruthy();
    // codes are explained in words, never shown raw in the table
    expect(within(table).getByText(/Chưa ghi số phát hành/)).toBeTruthy();
    expect(within(table).getByText(/Có điểm bất thường khác/)).toBeTruthy();
    expect(within(table).queryByText(/INITIAL_QUANTITY_NULL|SOMETHING_NEW/)).toBeNull();
    expect(within(table).getByText("Kho đã trừ nhiều hơn vé phát hành 1 vé")).toBeTruthy();
    // Stock tab does not show an empty/unused "Bộ lọc" button
    expect(screen.queryByRole("button", { name: "Bộ lọc" })).toBeNull();
  });

  it("requires a note before resolving from detail modal, then resolves with a toast and refreshes", async () => {
    api.resolveException.mockResolvedValue({});
    const dialog = await openExceptionResolveDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Vui lòng nhập ghi chú/);
    expect(api.resolveException).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Ghi chú xử lý/), { target: { value: "Đã hoàn tiền qua cổng" } });
    fireEvent.click(within(dialog).getByLabelText(/Đã hoàn tiền thủ công/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));
    await waitFor(() => expect(api.resolveException).toHaveBeenCalledWith(exception.id, { note: "Đã hoàn tiền qua cổng", refundedManually: true }));
    await waitFor(() => expect(toasts.success).toHaveBeenCalled());
    await waitFor(() => expect(api.getExceptions).toHaveBeenCalledTimes(2));
    expect(api.getSummary).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps the modal and shows an error toast when resolving fails", async () => {
    api.resolveException.mockRejectedValue(new Error("x"));
    const dialog = await openExceptionResolveDialog();
    fireEvent.change(within(dialog).getByLabelText(/Ghi chú xử lý/), { target: { value: "ghi chú" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalled());
    expect(toasts.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("closes the confirm modal with Escape", async () => {
    const dialog = await openExceptionResolveDialog();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

const withContext = {
  customerName: "Trần Vũ", customerEmail: "vu@example.com", customerPhone: "0901234567",
  paymentMethod: "VIETQR", eventId: "ev-1", eventTitle: "Tinh Hà Say Hi Concert",
};

describe("who paid, how and for which event", () => {
  it("shows customer, payment method and event in the exceptions tab, and a dash for what is missing", async () => {
    api.getExceptions.mockResolvedValue(page([
      { ...exception, ...withContext, detail: "Ticket issuance failed" },
      { ...exception, id: "2", bookingCode: "HT-1002", paymentId: null as unknown as string, provider: null as unknown as string },
    ]));
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Khách hàng" })).toBeTruthy();
    expect(within(table).getByText("Trần Vũ")).toBeTruthy();
    expect(within(table).getByText("vu@example.com")).toBeTruthy();
    expect(within(table).getByText("0901234567")).toBeTruthy();
    expect(within(table).getByText("VIETQR")).toBeTruthy();
    expect(within(table).getByText(/Tinh Hà Say Hi Concert/)).toBeTruthy();
    expect(within(table).getByText("99999999…")).toBeTruthy();
    expect(within(table).getByText("Chưa có mã thanh toán")).toBeTruthy();
    const cells = within(table).getAllByTestId("customer-cell");
    expect(cells).toHaveLength(2);
    expect(within(cells[1]).getAllByText("—")).toHaveLength(3);
  });

  it("hides stack traces in table and reveals collapsible technical details in the detail modal via 'Xem thêm'", async () => {
    const detail = "Ticket issuance failed after all retries\njava.lang.IllegalStateException: seat lock timeout\n  at com.haloticket.TicketService.issue(TicketService.java:42)";
    api.getExceptions.mockResolvedValue(page([{ ...exception, detail }]));
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    const table = screen.getByRole("table");
    expect(within(table).queryByText(/TicketService\.java/)).toBeNull();

    fireEvent.click(within(table).getByRole("button", { name: "Xem thêm" }));
    const dialog = await screen.findByRole("dialog");
    const toggle = within(dialog).getByRole("button", { name: /Chi tiết lỗi kỹ thuật/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(dialog).getByText(/TicketService\.java/)).toBeTruthy();
  });

  it("shows customer, event, payment and amount for an order without tickets, formatting >=24h as days/hours/minutes", async () => {
    api.getPaidWithoutTickets.mockResolvedValue({ items: [{ bookingId: "b-1", bookingCode: "HT-2", expectedTickets: 3, issuedTickets: 0, minutesSincePaid: 18774, amount: 8400, ...withContext }], total: 1 });
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Đơn thiếu vé/ }));
    const table = screen.getByRole("table");
    await within(table).findByText("HT-2");
    expect(within(table).getByText("Trần Vũ")).toBeTruthy();
    expect(within(table).getByText("VIETQR")).toBeTruthy();
    expect(within(table).getByText(/8\.400/)).toBeTruthy();
    expect(within(table).getByText(/Tinh Hà Say Hi Concert/)).toBeTruthy();
    expect(within(table).getByText("Thiếu 3 vé")).toBeTruthy();
    expect(within(table).getByText("13 ngày 0 giờ 54 phút")).toBeTruthy();
  });

  it("shows the event name for a stock discrepancy, or 'không rõ tên' with the short id", async () => {
    const row = { ticketTypeId: "t-1", eventId: "dddddddd-1111-2222-3333-444444444444", name: "VIP", initial: 10, remaining: 10, held: 0, issued: 1, heldByReservations: 0, diffStockVsIssued: 1, diffHeldVsReservations: 0, note: null };
    api.getStockDiscrepancies.mockResolvedValue({ items: [{ ...row, eventTitle: "Tinh Hà Say Hi Concert" }, { ...row, ticketTypeId: "t-2", name: "GA", eventTitle: null }] });
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Lệch kho/ }));
    const table = screen.getByRole("table");
    await within(table).findByText("VIP");
    expect(within(table).getByRole("columnheader", { name: "Sự kiện" })).toBeTruthy();
    expect(within(table).getByText("Tinh Hà Say Hi Concert")).toBeTruthy();
    expect(within(table).getByText("không rõ tên")).toBeTruthy();
    expect(within(table).getAllByText("dddddddd…")).toHaveLength(2);
  });
});

describe("reissuing tickets for a paid order", () => {
  const paidRow = { bookingId: "b-1", bookingCode: "HT-2", expectedTickets: 2, issuedTickets: 0, minutesSincePaid: 12 };

  async function openDialog() {
    api.getPaidWithoutTickets.mockResolvedValue({ items: [paidRow], total: 1 });
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Đơn thiếu vé/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Phát hành lại vé" }));
    return screen.findByRole("alertdialog");
  }

  it("asks first, then republishes, toasts and refreshes both lists", async () => {
    api.republishConfirmed.mockResolvedValue({ message: "SUCCESS" });
    const dialog = await openDialog();
    expect(api.republishConfirmed).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Phát hành lại vé" }));
    await waitFor(() => expect(api.republishConfirmed).toHaveBeenCalledWith("b-1"));
    await waitFor(() => expect(toasts.success).toHaveBeenCalled());
    await waitFor(() => expect(api.getPaidWithoutTickets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Đang phát hành lại…")).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps the dialog and shows an error toast when it fails", async () => {
    api.republishConfirmed.mockRejectedValue(new Error("x"));
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Phát hành lại vé" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalled());
    expect(toasts.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("does nothing when the dialog is cancelled", async () => {
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy bỏ" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.republishConfirmed).not.toHaveBeenCalled();
  });
});

describe("sorting, column resizing, compact pagination, refresh and excel export", () => {
  it("supports column resizing handles and sorting without breaking each other", async () => {
    api.getExceptions.mockResolvedValue(page([
      { ...exception, id: "e1", bookingCode: "HT-2002", amount: 900000 },
      { ...exception, id: "e2", bookingCode: "HT-1001", amount: 300000 },
    ]));
    render(<OrderReconciliation />);
    await screen.findByText("HT-2002");

    const table = screen.getByRole("table");
    const resizers = within(table).getAllByRole("separator");
    expect(resizers.length).toBeGreaterThanOrEqual(9);

    const amountSortBtn = within(table).getByRole("button", { name: "Số tiền" });
    fireEvent.click(amountSortBtn);
    const rowsAsc = within(table).getAllByRole("row").slice(1);
    expect(within(rowsAsc[0]).getByText("HT-1001")).toBeTruthy();

    fireEvent.click(amountSortBtn);
    const rowsDesc = within(table).getAllByRole("row").slice(1);
    expect(within(rowsDesc[0]).getByText("HT-2002")).toBeTruthy();
  });

  it("uses compact pagination and exports all filtered rows to Excel with Vietnamese headers", async () => {
    const paidRows = Array.from({ length: 65 }, (_, i) => ({
      bookingId: `b-${i + 1}`,
      bookingCode: `HT-${String(i + 1).padStart(3, "0")}`,
      expectedTickets: 2,
      issuedTickets: 0,
      minutesSincePaid: 30 + i,
      amount: 100000,
      paymentMethod: "VNPAY",
      customerName: `Khách ${i + 1}`,
      eventTitle: "Sự kiện lớn",
    }));
    api.getPaidWithoutTickets.mockResolvedValue({ items: paidRows, total: paidRows.length });

    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");
    fireEvent.click(screen.getByRole("tab", { name: /Đơn thiếu vé/ }));
    await screen.findByText("HT-001");

    // Compact pagination shows ellipsis for 7 pages (65 rows / 10 per page)
    expect(screen.getByText("…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "7" })).toBeTruthy();

    // Excel export exports all 65 matching rows, not just 10 rows on page 1
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(excelMock).toHaveBeenCalledTimes(1));
    const [exportedRows, sheetName, filename] = excelMock.mock.calls[0];
    expect(exportedRows).toHaveLength(66); // 1 header + 65 data rows
    expect(exportedRows[0][0]).toBe("STT");
    expect(exportedRows[0][1]).toBe("Đơn hàng");
    expect(sheetName).toBe("DonThieuVe");
    expect(filename).toBe("HaloTicket-DoiSoat-DonThieuVe.xlsx");
  });

  it("refreshes active tab and summary while keeping active filters", async () => {
    api.getExceptions.mockResolvedValue(page([
      { ...exception, id: "e1", bookingCode: "HT-1001", customerName: "An Nguyen" },
      { ...exception, id: "e2", bookingCode: "HT-2002", customerName: "Chi Le" },
    ]));
    render(<OrderReconciliation />);
    await screen.findByText("HT-1001");

    const search = screen.getByLabelText("Tìm theo mã đơn, khách hàng, sự kiện...");
    fireEvent.change(search, { target: { value: "Chi" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(screen.queryByText("HT-1001")).toBeNull());
    expect(screen.getByText("HT-2002")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    await waitFor(() => expect(api.getExceptions).toHaveBeenCalledTimes(2));
    expect(api.getSummary).toHaveBeenCalledTimes(2);
    // Filter remains active after refresh
    expect(screen.queryByText("HT-1001")).toBeNull();
    expect(screen.getByText("HT-2002")).toBeTruthy();
  });
});

describe("admin navigation", () => {
  it("has the order reconciliation item in the finance group, distinct from payout finance", () => {
    const finance = adminNavGroups.find((g) => g.id === "finance")!;
    const item = finance.items.find((i) => i.path === PATHS.ADMIN_RECONCILIATION);
    expect(PATHS.ADMIN_RECONCILIATION).toBe("/admin/reconciliation");
    expect(item?.label).toBe("Đối soát đơn hàng");
    expect(item?.english).toBe("Order reconciliation");
    expect(finance.items.some((i) => i.path === PATHS.ADMIN_FINANCE)).toBe(true);
  });
});
