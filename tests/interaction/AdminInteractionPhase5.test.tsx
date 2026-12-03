// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import "@/i18n";
import { adminNavGroups, resolveAdminNavigation } from "@/features/admin/components/AdminSidebar";
import { AdminInteractionsLayout } from "@/features/admin/interactions/AdminInteractionsLayout";
import AdminInteractionReviewsPage from "@/features/admin/interactions/AdminInteractionReviewsPage";
import AdminInteractionCommentsPage from "@/features/admin/interactions/AdminInteractionCommentsPage";
import AdminInteractionReportsPage from "@/features/admin/interactions/AdminInteractionReportsPage";
import { interactionApi } from "@/services/interactionApi";
import { PATHS } from "@/routes/paths";
import { AdminLayout } from "@/layouts/AdminLayout";
import type {
  AdminCommentItem,
  AdminInteractionDetail,
  AdminInteractionSummaryDto,
  AdminReviewItem,
  ReportItem,
} from "@/types/interaction";

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ isDark: true, toggleTheme: vi.fn() }),
}));
vi.mock("@/hooks/useNotificationSocket", () => ({
  useNotificationSocket: () => ({ notifications: [], unreadCount: 0, pendingIds: new Set() }),
}));
vi.mock("@/features/admin/AdminAiChatWidget", () => ({ default: () => null }));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>(
    "@/services/interactionApi",
  );
  return {
    ...actual,
    interactionApi: {
      adminListReviews: vi.fn(),
      adminListComments: vi.fn(),
      adminListReports: vi.fn(),
      adminGetInteractionSummary: vi.fn(),
      adminGetInteractionDetail: vi.fn(),
      adminHideInteraction: vi.fn(),
      adminRestoreInteraction: vi.fn(),
      adminResolveReport: vi.fn(),
      adminGetAuditLogs: vi.fn(),
      adminRescanInteractionRisk: vi.fn(),
      adminReviewRiskAlert: vi.fn(),
    },
  };
});

const summary: AdminInteractionSummaryDto = {
  totalReviews: 12,
  publishedReviews: 9,
  reportedReviews: 2,
  hiddenReviews: 2,
  totalComments: 8,
  publishedComments: 6,
  reportedComments: 1,
  hiddenComments: 1,
  pendingReports: 3,
};

const reviewRow: AdminReviewItem = {
  id: "rev-1",
  eventId: "ev-1",
  eventTitle: "Indie Night",
  organizerId: "org-1",
  organizerName: "GenZania Entertainment",
  userId: "u-cust-1",
  reviewerName: "Phạm Khánh Linh",
  rating: 4,
  content: "Âm thanh khá ổn nhưng check-in hơi đông.",
  media: [],
  status: "PUBLISHED",
  pendingReportCount: 1,
  helpfulCount: 5,
  hasReply: false,
  createdAt: "2026-02-05T10:00:00Z",
};

const detailPayload: AdminInteractionDetail = {
  targetType: "REVIEW",
  targetId: "rev-1",
  status: "PUBLISHED",
  hiddenReason: null,
  content: "Âm thanh khá ổn nhưng check-in hơi đông.",
  rating: 4,
  authorId: "u-cust-1",
  authorName: "Phạm Khánh Linh",
  eventId: "ev-1",
  eventTitle: "Indie Night",
  organizerId: "org-1",
  organizerName: "GenZania Entertainment",
  attendanceVerified: true,
  media: [],
  reply: null,
  reports: [
    {
      id: "rep-1",
      targetType: "REVIEW",
      targetId: "rev-1",
      targetVersion: 1,
      reporterId: "u-owner",
      reporterName: "GenZania Rep",
      reason: "SPAM",
      description: "Bị nghi spam",
      status: "PENDING",
      pendingGroupCount: 1,
      createdAt: "2026-02-06T09:00:00Z",
    },
  ],
  revisions: [
    {
      id: "rrev-1",
      version: 1,
      rating: 4,
      content: "Âm thanh khá ổn nhưng check-in hơi đông.",
      media: [],
      editedBy: "u-cust-1",
      createdAt: "2026-02-05T10:00:00Z",
    },
  ],
  auditLogs: [
    {
      id: "log-1",
      targetType: "REVIEW",
      targetId: "rev-1",
      actorId: "u-admin-1",
      action: "RESTORE",
      previousStatus: "HIDDEN",
      newStatus: "PUBLISHED",
      reason: "Xác minh lại hợp lệ",
      createdAt: "2026-02-06T12:00:00Z",
    },
  ],
  createdAt: "2026-02-05T10:00:00Z",
};

