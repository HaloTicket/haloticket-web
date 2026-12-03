// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const getDashboardKpis = vi.fn();
const getDashboardSummary = vi.fn();
const getAttention = vi.fn();
const getPins = vi.fn();
const getPinData = vi.fn();
const deletePin = vi.fn();
const getRiskAgreement = vi.fn();
const getSystemHealth = vi.fn();
const getRiskBatch = vi.fn();
const getApprovalEvents = vi.fn();
const getVenues = vi.fn();
const adminModerationQueue = vi.fn();
const adminListPosts = vi.fn();
const resolveMediaUrls = vi.fn();
const getAdminPayoutQueue = vi.fn();
const getPendingPayouts = vi.fn();
const getAdminPolicyAudit = vi.fn();
const getReconciliationSummary = vi.fn();
const getExceptions = vi.fn();
const getPaidWithoutTickets = vi.fn();
const getUserAudit = vi.fn();

vi.mock("@/services/aiApi", () => ({
  aiApi: {
    getDashboardKpis: (...a: unknown[]) => getDashboardKpis(...a),
    getDashboardSummary: (...a: unknown[]) => getDashboardSummary(...a),
    getAttention: (...a: unknown[]) => getAttention(...a),
    getPins: (...a: unknown[]) => getPins(...a),
    getPinData: (...a: unknown[]) => getPinData(...a),
    deletePin: (...a: unknown[]) => deletePin(...a),
    getRiskAgreement: (...a: unknown[]) => getRiskAgreement(...a),
    getSystemHealth: (...a: unknown[]) => getSystemHealth(...a),
    getRiskBatch: (...a: unknown[]) => getRiskBatch(...a),
  },
}));
vi.mock("@/services/eventApi", () => ({
  eventApi: { getApprovalEvents: (...a: unknown[]) => getApprovalEvents(...a) },
}));
vi.mock("@/services/venueApi", () => ({
  venueApi: { getVenues: (...a: unknown[]) => getVenues(...a) },
}));
vi.mock("@/services/blogManagementApi", () => ({
  blogManagementApi: {
    adminModerationQueue: (...a: unknown[]) => adminModerationQueue(...a),
    adminListPosts: (...a: unknown[]) => adminListPosts(...a),
    resolveMediaUrls: (...a: unknown[]) => resolveMediaUrls(...a),
  },
}));
vi.mock("@/services/payoutApi", () => ({
  payoutApi: {
    getAdminPayoutQueue: (...a: unknown[]) => getAdminPayoutQueue(...a),
    getPendingPayouts: (...a: unknown[]) => getPendingPayouts(...a),
    getAdminPolicyAudit: (...a: unknown[]) => getAdminPolicyAudit(...a),
  },
}));
vi.mock("@/services/adminReconciliationApi", () => ({
  adminReconciliationApi: {
    getSummary: (...a: unknown[]) => getReconciliationSummary(...a),
    getExceptions: (...a: unknown[]) => getExceptions(...a),
    getPaidWithoutTickets: (...a: unknown[]) => getPaidWithoutTickets(...a),
  },
}));
vi.mock("@/services/adminUserApi", () => ({
  adminUserApi: { getAudit: (...a: unknown[]) => getUserAudit(...a) },
}));
vi.mock("@/services/userApi", () => ({
  getCachedUserProfile: () => ({ fullName: "Admin HaloTicket" }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import "@/i18n";
import { AdminDashboard } from "@/features/admin/AdminDashboard";

const kpis = (over: Record<string, unknown> = {}) => ({
  generated_at: "2026-12-03T01:00:00Z",
  hash: "h",
  pending_events: { total: 2, pending: 1, update_pending: 1, by_risk: { HIGH: 0, MEDIUM: 1, LOW: 1, UNASSESSED: 0 } },
  live_events: 5,
  resale_pending: { count: 0, oldest_hours: null },
  transactions_7d: { days: [], orders_total: 12, revenue_total: 1500000 },
  late_payments_open: 1,
  paid_without_tickets: 1,
  stock_discrepancies: 4,
  services: { up: 13, total: 13, down: [] },
  sources: { events: "ok", resale: "ok" },
  ...over,
});

function renderDashboard() {
  return render(
    <MemoryRouter>
      <AdminDashboard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  [
    getDashboardKpis,
    getDashboardSummary,
    getAttention,
    getPins,
    getPinData,
    deletePin,
    getRiskAgreement,
    getSystemHealth,
    getRiskBatch,
    getApprovalEvents,
    getVenues,
    adminModerationQueue,
    adminListPosts,
    resolveMediaUrls,
    getAdminPayoutQueue,
    getPendingPayouts,
    getAdminPolicyAudit,
    getReconciliationSummary,
    getExceptions,
    getPaidWithoutTickets,
    getUserAudit,
  ].forEach((fn) => fn.mockReset());

  getDashboardKpis.mockResolvedValue(kpis());
  getSystemHealth.mockResolvedValue([
    { name: "api-gateway", port: 8888, type: "Spring Boot Service", status: "UP", uptime: "1d", latencyMs: 12, memoryUsage: null, cpuLoad: null },
    { name: "event-service", port: 8081, type: "Spring Boot Service", status: "UP", uptime: "1d", latencyMs: 15, memoryUsage: null, cpuLoad: null },
  ]);
  getApprovalEvents.mockResolvedValue([
    {
      id: "ev-1",
      title: "LCP 2026 Promotion Series",
      organizerName: "Riot Games",
      categoryName: "LCP",
      eventApprovalStatus: "PENDING",
      submittedAt: "2026-12-02T10:00:00Z",
    },
    {
      id: "ev-2",
      title: "Giáng Hương",
      organizerName: "Kịch đoàn Thành Lộc",
      categoryName: "Sân khấu",
      eventApprovalStatus: "UPDATE_PENDING",
      submittedAt: "2026-12-01T10:00:00Z",
    },
  ]);
  getRiskBatch.mockResolvedValue({
    assessments: {
      "ev-1": { risk_level: "LOW", risk_score: 0, complete: true },
      "ev-2": { risk_level: "MEDIUM", risk_score: 30, complete: true },
    },
    missing: [],
  });
  adminModerationQueue.mockResolvedValue({
    content: [
      {
        revisionId: "rev-1",
        postId: "post-1",
        slug: "bai-viet-1",
        versionNumber: 1,
        version: 1,
        title: "Hướng dẫn check-in sự kiện",
        organizerName: "BTC Halo",
        authorId: "u-1",
        relatedEventIds: [],
        submittedAt: "2026-12-02T09:00:00Z",
        requestType: "NEW_POST",
        postStatus: "DRAFT",
        risk: { revisionId: "rev-1", status: "UNSCORED" },
      },
    ],
    totalElements: 1,
    totalPages: 1,
    size: 20,
    number: 0,
    numberOfElements: 1,
    first: true,
    last: true,
    empty: false,
  });
  adminListPosts.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, size: 10, number: 0, numberOfElements: 0, first: true, last: true, empty: true });
  resolveMediaUrls.mockResolvedValue({});
  getAdminPayoutQueue.mockResolvedValue([]);
  getPendingPayouts.mockResolvedValue([]);
  getAdminPolicyAudit.mockResolvedValue([]);
  getVenues.mockResolvedValue([{ id: "v1" }, { id: "v2" }, { id: "v3" }, { id: "v4" }, { id: "v5" }, { id: "v6" }]);
  getReconciliationSummary.mockResolvedValue({ openExceptions: 1, paidWithoutTickets: 1, stockDiscrepancies: 4 });
  getExceptions.mockImplementation(async (params: { status?: string }) =>
    params?.status === "OPEN"
      ? {
          items: [
            {
              id: "ex-1",
              bookingId: "b-1",
              bookingCode: "HALO-1795106990301",
              kind: "ISSUANCE_FAILED",
              status: "OPEN",
              detail: "Phát hành vé thất bại",
              createdAt: "2026-12-03T00:30:00Z",
            },
          ],
          total: 1,
          page: 0,
          size: 10,
        }
      : { items: [], total: 0, page: 0, size: 5 },
  );
  getPaidWithoutTickets.mockResolvedValue({
    items: [
      {
        bookingId: "b-1",
        bookingCode: "HALO-1795106990301",
        expectedTickets: 2,
        issuedTickets: 0,
        minutesSincePaid: 20,
        paidAt: "2026-12-03T00:35:00Z",
      },
    ],
    total: 1,
  });
  getAttention.mockResolvedValue({ generated_at: "", items: [], sources: { events: "ok" } });
  getPins.mockResolvedValue({ pins: [], max: 12 });
  getRiskAgreement.mockResolvedValue({
    days: 30,
    decided: 27,
    agree: 27,
    disagree: 0,
    neutral: 2,
    derived: 0,
    pending: 2,
    by_level: { LOW: { APPROVED: 27, REJECTED: 0 }, MEDIUM: { APPROVED: 2, REJECTED: 0 }, HIGH: { APPROVED: 0, REJECTED: 0 } },
  });
  getUserAudit.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 8 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AdminDashboard upgraded UI & real data", () => {
  it("renders all 8 KPI cards across Pending Tasks and System Activity from real APIs", async () => {
    renderDashboard();

    await waitFor(() => expect(within(screen.getByTestId("kpi-live")).getByText("5")).toBeTruthy());
    expect(within(screen.getByTestId("kpi-pending")).getByText("2")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-pending-posts")).getByText("1")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-pending-payouts")).getByText("0")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-resale")).getByText("0")).toBeTruthy();

    expect(within(screen.getByTestId("kpi-orders")).getByText("12")).toBeTruthy();
    expect(screen.getByTestId("kpi-revenue").textContent).toContain("1.500.000 đ");
    expect(within(screen.getByTestId("kpi-venues")).getByText("6")).toBeTruthy();

    expect(screen.getByText(/Chào mừng trở lại, Admin HaloTicket!/)).toBeTruthy();
    expect(screen.getByText("2/2 dịch vụ hoạt động")).toBeTruthy();
  });

  it("shows 'Không có dữ liệu' for missing KPI figures, never 0", async () => {
    getDashboardKpis.mockResolvedValue(
      kpis({
        late_payments_open: null,
        paid_without_tickets: null,
        stock_discrepancies: null,
        resale_pending: null,
        transactions_7d: null,
        live_events: null,
        sources: { reconciliation: "unavailable", resale: "unavailable" },
      }),
    );
    getReconciliationSummary.mockRejectedValue(new Error("down"));
    getSystemHealth.mockRejectedValue(new Error("down"));
    getAdminPayoutQueue.mockRejectedValue(new Error("down"));
    getPendingPayouts.mockRejectedValue(new Error("down"));
    getVenues.mockRejectedValue(new Error("down"));

    renderDashboard();
    await waitFor(() => expect(screen.getByTestId("kpi-late").textContent).toContain("Không có dữ liệu"));
    for (const id of ["late", "paid-no-tickets", "stock", "resale", "orders", "revenue", "live", "pending-payouts", "venues"]) {
      const text = screen.getByTestId(`kpi-${id}`).textContent ?? "";
      expect(text, id).toContain("Không có dữ liệu");
    }
    expect(screen.getByTestId("kpi-services").textContent).toContain("Chưa xác định");
    expect(screen.getByText(/Không đọc được nguồn: reconciliation, resale/)).toBeTruthy();
  });

  it("refreshes dashboard data on 'Làm mới' without calling AI summary", async () => {
    renderDashboard();
    await screen.findByTestId("kpi-live");
    expect(getDashboardSummary).not.toHaveBeenCalled();

    const callsBefore = getDashboardKpis.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    await waitFor(() => expect(getDashboardKpis.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(getDashboardSummary).not.toHaveBeenCalled();
  });

  it("generates AI summary only on demand, supports collapse, unverified note, and retry", async () => {
    getDashboardSummary
      .mockRejectedValueOnce({ response: { status: 429, data: { code: "AI_RATE_LIMITED" }, headers: { "retry-after": "30" } } })
      .mockResolvedValueOnce({ summary: "Có 2 sự kiện chờ duyệt.\n\nCó 1 đơn thiếu vé.", reason: null, cached: true, created_at: "2026-12-03T01:00:00Z" });

    renderDashboard();
    fireEvent.click(await screen.findByRole("button", { name: "Tạo tóm tắt AI" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Không tạo được tóm tắt.");
    fireEvent.click(within(alert).getByRole("button", { name: "Thử lại" }));

    await screen.findByText("Có 2 sự kiện chờ duyệt.");
    expect(getDashboardSummary).toHaveBeenCalledWith("vi", false);
    expect(screen.getAllByTestId("summary-text")).toHaveLength(2);

    // Thu gọn và mở rộng lại
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn tóm tắt" }));
    expect(screen.queryByTestId("summary-text")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mở rộng tóm tắt" }));
    expect(screen.getAllByTestId("summary-text")).toHaveLength(2);
  });

  it("renders Cần chú ý with merged order alert and stock discrepancy alert", async () => {
    renderDashboard();
    const alertItems = await screen.findAllByTestId("dashboard-alert-item");
    expect(alertItems).toHaveLength(2);
    expect(alertItems[0].textContent).toContain("Đơn hàng HALO-1795106990301");
    expect(alertItems[0].textContent).toContain("Đã thanh toán nhưng thiếu vé");
    expect(alertItems[1].textContent).toContain("Chênh lệch kho vé");
  });

  it("switches Moderation Queue tabs, hides red badge when 0, shows Chưa chấm for unscored blog posts", async () => {
    renderDashboard();

    await screen.findByText("LCP 2026 Promotion Series");
    expect(screen.getByTestId("queue-badge-events").textContent).toBe("2");
    expect(screen.getByTestId("queue-badge-blog").textContent).toBe("1");
    // Không cho phép phê duyệt trực tiếp tại Dashboard
    expect(screen.queryByRole("button", { name: /Phê duyệt|Duyệt ngay/i })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /Bài viết/ }));
    await screen.findByText("Hướng dẫn check-in sự kiện");
    expect(screen.getByText("Chưa chấm")).toBeTruthy();
  });

  it("displays 'Chưa có dữ liệu' in SesiScan agreement card when decided cases equal 0", async () => {
    getRiskAgreement.mockResolvedValue({
      days: 30,
      decided: 0,
      agree: 0,
      disagree: 0,
      neutral: 2,
      derived: 0,
      pending: 3,
      by_level: { LOW: { APPROVED: 0, REJECTED: 0 }, MEDIUM: { APPROVED: 0, REJECTED: 0 }, HIGH: { APPROVED: 0, REJECTED: 0 } },
    });

    renderDashboard();
    const card = await screen.findByTestId("agreement-card");
    await waitFor(() => expect(card.textContent).toContain("Chưa có dữ liệu"));
    expect(card.textContent).not.toContain("100%");
    expect(card.textContent).toContain("0/0");
  });

  it("keeps PinnedReports collapsed by default when empty and expands on click", async () => {
    renderDashboard();
    const toggle = await screen.findByRole("button", { name: /Báo cáo đã ghim \(0\)/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await screen.findByText(/Chưa ghim báo cáo nào/);
  });
});
