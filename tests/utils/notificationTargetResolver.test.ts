import { afterEach, describe, expect, it, vi } from "vitest";
import type { NotificationItem } from "@/types";
import { resolveNotificationTarget } from "@/utils/notificationTargetResolver";

const {
  getPostBySlug,
  organizerGetPost,
  adminModerationDetail,
  getEventById,
  adminGetInteractionDetail,
  getOrganizerEventQuestions,
  getOrganizerEventReviews,
  getOrganizerScopedReviews,
  getBlogComments,
  getEventReviews,
  getEventQuestions,
  getMyReviews,
  getEventReviewEligibility,
} = vi.hoisted(() => ({
  getPostBySlug: vi.fn(),
  organizerGetPost: vi.fn(),
  adminModerationDetail: vi.fn(),
  getEventById: vi.fn(),
  adminGetInteractionDetail: vi.fn(),
  getOrganizerEventQuestions: vi.fn(),
  getOrganizerEventReviews: vi.fn(),
  getOrganizerScopedReviews: vi.fn(),
  getBlogComments: vi.fn(),
  getEventReviews: vi.fn(),
  getEventQuestions: vi.fn(),
  getMyReviews: vi.fn(),
  getEventReviewEligibility: vi.fn(),
}));

vi.mock("@/services/blogApi", () => ({
  blogApi: { getPostBySlug },
  isBlogNotFoundError: (err: { response?: { status?: number } }) => err?.response?.status === 404,
}));

vi.mock("@/services/blogManagementApi", () => ({
  blogManagementApi: { organizerGetPost, adminModerationDetail, adminGetPost: vi.fn() },
  extractBlogApiError: () => ({ status: null, code: null, message: "", isConflict: false, isForbidden: false, isNotFound: false }),
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: { getEventById },
}));

vi.mock("@/services/interactionApi", () => ({
  interactionApi: {
    adminGetInteractionDetail,
    getOrganizerEventQuestions,
    getOrganizerEventReviews,
    getOrganizerScopedReviews,
    getBlogComments,
    getEventReviews,
    getEventQuestions,
    getMyReviews,
    getEventReviewEligibility,
  },
}));

