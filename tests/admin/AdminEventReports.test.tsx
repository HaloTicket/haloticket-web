// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import "@/i18n";
import AdminEventReports from "@/features/admin/reports/AdminEventReports";
import type {
  CheckinReportResponse,
  EventsReportResponse,
  OrdersReportResponse,
  OverviewReportResponse,
  RevenueReportResponse,
  TicketsReportResponse,
} from "@/services/adminReportsApi";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 640, height: 270 }}>{children}</div>
    ),
  };
});

const apiMocks = vi.hoisted(() => ({
  getOverviewReport: vi.fn(),
  exportOverviewReport: vi.fn(),
  getRevenueReport: vi.fn(),
  exportRevenueReport: vi.fn(),
  getTicketsReport: vi.fn(),
  exportTicketsReport: vi.fn(),
  getOrdersReport: vi.fn(),
  exportOrdersReport: vi.fn(),
  getEventsReport: vi.fn(),
  exportEventsReport: vi.fn(),
  getCheckinReport: vi.fn(),
  exportCheckinReport: vi.fn(),
}));

vi.mock("@/services/adminReportsApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/adminReportsApi")>();
  return { ...actual, ...apiMocks };
});

vi.mock("@/services/ticketApi", () => ({
  ticketApi: {
    getAllTicketTypesByEventId: vi.fn().mockResolvedValue([]),
    getTicketTypesByShowtimeId: vi.fn().mockResolvedValue([]),
    getSeatLayoutByEventId: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getEventById: vi.fn().mockResolvedValue(null),
  },
}));

const excelMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: excelMock }));

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

const baseMeta = {
  from: "2026-11-04",
  to: "2026-12-03",
  timezone: "Asia/Ho_Chi_Minh" as const,
  generatedAt: "2026-12-03T01:00:00Z",
  completeness: "COMPLETE" as const,
  warnings: [],
  page: 1,
  size: 10,
  totalElements: 1,
  totalPages: 1,
  options: {
    categories: [{ id: "cat-1", name: "Nhạc sống" }],
    organizers: [{ id: "org-1", name: "Riot Games" }],
    statuses: ["APPROVED", "LIVE", "COMPLETED"],
    events: [{ id: "ev-1", name: "Piano Recital" }],
    locations: ["TP.HCM"],
    paymentMethods: ["VNPAY", "MOMO"],
    ticketTypes: [{ id: "tt-1", name: "VIP", eventId: "ev-1" }],
    showtimes: [{ id: "st-1", name: "Đêm 1", eventId: "ev-1" }],
    gates: [],
  },
};

const overviewFixture: OverviewReportResponse = {
  ...baseMeta,
  summary: { revenue: 4_950_000, orders: 5, tickets: 12, eventsWithSales: 2 },
  previous: { revenue: 1_000_000, orders: 1, tickets: 4, eventsWithSales: 1 },
  timeline: [
    { date: "2026-12-01", revenue: 2_000_000, orders: 2, tickets: 5 },
    { date: "2026-12-02", revenue: 2_950_000, orders: 3, tickets: 7 },
  ],
  topEvents: [{ eventId: "ev-1", title: "Piano Recital", revenue: 4_950_000, orders: 5, tickets: 12 }],
  rows: [
    {
      eventId: "ev-1",
      title: "Piano Recital",
      organizer: "Riot Games",
      category: "Nhạc sống",
      status: "LIVE",
      orders: 5,
      tickets: 12,
      revenue: 4_950_000,
    },
  ],
};

