import { PATHS } from "@/routes/paths";
import type { NotificationItem } from "@/types/notification";
import { eventTargetOfNotification } from "@/utils/notificationLinks";

/** Vai trò người nhận thông báo, quyết định đích đến khi bấm vào thông báo. */
export type NotificationRole = "customer" | "organizer" | "admin";

/** Phần của thông báo dùng để xác định đích đến: loại, nội dung và biến đi kèm dạng JSON. */
type Notice = Pick<NotificationItem, "type" | "message" | "variablesJson">;

const PLAIN_CODE = /^[A-Za-z0-9_-]{1,100}$/;
const PLAIN_SLUG = /^[A-Za-z0-9_-]{1,160}$/;
const SAGA_ID = /Mã lời mời: ([a-f0-9-]{36})/i;
const ADMIN_EVENT_REF = /EV_[a-zA-Z0-9_-]+/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Kiểm tra đường dẫn nội bộ an toàn (bắt đầu bằng `/`, không `//`, không `://`, không `..`). */
export function isSafeInternalPath(path: string | null | undefined): path is string {
  if (typeof path !== "string" || !path.startsWith("/")) return false;
  if (path.startsWith("//") || path.includes("://") || path.includes("..") || path.includes("\\")) return false;
  if (CONTROL_CHARS.test(path)) return false;
  return true;
}

/** Đọc `variablesJson` của thông báo thành đối tượng. */
export function parseNotificationVariables(notice: Pick<NotificationItem, "variablesJson">): Record<string, unknown> {
  try {
    const raw = notice.variablesJson;
    if (typeof raw === "string" && raw.trim().startsWith("{")) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    }
  } catch {
    // JSON sai định dạng: coi như không có dữ liệu bổ sung
  }
  return {};
}

/** Đọc một mã hoặc slug thuần túy từ `variablesJson`, từ chối mọi giá trị chứa đường dẫn hoặc ký tự lạ. */
export function plainNotificationField(
  notice: Pick<NotificationItem, "variablesJson">,
  key: string,
  pattern = PLAIN_CODE,
): string | null {
  const value = parseNotificationVariables(notice)[key];
  return typeof value === "string" && pattern.test(value) ? value : null;
}

function buildPath(
  base: string,
  query: Record<string, string | null | undefined> = {},
  hash?: string,
): string | null {
  if (!isSafeInternalPath(base)) return null;
  const [pathname, existingQuery = ""] = base.split("?");
  const params = new URLSearchParams(existingQuery);
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  const full = `${pathname}${qs ? `?${qs}` : ""}${hash ? `#${hash}` : ""}`;
  return isSafeInternalPath(full) ? full : null;
}

function applyRoleGuard(path: string | null, role: NotificationRole): string | null {
  if (!path || !isSafeInternalPath(path)) return null;
  if (role === "customer" && (path.startsWith("/admin") || path.startsWith("/organizer"))) return null;
  if (role === "organizer" && path.startsWith("/admin")) return null;
  return path;
}

/** Mã đặt vé trong thông báo, chỉ nhận khi đó là mã thuần túy (không bao giờ là đường dẫn hay địa chỉ). */
function bookingCodeOf(notice: Notice): string | null {
  return plainNotificationField(notice, "bookingCode");
}