const item = (type: string, variables?: Record<string, unknown>): NotificationItem => ({
  id: "n-1",
  userId: "u-1",
  type,
  title: "Title",
  message: "Msg",
  variablesJson: variables ? JSON.stringify(variables) : null,
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("resolveNotificationTarget", () => {
  it("passes through legacy financial and ticket targets without API probing", async () => {
    const res = await resolveNotificationTarget(item("TICKETS_ISSUED", { bookingCode: "HALO-10" }), "customer");
    expect(res).toEqual({ status: "ok", url: "/my-tickets/orders/HALO-10" });
    expect(getPostBySlug).not.toHaveBeenCalled();
    expect(getEventById).not.toHaveBeenCalled();
  });

  it("returns none when notification has no target for the role", async () => {
    expect(await resolveNotificationTarget(item("GENERAL"), "customer")).toEqual({ status: "none" });
    expect(await resolveNotificationTarget(item("SYSTEM_ANNOUNCEMENT"), "admin")).toEqual({ status: "none" });
  });

  it("checks public blog and exact comment/reply availability via focusId", async () => {
    getPostBySlug.mockResolvedValueOnce({ id: "p-1", slug: "live-post" });
    getBlogComments.mockResolvedValueOnce({ items: [], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    expect(await resolveNotificationTarget(item("BLOG_COMMENT_CREATED", { postSlug: "live-post", commentId: "c-1" }), "customer"))
      .toEqual({ status: "ok", url: "/blog/live-post?commentId=c-1#blog-comments" });
    expect(getBlogComments).toHaveBeenCalledWith("live-post", 0, 10, "newest", "c-1");

    // Bài viết hiển thị nhưng bình luận/phản hồi đã ẩn hoặc xóa -> không khả dụng
    getPostBySlug.mockResolvedValueOnce({ id: "p-1", slug: "live-post" });
    getBlogComments.mockRejectedValueOnce({ response: { status: 404 } });
    const hiddenReply = await resolveNotificationTarget(
      item("BLOG_COMMENT_REPLIED", { postSlug: "live-post", commentId: "c-1", replyId: "r-hidden" }),
      "customer",
    );
    expect(hiddenReply.status).toBe("unavailable");
    expect(getBlogComments).toHaveBeenLastCalledWith("live-post", 0, 10, "newest", "r-hidden");

    getPostBySlug.mockRejectedValueOnce({ response: { status: 404 } });
    const unavailable = await resolveNotificationTarget(item("FOLLOWED_POST_PUBLISHED", { postSlug: "gone-post" }), "customer");
    expect(unavailable.status).toBe("unavailable");
  });

  it("checks organizer blog post authorization and returns unavailable on 403", async () => {
    organizerGetPost.mockResolvedValueOnce({ id: "post-1" });
    const okRes = await resolveNotificationTarget(item("BLOG_CHANGES_REQUESTED", { postId: "post-1", revisionId: "rev-2" }), "organizer");
    expect(okRes).toEqual({ status: "ok", url: "/organizer/my-posts/post-1/edit?revisionId=rev-2" });

    organizerGetPost.mockRejectedValueOnce({ response: { status: 403 } });
    const res = await resolveNotificationTarget(item("BLOG_REJECTED", { postId: "post-1", revisionId: "rev-1" }), "organizer");
    expect(res.status).toBe("unavailable");
  });

  it("checks public event existence and exact review/Q&A availability via focusId", async () => {
    getEventById.mockResolvedValueOnce(null);
    const res = await resolveNotificationTarget(item("FOLLOWED_EVENT_SALE_UPCOMING", { eventId: "ev-404" }), "customer");
    expect(res.status).toBe("unavailable");

    getEventQuestions.mockResolvedValueOnce({ items: [], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    expect(await resolveNotificationTarget(item("EVENT_QUESTION_REPLIED", { eventId: "ev-1", commentId: "q-1", replyId: "r-1" }), "customer"))
      .toEqual({ status: "ok", url: "/events/ev-1?tab=qa&questionId=q-1&replyId=r-1#event-qa-section" });
    expect(getEventQuestions).toHaveBeenCalledWith("ev-1", { page: 0, pageSize: 10, focusId: "r-1" });

    // Hỏi đáp đã ẩn trong sự kiện đang hiển thị -> 404 -> không khả dụng
    getEventQuestions.mockRejectedValueOnce({ response: { status: 404 } });
    expect((await resolveNotificationTarget(item("EVENT_QUESTION_CREATED", { eventId: "ev-1", commentId: "q-gone" }), "customer")).status)
      .toBe("unavailable");

    // Đánh giá đã ẩn trong sự kiện đang hiển thị -> 404 -> không khả dụng
    getEventReviews.mockRejectedValueOnce({ response: { status: 404 } });
    expect((await resolveNotificationTarget(item("REVIEW_HELPFUL", { eventId: "ev-1", reviewId: "rev-gone" }), "customer")).status)
      .toBe("unavailable");
    expect(getEventReviews).toHaveBeenCalledWith("ev-1", { page: 0, pageSize: 10, focusId: "rev-gone" });

    // Đánh giá của tôi (khách hàng) đã xóa -> 404 -> không khả dụng
    getMyReviews.mockRejectedValueOnce({ response: { status: 404 } });
    expect((await resolveNotificationTarget(item("REVIEW_HIDDEN", { reviewId: "my-rev-gone" }), "customer")).status)
      .toBe("unavailable");
    expect(getMyReviews).toHaveBeenCalledWith(0, 10, "my-rev-gone");
  });

  it("checks organizer event reviews, scoped reviews, and questions with 403/404 handling", async () => {
    getOrganizerEventReviews.mockRejectedValueOnce({ response: { status: 403 } });
    const revokedReview = await resolveNotificationTarget(
      item("REVIEW_CREATED", { eventId: "ev-1", reviewId: "rev-1" }),
      "organizer",
    );
    expect(revokedReview.status).toBe("unavailable");
    if (revokedReview.status === "unavailable") {
      expect(revokedReview.reason).toContain("quyền");
    }
    expect(getOrganizerEventReviews).toHaveBeenCalledWith("ev-1", { pageSize: 10, focusId: "rev-1" });

    getOrganizerScopedReviews.mockRejectedValueOnce({ response: { status: 404 } });
    const deletedScoped = await resolveNotificationTarget(
      item("REVIEW_CREATED", { reviewId: "rev-deleted" }),
      "organizer",
    );
    expect(deletedScoped.status).toBe("unavailable");
    expect(getOrganizerScopedReviews).toHaveBeenCalledWith({ pageSize: 10, focusId: "rev-deleted" });

    getOrganizerEventQuestions.mockRejectedValueOnce({ response: { status: 403 } });
    const revokedQuestion = await resolveNotificationTarget(
      item("EVENT_QUESTION_CREATED", { eventId: "ev-1", commentId: "q-1" }),
      "organizer",
    );
    expect(revokedQuestion.status).toBe("unavailable");
    expect(getOrganizerEventQuestions).toHaveBeenCalledWith("ev-1", { pageSize: 10, focusId: "q-1" });
  });

  it("checks REVIEW_ELIGIBLE_REMINDER eligibility, existing review redirect, and ineligibility", async () => {
    getEventReviewEligibility.mockResolvedValueOnce({
      eligible: true,
      reasonCode: "ELIGIBLE",
      canEdit: false,
      attendanceVerified: true,
    });
    expect(await resolveNotificationTarget(item("REVIEW_ELIGIBLE_REMINDER", { eventId: "ev-1" }), "customer"))
      .toEqual({ status: "ok", url: "/account/reviews?tab=pending&eventId=ev-1" });

    getEventReviewEligibility.mockResolvedValueOnce({
      eligible: false,
      reasonCode: "REVIEW_ALREADY_EXISTS",
      existingReviewId: "rev-99",
      canEdit: true,
      attendanceVerified: true,
    });
    expect(await resolveNotificationTarget(item("REVIEW_ELIGIBLE_REMINDER", { eventId: "ev-1" }), "customer"))
      .toEqual({ status: "ok", url: "/account/reviews?tab=reviewed&reviewId=rev-99" });

    getEventReviewEligibility.mockResolvedValueOnce({
      eligible: false,
      reasonCode: "CONFLICT_OF_INTEREST",
      canEdit: false,
      attendanceVerified: false,
    });
    const ineligible = await resolveNotificationTarget(item("REVIEW_ELIGIBLE_REMINDER", { eventId: "ev-1" }), "customer");
    expect(ineligible.status).toBe("unavailable");
  });

  it("checks admin moderation/report availability and falls back to ok on transient 500 error", async () => {
    adminGetInteractionDetail.mockRejectedValueOnce({ response: { status: 404 } });
    expect((await resolveNotificationTarget(item("INTERACTION_REPORT_CREATED", { reportId: "rep-1", targetType: "REVIEW", targetId: "rev-1" }), "admin")).status)
      .toBe("unavailable");

    adminModerationDetail.mockRejectedValueOnce({ response: { status: 500 } });
    expect(await resolveNotificationTarget(item("BLOG_SUBMITTED", { revisionId: "rev-9" }), "admin"))
      .toEqual({ status: "ok", url: "/admin/blog/moderation/rev-9" });
  });

  it("checks the exact high-risk blog revision before navigating", async () => {
    const notice = item("BLOG_RISK_HIGH", { revisionId: "rev-7" });
    expect(await resolveNotificationTarget(notice, "admin"))
      .toEqual({ status: "ok", url: "/admin/blog/moderation/rev-7" });
    expect(adminModerationDetail).toHaveBeenCalledWith("rev-7");

    adminModerationDetail.mockRejectedValueOnce({ response: { status: 404 } });
    expect((await resolveNotificationTarget(notice, "admin")).status).toBe("unavailable");
    expect(await resolveNotificationTarget(notice, "organizer")).toEqual({ status: "none" });
  });
});