const revenueFixture: RevenueReportResponse = {
  ...baseMeta,
  summary: {
    grossRevenue: 4_950_000,
    refundAmount: 450_000,
    netRevenue: 4_500_000,
    platformFee: 100_000,
    reconciledEventCount: 1,
    totalScopedEvents: 2,
  },
  previous: {
    grossRevenue: 1_000_000,
    refundAmount: 0,
    netRevenue: 1_000_000,
    platformFee: null,
    reconciledEventCount: 0,
    totalScopedEvents: 2,
  },
  timeline: [
    { date: "2026-12-01", grossRevenue: 2_000_000, refundAmount: 0, netRevenue: 2_000_000 },
    { date: "2026-12-02", grossRevenue: 2_950_000, refundAmount: 450_000, netRevenue: 2_500_000 },
  ],
  byCategory: [{ categoryId: "cat-1", categoryName: "Nhạc sống", grossRevenue: 4_950_000, netRevenue: 4_500_000, sharePercent: 100 }],
  rows: [
    {
      eventId: "ev-1",
      title: "Piano Recital",
      category: "Nhạc sống",
      organizer: "Riot Games",
      status: "LIVE",
      grossRevenue: 3_000_000,
      refundAmount: 0,
      netRevenue: 3_000_000,
      platformFee: 100_000,
      organizerPayable: 2_900_000,
      reconciliationStatus: "RECONCILED",
    },
    {
      eventId: "ev-2",
      title: "Acoustic Night",
      category: "Nhạc sống",
      organizer: "Riot Games",
      status: "APPROVED",
      grossRevenue: 1_950_000,
      refundAmount: 450_000,
      netRevenue: 1_500_000,
      platformFee: null,
      organizerPayable: null,
      reconciliationStatus: "UNRECONCILED",
    },
  ],
  totalElements: 2,
};

const ticketsFixture: TicketsReportResponse = {
  ...baseMeta,
  snapshotAt: "2026-12-03T01:00:00Z",
  summary: {
    openedTickets: 200,
    soldTickets: 150,
    periodSoldTickets: 12,
    previousPeriodSoldTickets: 4,
    heldTickets: 5,
    availableTickets: 45,
    issuedTickets: 150,
    revokedTickets: 2,
    salesRate: 75,
  },
  timeline: [{ date: "2026-12-02", ticketsSold: 12, byTicketType: { "tt-1": 12 } }],
  ticketTypeLegend: [{ ticketTypeId: "tt-1", name: "VIP", eventId: "ev-1", eventTitle: "Piano Recital" }],
  byEvent: [{ eventId: "ev-1", title: "Piano Recital", openedTickets: 200, soldTickets: 150, availableTickets: 45, salesRate: 75 }],
  rows: [
    {
      ticketTypeId: "tt-1",
      eventId: "ev-1",
      eventTitle: "Piano Recital",
      category: "Nhạc sống",
      organizer: "Riot Games",
      tierName: "VIP",
      price: 500_000,
      openedQuantity: 200,
      soldQuantity: 150,
      periodSoldQuantity: 12,
      heldQuantity: 5,
      availableQuantity: 45,
      revokedQuantity: 2,
      salesRate: 75,
      initialQuantityKnown: true,
      hasStockDiscrepancy: true,
    },
  ],
};

const ordersFixture: OrdersReportResponse = {
  ...baseMeta,
  summary: {
    totalOrders: 6,
    paidOrders: 4,
    pendingOrders: 1,
    cancelledOrRefundedOrders: 1,
    cancelledOrders: 0,
    expiredOrders: 0,
    refundedOrders: 1,
  },
  previous: {
    totalOrders: 2,
    paidOrders: 2,
    pendingOrders: 0,
    cancelledOrRefundedOrders: 0,
    cancelledOrders: 0,
    expiredOrders: 0,
    refundedOrders: 0,
  },
  timeline: [{ date: "2026-12-02", paid: 4, pending: 1, cancelled: 0, expired: 0, refunded: 1 }],
  byStatus: [
    { status: "PAID", count: 4, sharePercent: 66.7 },
    { status: "PENDING", count: 1, sharePercent: 16.7 },
    { status: "REFUNDED", count: 1, sharePercent: 16.7 },
  ],
  byPaymentMethod: [{ method: "VNPAY", count: 5, amount: 4_500_000, sharePercent: 83.3 }],
  rows: [
    {
      bookingId: "bk-1",
      bookingCode: "HALO-1001",
      eventId: "ev-1",
      eventTitle: "Piano Recital",
      organizer: "Riot Games",
      customerName: "Nguyễn Văn A",
      customerEmail: "a@haloticket.vn",
      tickets: 2,
      totalAmount: 1_000_000,
      paymentMethod: "VNPAY",
      status: "PAID",
      createdAt: "2026-12-02T10:00:00Z",
      items: [{ ticketTypeId: "tt-1", quantity: 2, unitPrice: 500_000 }],
    },
  ],
};

