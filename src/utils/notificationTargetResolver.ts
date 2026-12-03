import axios from "axios";
import type { Label } from "@/components/notifications/useLabel";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi } from "@/services/blogManagementApi";
import { eventApi } from "@/services/eventApi";
import { interactionApi } from "@/services/interactionApi";
import type { NotificationItem } from "@/types";
import {
  isSafeInternalPath,
  notificationTarget,
  plainNotificationField,
  type NotificationRole,
} from "./notificationTarget";

type NotificationDetail = {
  actorName?: string;
  categoryName?: string;
  publishedAt?: string;
  eventTitle?: string;
  rating?: number;
  reviewContent?: string | null;
};

export type NotificationTargetResolution =
  | { status: "ok"; url: string; detail?: NotificationDetail }
  | { status: "unavailable"; reason: string }
  | { status: "none" };

const PLAIN_SLUG = /^[A-Za-z0-9_-]{1,160}$/;

function getHttpStatus(err: unknown): number | null {
  if (axios.isAxiosError(err)) return err.response?.status ?? null;
  if (err && typeof err === "object") {
    const rec = err as { response?: { status?: number }; status?: number };
    return rec.response?.status ?? rec.status ?? null;
  }
  return null;
}

function isUnavailableHttpError(err: unknown): boolean {
  const status = getHttpStatus(err);
  return status === 403 || status === 404 || status === 410;
}

const text: Label = (vi) => vi;

const PASSTHROUGH_PREFIXES = ["RESALE_", "GIFT_", "TICKET_", "ORGANIZER_INVITATION_", "ORGANIZER_MEMBER_", "ORGANIZER_EVENT_ASSIGN"];
const PASSTHROUGH_TYPES = new Set([
  "TICKETS_ISSUED",
  "TICKET_ISSUED",
  "PAYOUT_APPROVED",
  "PAYOUT_REQUESTED",
  "PAYMENT_EXCEPTION",
  "NEW_EVENT_APPROVAL",
  "EVENT_UPDATED",
  "EVENT_APPROVED",
  "EVENT_UPDATE_APPROVED",
  "EVENT_REJECTED",
  "EVENT_CHANGES_REQUESTED",
  "ORGANIZER_APPLICATION_SUBMITTED",
  "SYSTEM_ANNOUNCEMENT",
  "ORGANIZER_ANNOUNCEMENT",
]);

/** Kiểm tra loại thông báo có thể điều hướng thẳng không cần gọi API kiểm tra tồn tại. */
export function isPassthroughNotificationType(type?: string | null): boolean {
  const value = type || "";
  return (
    PASSTHROUGH_TYPES.has(value)
    || PASSTHROUGH_PREFIXES.some((prefix) => value.startsWith(prefix))
    || value.includes("PAYOUT")
  );
}

/**
 * Kiểm tra quyền truy cập và tính khả dụng của đích đến thông báo trước khi điều hướng,
 * giúp hộp thư hiển thị thông báo thân thiện thay vì đưa người dùng tới trang 404 hoặc 403.
 */
