// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { BlogCommentSection } from "@/components/interaction/BlogCommentSection";
import { EventReviewsSection } from "@/components/interaction/EventReviewsSection";
import { EventQaSection } from "@/components/interaction/EventQaSection";
import MyReviewsPage from "@/features/reviews/MyReviewsPage";
import { OrganizerReviewsWorkspace } from "@/features/organizer/interaction/OrganizerReviewsWorkspace";
import EventManageQuestionsPage from "@/features/organizer/event-manage/EventManageQuestionsPage";
import AdminInteractionReportsPage from "@/features/admin/interactions/AdminInteractionReportsPage";
import { interactionApi } from "@/services/interactionApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { eventApi } from "@/services/eventApi";
import type { EventDetailData } from "@/types";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/services/keycloakSession", () => ({
  getKeycloakSession: () => ({
    isAuthenticated: () => true,
    getCurrentToken: () => null,
  }),
}));

vi.mock("@/services/userApi", () => ({
  getCachedUserProfile: () => ({ id: "u-1", roles: ["USER"] }),
  parseJwt: () => null,
}));

vi.mock("@/services/organizerProfileApi", () => ({
  organizerProfileApi: { getMyOrganizations: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: { getMyEvents: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>("@/services/interactionApi");
  return {
    ...actual,
    interactionApi: {
      getBlogComments: vi.fn(),
      getEventReviews: vi.fn(),
      getEventRatingSummary: vi.fn(),
      getEventReviewEligibility: vi.fn(),
      getMyReviews: vi.fn(),
      getEligibleEvents: vi.fn(),
      getEventQuestions: vi.fn(),
      getOrganizerScopedReviews: vi.fn(),
      getOrganizerReviewSummary: vi.fn(),
      getOrganizerEventQuestions: vi.fn(),
      adminListReports: vi.fn(),
      adminGetInteractionDetail: vi.fn(),
    },
  };
});

const baseEvent: EventDetailData = {
  id: "ev-1",
  title: "Indie Fest",
  locationName: "HCMC",
  address: "Q1",
  minPrice: 100000,
  startTime: "2025-01-01T10:00:00Z",
  endTime: "2025-01-01T12:00:00Z",
  posterImage: "https://cdn.example/p.jpg",
  datesSummary: "01/01/2025",
  extraDaysCount: 0,
  author: "GenZania",
  director: "",
  cast: [],
  descriptionText: "Desc",
  galleryImages: [],
  showtimes: [],
  organizer: { id: "org-1", name: "GenZania", avatar: "", description: "" },
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(organizerProfileApi.getMyOrganizations).mockResolvedValue([]);
  vi.mocked(eventApi.getMyEvents).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
});

describe("useHighlightTarget and destination deep-link highlighting", () => {
  it("useHighlightTarget scrolls DOM target into view, highlights temporarily, and reports missing items", async () => {
    const div = document.createElement("div");
    div.id = "comment-c-1";
    document.body.appendChild(div);

    const { result, rerender } = renderHook(
      ({ targetId, itemIds }: { targetId: string | null; itemIds: string[] }) =>
        useHighlightTarget({ targetId, domIdPrefix: "comment-", ready: true, itemIds, durationMs: 5000 }),
      { initialProps: { targetId: "c-1" as string | null, itemIds: ["c-1"] } },
    );

    await waitFor(() => {
      expect(result.current.isHighlighted("c-1")).toBe(true);
      expect(result.current.notFound).toBe(false);
    });
    expect(div.scrollIntoView).toHaveBeenCalled();

    rerender({ targetId: "c-missing", itemIds: ["c-1"] });
    await waitFor(() => {
      expect(result.current.notFound).toBe(true);
      expect(result.current.highlightedId).toBeNull();
    });

    document.body.removeChild(div);
  });

  it("highlights target comment/reply in BlogCommentSection and shows fallback when missing", async () => {
    vi.mocked(interactionApi.getBlogComments).mockResolvedValue({
      items: [
        {
          id: "c-1",
          targetType: "BLOG_POST",
          targetId: "post-1",
          authorId: "u-2",
          authorName: "Alice",
          authorType: "CUSTOMER",
          organizerVerified: false,
          content: "Hay quá",
          status: "PUBLISHED",
          likeCount: 1,
          replyCount: 1,
          createdAt: "2026-01-01T10:00:00Z",
          replies: [
            {
              id: "r-1",
              targetType: "BLOG_POST",
              targetId: "post-1",
              parentId: "c-1",
              authorId: "u-3",
              authorName: "Bob",
              authorType: "CUSTOMER",
              organizerVerified: false,
              content: "Đồng ý",
              status: "PUBLISHED",
              likeCount: 0,
              replyCount: 0,
              createdAt: "2026-01-01T11:00:00Z",
              replies: [],
            },
          ],
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/blog/demo?commentId=c-1&replyId=r-1"]}>
        <BlogCommentSection postId="post-1" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("comment-r-1")).toHaveAttribute("data-highlighted", "true");
    });

    cleanup();

    render(
      <MemoryRouter initialEntries={["/blog/demo?commentId=c-404"]}>
        <BlogCommentSection postId="post-1" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Bình luận được liên kết hiện không hiển thị/)).toBeInTheDocument();
    });
  });

  it("highlights target review in EventReviewsSection and question/reply in EventQaSection", async () => {
    vi.mocked(interactionApi.getEventRatingSummary).mockResolvedValue({
      targetType: "EVENT",
      targetId: "ev-1",
      totalReviews: 1,
      ratingSum: 5,
      averageRating: 5,
      distribution: { "5": 1, "4": 0, "3": 0, "2": 0, "1": 0 },
      positiveReviews: 1,
      positiveRate: 100,
    });
    vi.mocked(interactionApi.getEventReviewEligibility).mockResolvedValue({
      eligible: false,
      reasonCode: "EVENT_NOT_ENDED",
      attendanceVerified: false,
      canEdit: false,
    });
    vi.mocked(interactionApi.getEventReviews).mockResolvedValue({
      items: [
        {
          id: "rev-1",
          eventId: "ev-1",
          eventTitle: "Indie Fest",
          reviewerName: "Minh",
          attendanceVerified: true,
          rating: 5,
          content: "Tuyệt vời",
          media: [],
          status: "PUBLISHED",
          helpfulCount: 0,
          viewerMarkedHelpful: false,
          reply: null,
          createdAt: "2026-01-02T10:00:00Z",
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/events/ev-1?tab=reviews&reviewId=rev-1"]}>
        <EventReviewsSection event={baseEvent} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("review-rev-1")).toHaveAttribute("data-highlighted", "true");
    });

    cleanup();

    vi.mocked(interactionApi.getEventQuestions).mockResolvedValue({
      items: [
        {
          id: "q-1",
          targetType: "EVENT",
          targetId: "ev-1",
          authorId: "u-2",
          authorName: "Lan",
          authorType: "CUSTOMER",
          organizerVerified: false,
          content: "Mấy giờ mở cửa?",
          status: "PUBLISHED",
          likeCount: 0,
          replyCount: 1,
          createdAt: "2026-01-02T10:00:00Z",
          replies: [
            {
              id: "qr-1",
              targetType: "EVENT",
              targetId: "ev-1",
              parentId: "q-1",
              authorId: "org-1",
              authorName: "BTC",
              authorType: "ORGANIZER",
              organizerName: "GenZania",
              organizerVerified: true,
              content: "18:00 bạn nhé",
              status: "PUBLISHED",
              likeCount: 0,
              replyCount: 0,
              createdAt: "2026-01-02T11:00:00Z",
              replies: [],
            },
          ],
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/events/ev-1?tab=qa&questionId=q-1&replyId=qr-1"]}>
        <EventQaSection eventId="ev-1" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("reply-qr-1")).toHaveAttribute("data-highlighted", "true");
    });
  });

  it("opens reviewed tab and highlights target review in MyReviewsPage", async () => {
    vi.mocked(interactionApi.getEligibleEvents).mockResolvedValue([]);
    vi.mocked(interactionApi.getMyReviews).mockResolvedValue({
      items: [
        {
          id: "my-rev-1",
          eventId: "ev-1",
          eventTitle: "Indie Fest",
          rating: 5,
          content: "Rất tốt",
          media: [],
          status: "PUBLISHED",
          attendanceVerified: true,
          helpfulCount: 1,
          createdAt: "2026-01-03T10:00:00Z",
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/account/reviews?tab=reviewed&reviewId=my-rev-1"]}>
        <MyReviewsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("review-my-rev-1")).toHaveAttribute("data-highlighted", "true");
    });
  });

  it("highlights review and opens ReviewDetailDrawer in OrganizerReviewsWorkspace", async () => {
    vi.mocked(interactionApi.getOrganizerReviewSummary).mockResolvedValue({
      totalReviews: 1,
      averageRating: 5,
      repliedCount: 0,
      unrepliedCount: 1,
      replyRate: 0,
    });
    vi.mocked(interactionApi.getOrganizerScopedReviews).mockResolvedValue({
      items: [
        {
          id: "org-rev-1",
          eventId: "ev-1",
          eventTitle: "Indie Fest",
          organizerId: "org-1",
          organizerName: "GenZania",
          reviewerName: "Khánh",
          attendanceVerified: true,
          rating: 5,
          content: "Tuyệt vời",
          media: [],
          status: "PUBLISHED",
          helpfulCount: 0,
          pendingReportCount: 0,
          replied: false,
          reply: null,
          createdAt: "2026-01-04T10:00:00Z",
          updatedAt: null,
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/organizer/reviews?reviewId=org-rev-1"]}>
        <OrganizerReviewsWorkspace />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("review-org-rev-1")).toHaveAttribute("data-highlighted", "true");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });

  it("highlights target question in EventManageQuestionsPage", async () => {
    vi.mocked(interactionApi.getOrganizerEventQuestions).mockResolvedValue({
      items: [
        {
          id: "q-org-1",
          targetType: "EVENT",
          targetId: "ev-1",
          authorId: "u-5",
          authorName: "Nam",
          authorType: "CUSTOMER",
          organizerVerified: false,
          content: "Có chỗ gửi xe không?",
          status: "PUBLISHED",
          likeCount: 0,
          replyCount: 0,
          createdAt: "2026-01-04T10:00:00Z",
          replies: [],
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter initialEntries={["/organizer/events/ev-1/manage/questions?questionId=q-org-1"]}>
        <Routes>
          <Route path="/organizer/events/:eventId/manage/questions" element={<EventManageQuestionsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("question-q-org-1")).toHaveAttribute("data-highlighted", "true");
    });
  });

  it("highlights report row and opens AdminModerationDrawer in AdminInteractionReportsPage", async () => {
    vi.mocked(interactionApi.adminListReports).mockResolvedValue({
      items: [
        {
          id: "rep-1",
          targetType: "REVIEW",
          targetId: "rev-1",
          targetVersion: 1,
          reporterId: "u-9",
          reporterName: "Reporter",
          reason: "SPAM",
          status: "PENDING",
          pendingGroupCount: 1,
          createdAt: "2026-01-05T10:00:00Z",
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.adminGetInteractionDetail).mockResolvedValue({
      targetType: "REVIEW",
      targetId: "rev-1",
      status: "PUBLISHED",
      hiddenReason: null,
      content: "Spam content",
      authorId: "u-2",
      authorName: "User",
      attendanceVerified: true,
      media: [],
      reports: [],
      revisions: [],
      auditLogs: [],
    });

    await act(async () => {
      render(
        <MemoryRouter initialEntries={["/admin/interactions/reports?reportId=rep-1&targetType=REVIEW&targetId=rev-1"]}>
          <AdminInteractionReportsPage />
        </MemoryRouter>,
      );
    });

    await waitFor(() => {
      expect(document.getElementById("report-rep-1")).toHaveAttribute("data-highlighted", "true");
      expect(vi.mocked(interactionApi.adminGetInteractionDetail)).toHaveBeenCalledWith("REVIEW", "rev-1");
    });
  });

  it("loads page > 1 via focusId without reload loop, supports subsequent manual pagination, and falls back to page 0 on 404", async () => {
    vi.mocked(interactionApi.getBlogComments)
      .mockResolvedValueOnce({
        items: [
          {
            id: "c-page2",
            targetType: "BLOG_POST",
            targetId: "post-1",
            authorId: "u-2",
            authorName: "Trang 3",
            authorType: "CUSTOMER",
            organizerVerified: false,
            content: "Bình luận ở trang 3",
            status: "PUBLISHED",
            likeCount: 0,
            replyCount: 0,
            createdAt: "2026-01-01T10:00:00Z",
            replies: [],
          },
        ],
        page: 2,
        pageSize: 10,
        totalItems: 25,
        totalPages: 3,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "c-page1",
            targetType: "BLOG_POST",
            targetId: "post-1",
            authorId: "u-1",
            authorName: "Trang 1",
            authorType: "CUSTOMER",
            organizerVerified: false,
            content: "Bình luận ở trang 1",
            status: "PUBLISHED",
            likeCount: 0,
            replyCount: 0,
            createdAt: "2026-01-02T10:00:00Z",
            replies: [],
          },
        ],
        page: 0,
        pageSize: 10,
        totalItems: 25,
        totalPages: 3,
      });

    render(
      <MemoryRouter initialEntries={["/blog/demo?commentId=c-page2"]}>
        <BlogCommentSection postId="post-1" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.getElementById("comment-c-page2")).toHaveAttribute("data-highlighted", "true");
    });

    // Chỉ gọi 1 lần ban đầu với focusId (không lặp tải lại khi trang đồng bộ sang trang 2)
    expect(interactionApi.getBlogComments).toHaveBeenCalledTimes(1);
    expect(interactionApi.getBlogComments).toHaveBeenCalledWith("post-1", 0, 10, "newest", "c-page2");

    // Chuyển trang thủ công về trang 1 (page chỉ số 0) sẽ bỏ focusId
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    await waitFor(() => {
      expect(screen.getByText("Bình luận ở trang 1")).toBeInTheDocument();
    });
    expect(interactionApi.getBlogComments).toHaveBeenCalledTimes(2);
    expect(interactionApi.getBlogComments).toHaveBeenLastCalledWith("post-1", 0, 10, "newest");

    cleanup();
    vi.clearAllMocks();

    // Lỗi 404 với focusId sẽ lùi về trang 0 không kèm focusId và hiển thị thông báo nhẹ không chặn thao tác
    vi.mocked(interactionApi.getEventQuestions)
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({
        items: [],
        page: 0,
        pageSize: 10,
        totalItems: 0,
        totalPages: 0,
      });

    render(
      <MemoryRouter initialEntries={["/events/ev-1?tab=qa&questionId=q-deleted"]}>
        <EventQaSection eventId="ev-1" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Nội dung được liên kết đã bị xóa hoặc bị ẩn/)).toBeInTheDocument();
    });
    expect(interactionApi.getEventQuestions).toHaveBeenNthCalledWith(1, "ev-1", expect.objectContaining({ focusId: "q-deleted", page: 0 }));
    expect(interactionApi.getEventQuestions).toHaveBeenNthCalledWith(2, "ev-1", expect.objectContaining({ page: 0 }));
    expect(vi.mocked(interactionApi.getEventQuestions).mock.calls[1][1]).not.toHaveProperty("focusId");
  });
});