/** Đích đến của thông báo dành cho quản trị viên theo loại thông báo. */
function adminTarget(notice: Notice): string | null {
  const type = notice.type || "";
  if (type === "PAYMENT_EXCEPTION") return PATHS.ADMIN_RECONCILIATION;
  if (type === "NEW_EVENT_APPROVAL" || type === "EVENT_UPDATED") return PATHS.ADMIN_EVENTS_APPROVAL;
  if (type === "INTERACTION_REPORT_CREATED" || type === "REPORT_RESOLVED") {
    return buildPath(PATHS.ADMIN_INTERACTIONS_REPORTS, {
      reportId: plainNotificationField(notice, "reportId"),
      targetType: plainNotificationField(notice, "targetType"),
      targetId: plainNotificationField(notice, "targetId"),
    });
  }
  if (type === "BLOG_SUBMITTED" || type === "BLOG_RISK_HIGH") {
    const revisionId = plainNotificationField(notice, "revisionId");
    return revisionId ? PATHS.ADMIN_BLOG_MODERATION_DETAIL(revisionId) : PATHS.ADMIN_BLOG_MODERATION;
  }
  if (type === "BLOG_APPROVED" || type === "BLOG_PUBLISHED") {
    const slug = plainNotificationField(notice, "slug", PLAIN_SLUG);
    return slug ? PATHS.BLOG_DETAIL(slug) : PATHS.ADMIN_BLOG_POSTS;
  }
  if (type === "BLOG_REJECTED" || type === "BLOG_CHANGES_REQUESTED" || type === "BLOG_UNPUBLISHED" || type === "BLOG_RESTORED") {
    const slug = plainNotificationField(notice, "slug", PLAIN_SLUG);
    if (type === "BLOG_RESTORED" && slug) return PATHS.BLOG_DETAIL(slug);
    const postId = plainNotificationField(notice, "postId");
    const revisionId = plainNotificationField(notice, "revisionId");
    return postId ? buildPath(PATHS.ADMIN_BLOG_POST_EDIT(postId), { revisionId }) : PATHS.ADMIN_BLOG_POSTS;
  }
  if (type === "REVIEW_CREATED" || type === "REVIEW_HIDDEN" || type === "REVIEW_RESTORED" || type === "REVIEW_REPLY_HIDDEN" || type === "REVIEW_REPLY_RESTORED") {
    return buildPath(PATHS.ADMIN_INTERACTIONS_REVIEWS, {
      reviewId: plainNotificationField(notice, "reviewId"),
      eventId: plainNotificationField(notice, "eventId"),
    });
  }
  if (type === "EVENT_QUESTION_CREATED" || type === "EVENT_QUESTION_REPLIED" || type === "COMMENT_HIDDEN" || type === "COMMENT_RESTORED") {
    return buildPath(PATHS.ADMIN_INTERACTIONS_COMMENTS, {
      commentId: plainNotificationField(notice, "commentId"),
      eventId: plainNotificationField(notice, "eventId"),
    });
  }
  if (type.includes("PAYOUT")) return buildPath(PATHS.ADMIN_FINANCE, { payoutId: plainNotificationField(notice, "payoutId") });
  return null;
}

/**
 * Đích đến khi bấm vào một thông báo, dùng chung cho chuông, toast và hộp thư.
 * Chỉ dùng mã và đường dẫn thuần túy lấy từ dữ liệu thông báo, không bao giờ dùng `link`.
 */