const eventsFixture: EventsReportResponse = {
  ...baseMeta,
  summary: { totalEvents: 30, onSaleEvents: 25, completedEvents: 5, eventsWithSales: 2, previousEventsWithSales: 1 },
  ranking: [{ eventId: "ev-1", title: "Piano Recital", revenue: 4_950_000, tickets: 12, orders: 5, salesRate: 75 }],
  byCategory: [{ categoryId: "cat-1", categoryName: "Nhạc sống", eventCount: 30 }],
  rows: [
    {
      eventId: "ev-1",
      title: "Piano Recital",
      organizer: "Riot Games",
      category: "Nhạc sống",
      startTime: "2026-12-01T19:00:00",
      endTime: "2026-12-01T22:00:00",
      status: "LIVE",
      orders: 5,
      tickets: 12,
      revenue: 4_950_000,
      openedTickets: 200,
      soldTicketsTotal: 150,
      salesRate: 75,
    },
  ],
};

const checkinFixture: CheckinReportResponse = {
  ...baseMeta,
  snapshotAt: "2026-12-03T01:00:00Z",
  hasFailedScanLogs: false,
  hasGateData: false,
  includeUpcoming: false,
  timelineGranularity: "day",
  summary: {
    eligibleTickets: 50,
    checkedInTickets: 34,
    notCheckedInTickets: 16,
    checkinRate: 68,
    failedScans: 0,
    excludedUpcomingEvents: 2,
  },
  previous: { checkedInTickets: 10 },
  timeline: [{ bucket: "2026-12-02", label: "2026-12-02", checkedIn: 34, failedScans: 0 }],
  byEvent: [
    {
      eventId: "ev-1",
      title: "Piano Recital",
      organizer: "Riot Games",
      category: "Nhạc sống",
      status: "LIVE",
      eligibleTickets: 50,
      checkedInTickets: 34,
      notCheckedInTickets: 16,
      checkinRate: 68,
      failedScans: 0,
      byShowtime: [{ id: "st-1", name: "Đêm 1", eligibleTickets: 50, checkedInTickets: 34, checkinRate: 68 }],
      byTicketType: [{ id: "tt-1", name: "VIP", eligibleTickets: 50, checkedInTickets: 34, checkinRate: 68 }],
      failedReasons: [],
    },
  ],
  rows: [
    {
      eventId: "ev-1",
      title: "Piano Recital",
      organizer: "Riot Games",
      category: "Nhạc sống",
      status: "LIVE",
      eligibleTickets: 50,
      checkedInTickets: 34,
      notCheckedInTickets: 16,
      checkinRate: 68,
      failedScans: 0,
      byShowtime: [{ id: "st-1", name: "Đêm 1", eligibleTickets: 50, checkedInTickets: 34, checkinRate: 68 }],
      byTicketType: [{ id: "tt-1", name: "VIP", eligibleTickets: 50, checkedInTickets: 34, checkinRate: 68 }],
      failedReasons: [],
    },
  ],
};

function renderAt(url = "/admin/events/reports") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AdminEventReports />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.values(apiMocks).forEach((fn) => fn.mockReset());
  Object.values(toasts).forEach((fn) => fn.mockReset());
  excelMock.mockReset();
  excelMock.mockResolvedValue(undefined);
  apiMocks.getOverviewReport.mockResolvedValue(overviewFixture);
  apiMocks.exportOverviewReport.mockResolvedValue(overviewFixture);
  apiMocks.getRevenueReport.mockResolvedValue(revenueFixture);
  apiMocks.exportRevenueReport.mockResolvedValue(revenueFixture);
  apiMocks.getTicketsReport.mockResolvedValue(ticketsFixture);
  apiMocks.exportTicketsReport.mockResolvedValue(ticketsFixture);
  apiMocks.getOrdersReport.mockResolvedValue(ordersFixture);
  apiMocks.exportOrdersReport.mockResolvedValue(ordersFixture);
  apiMocks.getEventsReport.mockResolvedValue(eventsFixture);
  apiMocks.exportEventsReport.mockResolvedValue(eventsFixture);
  apiMocks.getCheckinReport.mockResolvedValue(checkinFixture);
  apiMocks.exportCheckinReport.mockResolvedValue(checkinFixture);
});

afterEach(cleanup);