export async function resolveNotificationTarget(
  item: NotificationItem,
  role: NotificationRole,
  label: Label = text,
): Promise<NotificationTargetResolution> {
  if (role === "admin" && item.type === "SYSTEM_ANNOUNCEMENT") {
    return { status: "none" };
  }
  const url = notificationTarget(item, role);
  if (!url) return { status: "none" };
  if (!isSafeInternalPath(url)) {
    return {
      status: "unavailable",
      reason: label("Liên kết thông báo không hợp lệ.", "This notification link is invalid."),
    };
  }

  const type = item.type || "";
  if (isPassthroughNotificationType(type)) {
    return { status: "ok", url };
  }

  const postSlug = plainNotificationField(item, "postSlug", PLAIN_SLUG)
    ?? plainNotificationField(item, "slug", PLAIN_SLUG);
  const postId = plainNotificationField(item, "postId");
  const revisionId = plainNotificationField(item, "revisionId");
  const eventId = plainNotificationField(item, "eventId");
  const targetType = plainNotificationField(item, "targetType");
  const targetId = plainNotificationField(item, "targetId");
  const urlParams = new URL(url, "http://haloticket.local").searchParams;

  let checkingBlogPost = false;

  try {
    // 0. Nhắc nhở đủ điều kiện đánh giá sự kiện
    if (type === "REVIEW_ELIGIBLE_REMINDER" && eventId) {
      const eligibility = await interactionApi.getEventReviewEligibility(eventId);
      if (eligibility?.eligible === true) {
        return { status: "ok", url };
      }
      if (
        (eligibility?.reasonCode === "REVIEW_ALREADY_EXISTS" || eligibility?.reasonCode === "REVIEW_HIDDEN")
        && eligibility?.existingReviewId
      ) {
        return {
          status: "ok",
          url: `/account/reviews?tab=reviewed&reviewId=${encodeURIComponent(eligibility.existingReviewId)}`,
        };
      }
      return {
        status: "unavailable",
        reason: label(
          "Bạn hiện không đủ điều kiện đánh giá sự kiện này hoặc sự kiện không còn khả dụng.",
          "You are no longer eligible to review this event or it is unavailable.",
        ),
      };
    }

    // 1. Đích bài viết / bình luận / phản hồi Blog công khai
    if (url.startsWith("/blog/") && postSlug) {
      checkingBlogPost = true;
      const post = await blogApi.getPostBySlug(postSlug);
      checkingBlogPost = false;
      const focusCommentId = urlParams.get("replyId") ?? urlParams.get("commentId");
      if (focusCommentId) {
        await interactionApi.getBlogComments(postSlug, 0, 10, "newest", focusCommentId);
      }
      if (!focusCommentId && post?.author) {
        return { status: "ok", url, detail: {
          actorName: post.author.name,
          categoryName: post.category?.name,
          publishedAt: post.publishedAt,
        } };
      }
      return { status: "ok", url };
    }

    // 2. Đích trình soạn thảo Blog của Ban tổ chức
    if (role === "organizer" && url.startsWith("/organizer/my-posts/") && postId) {
      await blogManagementApi.organizerGetPost(postId);
      return { status: "ok", url };
    }

    // 3. Đích kiểm duyệt / bài viết Blog của Admin
    if (role === "admin" && (type === "BLOG_SUBMITTED" || type === "BLOG_RISK_HIGH") && revisionId) {
      await blogManagementApi.adminModerationDetail(revisionId);
      return { status: "ok", url };
    }
    if (role === "admin" && url.startsWith("/admin/blog/posts/") && postId) {
      await blogManagementApi.adminGetPost(postId);
      return { status: "ok", url };
    }

    // 4. Đích báo cáo / kiểm duyệt tương tác của Admin
    if (role === "admin" && targetType && targetId && url.startsWith("/admin/interactions")) {
      await interactionApi.adminGetInteractionDetail(targetType, targetId);
      return { status: "ok", url };
    }

    // 5. Đích Hỏi đáp / Đánh giá sự kiện của Ban tổ chức
    if (role === "organizer" && eventId && url.includes("/manage/questions")) {
      const focusQuestionId = urlParams.get("questionId") ?? undefined;
      await interactionApi.getOrganizerEventQuestions(eventId, { pageSize: 10, focusId: focusQuestionId });
      return { status: "ok", url };
    }
    if (role === "organizer" && eventId && url.includes("/manage/reviews")) {
      const focusReviewId = urlParams.get("reviewId") ?? undefined;
      const result = await interactionApi.getOrganizerEventReviews(eventId, { pageSize: 10, focusId: focusReviewId });
      const review = result?.items?.find(({ id }) => id === focusReviewId);
      return review ? { status: "ok", url, detail: { actorName: review.reviewerName, eventTitle: review.eventTitle, rating: review.rating, reviewContent: review.content } }
        : { status: "ok", url };
    }
    if (role === "organizer" && url.startsWith("/organizer/reviews")) {
      const focusReviewId = urlParams.get("reviewId") ?? undefined;
      const result = await interactionApi.getOrganizerScopedReviews({ pageSize: 10, focusId: focusReviewId });
      const review = result?.items?.find(({ id }) => id === focusReviewId);
      return review ? { status: "ok", url, detail: { actorName: review.reviewerName, eventTitle: review.eventTitle, rating: review.rating, reviewContent: review.content } }
        : { status: "ok", url };
    }

    // 6. Đích Đánh giá của tôi (khách hàng)
    if (role === "customer" && url.startsWith("/account/reviews") && urlParams.get("tab") === "reviewed") {
      const focusReviewId = urlParams.get("reviewId");
      if (focusReviewId) {
        await interactionApi.getMyReviews(0, 10, focusReviewId);
      }
      return { status: "ok", url };
    }

    // 7. Đích chi tiết sự kiện công khai (đánh giá, hỏi đáp, sắp mở bán)
    if (url.startsWith("/events/") && eventId) {
      const tab = urlParams.get("tab");
      if (tab === "reviews") {
        const focusReviewId = urlParams.get("replyId") ?? urlParams.get("reviewId");
        if (focusReviewId) {
          await interactionApi.getEventReviews(eventId, { page: 0, pageSize: 10, focusId: focusReviewId });
          return { status: "ok", url };
        }
      }
      if (tab === "qa") {
        const focusQaId = urlParams.get("replyId") ?? urlParams.get("questionId");
        if (focusQaId) {
          await interactionApi.getEventQuestions(eventId, { page: 0, pageSize: 10, focusId: focusQaId });
          return { status: "ok", url };
        }
      }
      const event = await eventApi.getEventById(eventId);
      if (!event) {
        return {
          status: "unavailable",
          reason: label(
            "Sự kiện này không còn tồn tại hoặc chưa được công khai.",
            "This event is no longer available.",
          ),
        };
      }
      return { status: "ok", url };
    }

    return { status: "ok", url };
  } catch (err) {
    const status = getHttpStatus(err);
    if (status === 404 && checkingBlogPost) {
      return {
        status: "unavailable",
        reason: label(
          "Bài viết Blog này đã bị gỡ hoặc không còn khả dụng.",
          "This blog post has been removed or is no longer available.",
        ),
      };
    }
    if (isUnavailableHttpError(err)) {
      if (status === 403) {
        return {
          status: "unavailable",
          reason: label(
            "Bạn không còn quyền truy cập nội dung liên quan.",
            "You no longer have permission to access the related item.",
          ),
        };
      }
      return {
        status: "unavailable",
        reason: label(
          "Nội dung liên quan đã bị ẩn, xóa hoặc không còn khả dụng.",
          "The related item has been hidden, deleted, or is no longer available.",
        ),
      };
    }
    // Lỗi mạng tạm thời: vẫn cho phép người dùng mở đường dẫn nội bộ
    return { status: "ok", url };
  }
}