describe("Phase 5 Admin Interaction & Moderation Console UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(interactionApi.adminGetInteractionSummary).mockResolvedValue(summary);
  });

  afterEach(() => {
    cleanup();
  });

  it("AdminSidebar groups Tương tác under content and resolves all 3 admin interaction tabs", () => {
    const contentGroup = adminNavGroups.find((g) => g.id === "content");
    expect(contentGroup?.items.some((i) => i.path === PATHS.ADMIN_INTERACTIONS && i.label === "Tương tác")).toBe(true);

    for (const p of [
      PATHS.ADMIN_INTERACTIONS_REVIEWS,
      PATHS.ADMIN_INTERACTIONS_COMMENTS,
      PATHS.ADMIN_INTERACTIONS_REPORTS,
    ]) {
      const resolved = resolveAdminNavigation(p);
      expect(resolved?.group.id).toBe("content");
      expect(resolved?.item.path).toBe(PATHS.ADMIN_INTERACTIONS);
    }
  });

  it("AdminInteractionsLayout renders 3 underline tabs with pending reports badge", async () => {
    const router = createMemoryRouter(
      [
        {
          element: <AdminInteractionsLayout />,
          children: [
            { path: PATHS.ADMIN_INTERACTIONS_REVIEWS, element: <div>Reviews Tab Body</div> },
            { path: PATHS.ADMIN_INTERACTIONS_COMMENTS, element: <div>Comments Tab Body</div> },
            { path: PATHS.ADMIN_INTERACTIONS_REPORTS, element: <div>Reports Tab Body</div> },
          ],
        },
      ],
      { initialEntries: [PATHS.ADMIN_INTERACTIONS_REVIEWS] },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText("Reviews Tab Body")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Quản lý tương tác" });
    expect(within(nav).getByRole("link", { name: "Đánh giá" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Bình luận & hỏi đáp" })).toBeInTheDocument();
    const reportTab = within(nav).getByRole("link", { name: /Báo cáo vi phạm/ });
    expect(await within(reportTab).findByText("3")).toBeInTheDocument();
  });

  it.each([
    PATHS.ADMIN_INTERACTIONS_REVIEWS,
    PATHS.ADMIN_INTERACTIONS_COMMENTS,
    PATHS.ADMIN_INTERACTIONS_REPORTS,
  ])("keeps the interaction sidebar link selected at %s", (path) => {
    render(<MemoryRouter initialEntries={[path]}><AdminLayout /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Tương tác" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps the review table headers when no results match", async () => {
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({
      items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0,
    });
    render(<MemoryRouter><AdminInteractionReviewsPage /></MemoryRouter>);
    expect(await screen.findByText("Không có đánh giá nào khớp bộ lọc.")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Đánh giá sự kiện" });
    expect(within(table).getByRole("columnheader", { name: "Người đánh giá" })).toBeInTheDocument();
    const resizeHandle = within(table).getByTitle(/Thay đổi độ rộng cột Người đánh giá/);
    fireEvent.keyDown(resizeHandle, { key: "ArrowRight" });
    expect(table).toHaveClass("blog-management-table-resizable");
    fireEvent.doubleClick(resizeHandle);
    expect(table).not.toHaveClass("blog-management-table-resizable");
    expect(screen.getByRole("button", { name: "Làm mới" })).toBeEnabled();
  });

  it("keeps zero and incomplete risk distinct from unscored and sends review risk filters and sorting to the server", async () => {
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({
      items: [
        { ...reviewRow, risk: { id: "scan-zero", status: "COMPLETE", risk_score: 0, risk_level: "LOW", complete: false } },
        { ...reviewRow, id: "rev-2", reviewerName: "Đánh giá cũ", risk: null },
      ], page: 0, pageSize: 10, totalItems: 2, totalPages: 1,
    });
    render(<MemoryRouter><AdminInteractionReviewsPage /></MemoryRouter>);
    const zeroRow = await screen.findByRole("row", { name: /Phạm Khánh Linh/ });
    const badge = within(zeroRow).getByTestId("risk-badge");
    expect(badge).toHaveTextContent("0");
    expect(badge).toHaveClass("text-emerald-700");
    expect(badge).not.toHaveTextContent("/100");
    expect(within(zeroRow).getByText("Chưa đủ lớp")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Đánh giá cũ/ })).getByText("Chưa chấm")).toBeInTheDocument();

    const table = screen.getByRole("table", { name: "Đánh giá sự kiện" });
    const riskHeader = within(table).getByRole("columnheader", { name: "Rủi ro" });
    expect(riskHeader.nextElementSibling).toHaveTextContent("Trạng thái");
    fireEvent.change(screen.getByRole("combobox", { name: "Rủi ro" }), { target: { value: "INCOMPLETE" } });
    fireEvent.click(within(riskHeader).getByRole("button", { name: "Rủi ro" }));
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ risk: "INCOMPLETE", sortBy: "riskScore", sortDirection: "DESC", page: 0 }),
    ));
  });

  it("rescans the organizer reply independently, refreshes a queued result and opens reply moderation", async () => {
    const reply = {
      id: "reply-1", reviewId: "rev-1", organizerId: "org-1", organizerName: "BTC",
      organizerVerified: true, content: "Cảm ơn bạn đã góp ý", status: "PUBLISHED", createdAt: reviewRow.createdAt,
    };
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({ items: [reviewRow], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    vi.mocked(interactionApi.adminGetInteractionDetail)
      .mockResolvedValueOnce({ ...detailPayload, reply })
      .mockResolvedValueOnce({
        ...detailPayload, reply,
        replyRisk: { id: "reply-scan", status: "COMPLETE", complete: true, risk_score: 74, risk_level: "HIGH", reasons: ["Phát hiện từ dữ liệu thật"] },
      })
      .mockResolvedValueOnce({ ...detailPayload, targetType: "REVIEW_REPLY", targetId: reply.id, content: reply.content });
    vi.mocked(interactionApi.adminRescanInteractionRisk).mockResolvedValue({ id: "reply-scan", status: "QUEUED" });

    render(<MemoryRouter><AdminInteractionReviewsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Kiểm duyệt" }));
    const card = await screen.findByRole("region", { name: /SesiScan.*phản hồi/ });
    const rescan = within(card).getByRole("button", { name: "Quét lại" });
    fireEvent.click(rescan);
    expect(rescan).toBeDisabled();
    await waitFor(() => expect(interactionApi.adminRescanInteractionRisk).toHaveBeenCalledWith("REVIEW_REPLY", reply.id));
    expect(await within(card).findByText("Phát hiện từ dữ liệu thật", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(rescan).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Kiểm duyệt phản hồi" }));
    await waitFor(() => expect(interactionApi.adminGetInteractionDetail).toHaveBeenLastCalledWith("REVIEW_REPLY", reply.id));
  });

  it("shows supplied findings and coverage even when SesiScan cannot return a total", async () => {
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({ items: [reviewRow], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    vi.mocked(interactionApi.adminGetInteractionDetail).mockResolvedValue({
      ...detailPayload,
      risk: {
        id: "partial", status: "COMPLETE", risk_score: null, risk_level: null, complete: false,
        coverage: { rules: true, signals: { assessed: 0, total: 2, missing: [] }, ai: "failed" },
        reason_items: [{ layer: "RULE", code: "RULE_TEXT", message: "Quy tắc tìm thấy dấu hiệu", weight: 15 }],
      },
    });
    render(<MemoryRouter><AdminInteractionReviewsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Kiểm duyệt" }));
    const card = await screen.findByRole("region", { name: "Kết quả phân tích SesiScan" });
    expect(within(card).getByText("Chưa chấm")).toBeInTheDocument();
    expect(within(card).getByText("Đã đánh giá 0/2 tín hiệu")).toBeInTheDocument();
    expect(within(card).getByText("Quy tắc tìm thấy dấu hiệu")).toBeInTheDocument();
    expect(within(card).queryByText("/100")).not.toBeInTheDocument();
  });

  it("requests server-side sorting and changes page size using the design system control", async () => {
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({
      items: [reviewRow], page: 0, pageSize: 10, totalItems: 24, totalPages: 3,
    });
    render(<MemoryRouter><AdminInteractionReviewsPage /></MemoryRouter>);
    const table = screen.getByRole("table", { name: "Đánh giá sự kiện" });
    await within(table).findByText(reviewRow.reviewerName);

    fireEvent.click(within(table).getByRole("button", { name: "Ngày gửi" }));
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "createdAt", sortDirection: "ASC", page: 0 }),
    ));

    fireEvent.change(await screen.findByRole("combobox", { name: "Số bản ghi/trang" }), {
      target: { value: "20" },
    });
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageSize: 20, sortDirection: "ASC", page: 0 }),
    ));

    await within(table).findByText(reviewRow.reviewerName);
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageSize: 20, sortDirection: "ASC", page: 1 }),
    ));

    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    expect(screen.getByLabelText("Từ ngày")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ dateFrom: "2026-01-01", page: 0 }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ dateFrom: undefined, dateTo: undefined }),
    ));

    fireEvent.change(screen.getByRole("combobox", { name: "Lọc theo số sao" }), { target: { value: "4" } });
    const search = screen.getByRole("searchbox", { name: "Tìm nội dung đánh giá" });
    fireEvent.change(search, { target: { value: "âm thanh" } });
    fireEvent.submit(search.closest("form")!);
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ rating: 4, keyword: "âm thanh", page: 0 }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    expect(search).toHaveValue("");
    await waitFor(() => expect(interactionApi.adminListReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ rating: undefined, keyword: undefined, page: 0 }),
    ));
  });

  it("AdminInteractionReviewsPage enforces post-moderation statuses, independent Có báo cáo toggle, text-only reviewer, mandatory reason, audit logs, and zero edit controls", async () => {
    vi.mocked(interactionApi.adminListReviews).mockResolvedValue({
      items: [reviewRow],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.adminGetInteractionDetail).mockResolvedValue(detailPayload);
    vi.mocked(interactionApi.adminHideInteraction).mockResolvedValue({
      ...detailPayload,
      status: "HIDDEN",
      hiddenReason: "Vi phạm chính sách",
    });

    render(
      <MemoryRouter>
        <AdminInteractionReviewsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Phạm Khánh Linh")).toBeInTheDocument();
    });
    // Text-only reviewer cell (no avatar <img> in reviews table)
    expect(screen.queryByAltText("Phạm Khánh Linh")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Công khai" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Đã ẩn" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Đã xóa" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Có báo cáo/i }));
    await waitFor(() => {
      expect(interactionApi.adminListReviews).toHaveBeenCalledWith(
        expect.objectContaining({ reportedOnly: true }),
      );
    });

    // Open AdminModerationDrawer
    fireEvent.click(screen.getByRole("button", { name: "Kiểm duyệt" }));
    await waitFor(() => {
      expect(screen.getByText("Phiên bản v1 · 4★")).toBeInTheDocument();
      expect(screen.getByText(/Khôi phục nội dung \(Đã ẩn → Công khai\)/)).toBeInTheDocument();
    });

    // NO customer rating or content editing controls inside drawer
    expect(screen.queryByRole("button", { name: /Sửa đánh giá/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();

    // Require mandatory reason before hiding
    fireEvent.click(screen.getByRole("button", { name: "Ẩn nội dung" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/nhập lý do kiểm duyệt bắt buộc/i);
    expect(interactionApi.adminHideInteraction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Lý do kiểm duyệt"), {
      target: { value: "Vi phạm chính sách" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ẩn nội dung" }));

    await waitFor(() => {
      expect(interactionApi.adminHideInteraction).toHaveBeenCalledWith(
        "REVIEW",
        "rev-1",
        "Vi phạm chính sách",
      );
    });
  });

  it("AdminInteractionCommentsPage filters BLOG_POST vs EVENT comments", async () => {
    const commentRow: AdminCommentItem = {
      id: "c-1",
      targetType: "BLOG_POST",
      targetId: "post-1",
      targetTitle: "Hướng dẫn đặt vé",
      targetSlug: "huong-dan-dat-ve",
      targetOrganizerName: "Halo Music",
      targetAuthorName: "Bảo An",
      authorId: "u-1",
      authorName: "Hoàng Nam",
      authorType: "USER",
      content: "Bài viết rất chi tiết!",
      status: "PUBLISHED",
      pendingReportCount: 0,
      replyCount: 1,
      createdAt: "2026-02-05T11:00:00Z",
    };

    vi.mocked(interactionApi.adminListComments).mockResolvedValue({
      items: [commentRow],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <AdminInteractionCommentsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Hướng dẫn đặt vé")).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Hướng dẫn đặt vé" })).toHaveAttribute("href", "/blog/huong-dan-dat-ve");
    expect(screen.getByText("BTC · Halo Music")).toBeInTheDocument();
    expect(screen.getByText("Tác giả · Bảo An")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hỏi đáp" })).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Nguồn nội dung" }), { target: { value: "BLOG_POST" } });
    await waitFor(() => {
      expect(interactionApi.adminListComments).toHaveBeenLastCalledWith(
        expect.objectContaining({ targetType: "BLOG_POST" }),
      );
    });
    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-02-01" } });
    expect(interactionApi.adminListComments).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "BLOG_POST", dateFrom: undefined }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(interactionApi.adminListComments).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "BLOG_POST", dateFrom: "2026-02-01" }),
    ));
    fireEvent.change(screen.getByRole("combobox", { name: "Rủi ro" }), { target: { value: "UNSCORED" } });
    fireEvent.click(screen.getByRole("button", { name: "Rủi ro" }));
    await waitFor(() => expect(interactionApi.adminListComments).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "BLOG_POST", dateFrom: "2026-02-01", risk: "UNSCORED", sortBy: "riskScore" }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    await waitFor(() => expect(interactionApi.adminListComments).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: undefined, dateFrom: undefined, risk: undefined, page: 0 }),
    ));
  });

  it("AdminInteractionReportsPage lists reports and resolves via AdminModerationDrawer", async () => {
    const reportRow: ReportItem = {
      id: "rep-1",
      targetType: "REVIEW",
      targetId: "rev-1",
      targetVersion: 1,
      reporterId: "u-owner",
      reporterName: "GenZania Rep",
      reason: "SPAM",
      status: "PENDING",
      targetSnippet: "Âm thanh khá ổn nhưng check-in hơi đông.",
      targetStatus: "PUBLISHED",
      pendingGroupCount: 2,
      createdAt: "2026-02-06T09:00:00Z",
    };

    vi.mocked(interactionApi.adminListReports).mockResolvedValue({
      items: [reportRow],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.adminGetInteractionDetail).mockResolvedValue(detailPayload);
    vi.mocked(interactionApi.adminResolveReport).mockResolvedValue({
      ...reportRow,
      status: "RESOLVED",
    });

    render(
      <MemoryRouter>
        <AdminInteractionReportsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("2 báo cáo")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Lọc loại nội dung bị báo cáo" }), { target: { value: "REVIEW" } });
    await waitFor(() => expect(interactionApi.adminListReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "REVIEW", status: undefined }),
    ));
    expect(screen.queryByRole("button", { name: /Báo cáo người dùng|Cảnh báo SesiScan/ })).not.toBeInTheDocument();
    const status = screen.getByRole("combobox", { name: "Lọc trạng thái báo cáo" });
    fireEvent.click(screen.getByRole("button", { name: "Chờ xử lý" }));
    expect(status).toHaveValue("PENDING");
    fireEvent.change(status, { target: { value: "RESOLVED" } });
    expect(screen.getByRole("button", { name: "Đã xử lý" })).toHaveAttribute("aria-pressed", "true");
    const search = screen.getByRole("searchbox", { name: /Tìm theo nội dung báo cáo/ });
    fireEvent.change(search, { target: { value: "  âm thanh  " } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(interactionApi.adminListReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "REVIEW", status: "RESOLVED", keyword: "âm thanh" }),
    ));
    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-02-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(interactionApi.adminListReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyword: "âm thanh", dateFrom: "2026-02-01", page: 0 }),
    ));
    fireEvent.change(screen.getByRole("combobox", { name: "Rủi ro" }), { target: { value: "HIGH" } });
    fireEvent.click(screen.getByRole("button", { name: "Rủi ro" }));
    await waitFor(() => expect(interactionApi.adminListReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: "REVIEW", status: "RESOLVED", risk: "HIGH", sortBy: "riskScore", grouped: true }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    await waitFor(() => expect(interactionApi.adminListReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetType: undefined, status: undefined, keyword: undefined, dateFrom: undefined, page: 0 }),
    ));

    fireEvent.click(screen.getByRole("button", { name: "Xử lý" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Ẩn nội dung & Xử lý báo cáo" })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Lý do kiểm duyệt"), {
      target: { value: "Xác nhận spam" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ẩn nội dung & Xử lý báo cáo" }));

    await waitFor(() => {
      expect(interactionApi.adminResolveReport).toHaveBeenCalledWith("rep-1", {
        action: "HIDE_CONTENT",
        note: "Xác nhận spam",
        resolveAllForTarget: true,
      });
    });
  });
});