export function notificationTarget(notice: Notice, role: NotificationRole): string | null {
  const type = notice.type || "";
  if (type.startsWith("ORGANIZER_INVITATION_") || type.startsWith("ORGANIZER_MEMBER_") || type.startsWith("ORGANIZER_EVENT_ASSIGN") || type === "ORGANIZER_APPLICATION_SUBMITTED") {
    const path = parseNotificationVariables(notice).deepLink;
    return typeof path === "string" && isSafeInternalPath(path)
      && (/^\/organizer\/organizations\/[a-zA-Z0-9_-]+\/(members|invitations\/[a-zA-Z0-9_-]+)$/.test(path)
        || /^\/organizer\/events\/[a-zA-Z0-9_-]+\/manage$/.test(path) || path === PATHS.MY_EVENTS)
      ? path : null;
  }
  const eventId = plainNotificationField(notice, "eventId");
  if (eventId && type === "EVENT_CHANGES_REQUESTED" && parseNotificationVariables(notice).eventUpdate === true) {
    return buildPath(PATHS.EVENT_MANAGE_EDIT(eventId), { review: "1" });
  }
  if (eventId && (type === "EVENT_CHANGES_REQUESTED"
      || (type === "EVENT_REJECTED" && parseNotificationVariables(notice).organizerRegistration === true))) {
    return buildPath(PATHS.CREATE_EVENT, { id: eventId, review: type === "EVENT_CHANGES_REQUESTED" ? "1" : null });
  }
  if (type === "EVENT_APPROVED" && role === "customer" && eventId
      && parseNotificationVariables(notice).organizerRegistration === true) return PATHS.MY_EVENTS;
  const postId = plainNotificationField(notice, "postId");
  const slug = plainNotificationField(notice, "slug", PLAIN_SLUG);
  const postSlug = plainNotificationField(notice, "postSlug", PLAIN_SLUG) ?? slug;
  const revisionId = plainNotificationField(notice, "revisionId");
  const commentId = plainNotificationField(notice, "commentId");
  const parentCommentId = plainNotificationField(notice, "parentCommentId");
  const replyId = plainNotificationField(notice, "replyId");
  const reviewId = plainNotificationField(notice, "reviewId");
  const reportId = plainNotificationField(notice, "reportId");
  const targetType = plainNotificationField(notice, "targetType");
  const targetId = plainNotificationField(notice, "targetId");

  let resolved: string | null = null;

  if (type === "FOLLOWED_POST_PUBLISHED") {
    resolved = postSlug ? PATHS.BLOG_DETAIL(postSlug) : null;
  } else if (["FOLLOWED_EVENT_SALE_UPCOMING", "EVENT_SALE_SOON", "EVENT_SALE_OPENED"].includes(type)) {
    resolved = eventId ? PATHS.EVENT_DETAIL(eventId) : null;
  } else if (type === "BLOG_COMMENT_CREATED") {
    resolved = postSlug ? buildPath(PATHS.BLOG_DETAIL(postSlug), { commentId }, "blog-comments") : null;
  } else if (type === "BLOG_COMMENT_REPLIED") {
    resolved = postSlug ? buildPath(PATHS.BLOG_DETAIL(postSlug), { commentId, replyId }, "blog-comments") : null;
  } else if (type === "BLOG_COMMENT_LIKED") {
    const query = parentCommentId
      ? { commentId: parentCommentId, replyId: commentId }
      : { commentId };
    resolved = postSlug ? buildPath(PATHS.BLOG_DETAIL(postSlug), query, "blog-comments") : null;
  } else if (role === "admin") {
    const known = adminTarget(notice);
    if (known) {
      resolved = known;
    } else {
      const ref = notice.message?.match(ADMIN_EVENT_REF)?.[0];
      resolved = ref ? `${PATHS.ADMIN_EVENTS_APPROVAL}?eventId=${ref}` : null;
    }
  } else if (type === "BLOG_SUBMITTED") {
    resolved = role === "organizer"
      ? (postId ? buildPath(PATHS.ORGANIZER_POST_EDIT(postId), { revisionId }) : PATHS.ORGANIZER_POSTS)
      : null;
  } else if (type === "BLOG_APPROVED" && role === "organizer" && postId && revisionId) {
    resolved = buildPath(PATHS.ORGANIZER_POST_EDIT(postId), { revisionId });
  } else if (type === "BLOG_APPROVED" || type === "BLOG_PUBLISHED") {
    resolved = postSlug
      ? PATHS.BLOG_DETAIL(postSlug)
      : (role === "organizer" ? PATHS.ORGANIZER_POSTS : null);
  } else if (type === "BLOG_REJECTED" || type === "BLOG_CHANGES_REQUESTED" || type === "BLOG_UNPUBLISHED") {
    resolved = role === "organizer"
      ? (postId ? buildPath(PATHS.ORGANIZER_POST_EDIT(postId), { revisionId }) : PATHS.ORGANIZER_POSTS)
      : null;
  } else if (type === "BLOG_RESTORED") {
    if (postSlug) resolved = PATHS.BLOG_DETAIL(postSlug);
    else if (role === "organizer") resolved = postId ? buildPath(PATHS.ORGANIZER_POST_EDIT(postId), { revisionId }) : PATHS.ORGANIZER_POSTS;
  } else if (type === "REVIEW_CREATED") {
    resolved = role === "organizer"
      ? (eventId ? buildPath(PATHS.EVENT_MANAGE_REVIEWS(eventId), { reviewId }) : buildPath(PATHS.ORGANIZER_REVIEWS, { reviewId }))
      : (eventId ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "reviews", reviewId }) : null);
  } else if (type === "REVIEW_HELPFUL") {
    resolved = eventId
      ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "reviews", reviewId })
      : buildPath(PATHS.MY_REVIEWS, { tab: "reviewed", reviewId });
  } else if (type === "REVIEW_REPLIED") {
    resolved = eventId
      ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "reviews", reviewId, replyId })
      : buildPath(PATHS.MY_REVIEWS, { tab: "reviewed", reviewId });
  } else if (type === "REVIEW_HIDDEN" || type === "REVIEW_RESTORED") {
    resolved = role === "organizer"
      ? (eventId ? buildPath(PATHS.EVENT_MANAGE_REVIEWS(eventId), { reviewId }) : buildPath(PATHS.ORGANIZER_REVIEWS, { reviewId }))
      : buildPath(PATHS.MY_REVIEWS, { tab: "reviewed", reviewId, eventId });
  } else if (type === "REVIEW_REPLY_HIDDEN" || type === "REVIEW_REPLY_RESTORED") {
    resolved = role === "organizer"
      ? (eventId ? buildPath(PATHS.EVENT_MANAGE_REVIEWS(eventId), { reviewId }) : buildPath(PATHS.ORGANIZER_REVIEWS, { reviewId }))
      : (eventId
          ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "reviews", reviewId, replyId })
          : buildPath(PATHS.MY_REVIEWS, { tab: "reviewed", reviewId }));
  } else if (type === "REVIEW_ELIGIBLE_REMINDER") {
    resolved = buildPath(PATHS.MY_REVIEWS, { tab: "pending", eventId });
  } else if (type === "EVENT_QUESTION_CREATED") {
    resolved = role === "organizer"
      ? (eventId ? buildPath(PATHS.EVENT_MANAGE_QUESTIONS(eventId), { questionId: commentId }) : PATHS.MY_EVENTS)
      : (eventId ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "qa", questionId: commentId }) : null);
  } else if (type === "EVENT_QUESTION_REPLIED") {
    resolved = role === "organizer"
      ? (eventId ? buildPath(PATHS.EVENT_MANAGE_QUESTIONS(eventId), { questionId: commentId }) : PATHS.MY_EVENTS)
      : (eventId ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "qa", questionId: commentId, replyId }, "event-qa-section") : PATHS.HOME);
  } else if (type === "COMMENT_HIDDEN" || type === "COMMENT_RESTORED") {
    if (targetType === "BLOG_POST" || postSlug) {
      if (postSlug) {
        const query = parentCommentId ? { commentId: parentCommentId, replyId: commentId } : { commentId };
        resolved = buildPath(PATHS.BLOG_DETAIL(postSlug), query, "blog-comments");
      } else if (role === "organizer" && postId) {
        resolved = buildPath(PATHS.ORGANIZER_POST_EDIT(postId));
      }
    } else if (targetType === "EVENT" || eventId) {
      const qId = parentCommentId ?? commentId;
      resolved = role === "organizer"
        ? (eventId ? buildPath(PATHS.EVENT_MANAGE_QUESTIONS(eventId), { questionId: qId }) : PATHS.MY_EVENTS)
        : (eventId
            ? buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "qa", questionId: qId, ...(parentCommentId && commentId ? { replyId: commentId } : {}) })
            : null);
    }
  } else if (type === "REPORT_RESOLVED") {
    if (role === "organizer") {
      if (reviewId || targetType === "REVIEW" || targetType === "REVIEW_REPLY") {
        resolved = eventId
          ? buildPath(PATHS.EVENT_MANAGE_REVIEWS(eventId), { reviewId: reviewId ?? targetId })
          : buildPath(PATHS.ORGANIZER_REVIEWS, { reviewId: reviewId ?? targetId });
      } else if (eventId && commentId) {
        resolved = buildPath(PATHS.EVENT_MANAGE_QUESTIONS(eventId), { questionId: commentId });
      } else if (postSlug) {
        resolved = buildPath(PATHS.BLOG_DETAIL(postSlug), { commentId }, "blog-comments");
      } else {
        resolved = PATHS.ORGANIZER_REVIEWS;
      }
    } else {
      if (postSlug) {
        resolved = buildPath(PATHS.BLOG_DETAIL(postSlug), { commentId }, "blog-comments");
      } else if (eventId && commentId) {
        resolved = buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "qa", questionId: commentId });
      } else if (eventId && reviewId) {
        resolved = buildPath(PATHS.EVENT_DETAIL(eventId), { tab: "reviews", reviewId });
      } else {
        resolved = buildPath(PATHS.MY_REVIEWS, { tab: "reviewed", reviewId, eventId, reportId });
      }
    }
  } else if (type === "GIFT_INVITATION") {
    const sagaId = notice.message?.match(SAGA_ID)?.[1];
    resolved = sagaId ? `${PATHS.GIFT_ACCEPT}?sagaId=${encodeURIComponent(sagaId)}` : null;
  } else if (type.startsWith("PAYOUT_") && role === "organizer") {
    const payoutId = plainNotificationField(notice, "payoutId");
    resolved = payoutId ? PATHS.FINANCE_WITHDRAWAL(payoutId) : PATHS.REPORTS;
  } else if (type === "EVENT_APPROVED" || type === "EVENT_UPDATE_APPROVED" || type === "EVENT_REJECTED") {
    resolved = role === "organizer" ? eventTargetOfNotification(notice) : null;
  } else if (type === "TICKETS_ISSUED" || type === "TICKET_ISSUED") {
    const code = bookingCodeOf(notice);
    resolved = code ? PATHS.ORDER_DETAIL(encodeURIComponent(code)) : PATHS.MY_TICKETS;
  } else if (type.startsWith("RESALE_") || type.startsWith("GIFT_") || type.startsWith("TICKET_")) {
    resolved = PATHS.MY_TICKETS;
  }

  return applyRoleGuard(resolved, role);
}