describe("AdminEventReports", () => {
  it("renders page header, 6 tabs without count badges, and fetches ONLY active tab", async () => {
    renderAt();
    expect(screen.getByRole("heading", { level: 1, name: "Báo cáo & thống kê" })).toBeTruthy();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(6);
    expect(tabs.map((el) => el.textContent?.trim())).toEqual([
      "Tổng quan",
      "Doanh thu",
      "Bán vé",
      "Đơn hàng",
      "Sự kiện",
      "Check-in",
    ]);

    expect((await screen.findAllByText("Piano Recital")).length).toBeGreaterThanOrEqual(1);
    expect(apiMocks.getOverviewReport).toHaveBeenCalledTimes(1);
    expect(apiMocks.getRevenueReport).not.toHaveBeenCalled();
    expect(apiMocks.getTicketsReport).not.toHaveBeenCalled();
    expect(apiMocks.getOrdersReport).not.toHaveBeenCalled();
    expect(apiMocks.getEventsReport).not.toHaveBeenCalled();
    expect(apiMocks.getCheckinReport).not.toHaveBeenCalled();

    // Tồn tại nút resize cột ở header bảng
    expect(screen.getAllByRole("separator").length).toBeGreaterThan(0);
  });

  it("switches to Doanh thu tab and renders real post-refund revenue & Chưa đối soát (never fake 10%)", async () => {
    renderAt();
    await screen.findAllByText("Piano Recital");

    fireEvent.click(screen.getByRole("tab", { name: "Doanh thu" }));
    await waitFor(() => expect(apiMocks.getRevenueReport).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Acoustic Night")).toBeTruthy();
    expect(screen.getAllByText("Chưa đối soát").length).toBeGreaterThan(0);
    expect(screen.getByText(/Khác với số tiền đã giải ngân cho Ban tổ chức/)).toBeTruthy();
  });

  it("supports Custom period preset revealing Từ ngày / Đến ngày and inline advanced filters", async () => {
    renderAt();
    await screen.findAllByText("Piano Recital");

    fireEvent.click(screen.getByRole("button", { name: "Tùy chỉnh" }));
    expect(screen.getByLabelText("Từ ngày")).toBeTruthy();
    expect(screen.getByLabelText("Đến ngày")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    expect(screen.getByLabelText("Trạng thái")).toBeTruthy();
  });

  it("renders Bán vé tab with inventory metrics and Đối soát link for stock discrepancy", async () => {
    renderAt("/admin/events/reports?tab=tickets");
    expect(await screen.findByText("Chi tiết bán vé theo sự kiện và hạng vé")).toBeTruthy();
    expect(screen.getByText("Tổng số vé mở bán")).toBeTruthy();
    expect(screen.getByText("Vé còn khả dụng")).toBeTruthy();
    const reconcileLink = screen.getByRole("link", { name: "Đối soát" });
    expect(reconcileLink.getAttribute("href")).toBe("/admin/reconciliation");
  });

  it("renders Đơn hàng tab and opens OrderDetailsModal on Xem click", async () => {
    renderAt("/admin/events/reports?tab=orders");
    expect(await screen.findByText("HALO-1001")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xem" }));
    expect(await screen.findByText("Danh sách Vé")).toBeTruthy();
    expect(screen.getAllByText("Nguyễn Văn A").length).toBeGreaterThanOrEqual(2);
  });

  it("renders Check-in tab, hides Lượt quét lỗi when hasFailedScanLogs=false, and opens read-only detail modal", async () => {
    renderAt("/admin/events/reports?tab=checkin");
    expect(await screen.findByText("Thống kê check-in theo sự kiện")).toBeTruthy();

    const table = screen.getByRole("table");
    expect(within(table).queryByText("Lượt quét lỗi")).toBeNull();
    expect(screen.getByText("Loại trừ 2 sự kiện chưa diễn ra")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xem chi tiết" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Theo suất diễn")).toBeTruthy();
    expect(within(dialog).getByText("Đêm 1")).toBeTruthy();
    expect(within(dialog).queryByText(/Quét QR/i)).toBeNull();
  });

  it("supports Xuất báo cáo and Xuất Excel cleanly", async () => {
    renderAt("/admin/events/reports?tab=events");
    expect(await screen.findByText("So sánh hiệu quả các sự kiện")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(apiMocks.exportEventsReport).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(excelMock).toHaveBeenCalledTimes(1));
    expect(excelMock.mock.calls[0][2]).toMatch(/^du-lieu-events_/);

    fireEvent.click(screen.getByRole("button", { name: "Xuất báo cáo" }));
    await waitFor(() => expect(apiMocks.exportEventsReport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(excelMock).toHaveBeenCalledTimes(2));
    expect(excelMock.mock.calls[1][2]).toMatch(/^bao-cao-events_/);
  });
});
