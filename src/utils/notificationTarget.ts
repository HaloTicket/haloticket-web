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

/**
 * Đọc `variablesJson` của thông báo thành đối tượng.
 *
 * @returns Đối tượng biến, hoặc đối tượng rỗng nếu thiếu hoặc JSON sai định dạng.
 */
function variablesOf(notice: Notice): Record<string, unknown> {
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
function plainField(notice: Notice, key: string, pattern = PLAIN_CODE): string | null {
  const value = variablesOf(notice)[key];
  return typeof value === "string" && pattern.test(value) ? value : null;
}

/** Mã đặt vé trong thông báo, chỉ nhận khi đó là mã thuần túy (không bao giờ là đường dẫn hay địa chỉ). */
function bookingCodeOf(notice: Notice): string | null {
  return plainField(notice, "bookingCode");
}

/**
 * Đích đến của thông báo dành cho quản trị viên theo loại thông báo.
 *
 * @returns Đường dẫn, hoặc `null` nếu loại thông báo không có trang tương ứng.
 */
function adminTarget(notice: Notice): string | null {
  const type = notice.type || "";
  // khoản thanh toán cần người xử lý (thanh toán trễ, vé không phát hành được): trang đối soát liệt kê khoản này
  if (type === "PAYMENT_EXCEPTION") return PATHS.ADMIN_RECONCILIATION;
  if (type === "NEW_EVENT_APPROVAL" || type === "EVENT_UPDATED") return PATHS.ADMIN_EVENTS_APPROVAL;
  if (type === "INTERACTION_REPORT_CREATED") return PATHS.ADMIN_INTERACTIONS_REPORTS;
  if (type === "BLOG_SUBMITTED") {
    const revisionId = plainField(notice, "revisionId");
    return revisionId ? PATHS.ADMIN_BLOG_MODERATION_DETAIL(revisionId) : PATHS.ADMIN_BLOG_MODERATION;
  }
  if (type.includes("PAYOUT")) return PATHS.ADMIN_FINANCE;
  return null;
}

/**
 * Đích đến khi bấm vào một thông báo, dùng chung cho chuông, toast và hộp thư. `null` nghĩa là ở yên tại chỗ: thông báo chỉ được đánh dấu đã đọc.
 * Loại thông báo chưa biết không bao giờ đưa ai về danh sách sự kiện của nhà tổ chức (hành vi dự phòng cũ).
 * Chỉ dùng mã và đường dẫn thuần túy lấy từ dữ liệu thông báo, không bao giờ dùng `link`.
 *
 * @param notice - Thông báo.
 * @param role - Vai trò của người đang xem.
 * @returns Đường dẫn đích, hoặc `null`.
 */
export function notificationTarget(notice: Notice, role: NotificationRole): string | null {
  if (notice.type === "FOLLOWED_POST_PUBLISHED") {
    const slug = plainField(notice, "postSlug", PLAIN_SLUG);
    return slug ? PATHS.BLOG_DETAIL(slug) : null;
  }
  if (notice.type === "FOLLOWED_EVENT_SALE_UPCOMING") {
    const eventId = plainField(notice, "eventId");
    return eventId ? PATHS.EVENT_DETAIL(eventId) : null;
  }
  if (role === "admin") {
    const known = adminTarget(notice);
    if (known) return known;
    // thông báo cũ dành cho quản trị viên có nêu mã sự kiện (EV_...) thì mở trang duyệt của sự kiện đó
    const ref = notice.message?.match(ADMIN_EVENT_REF)?.[0];
    return ref ? `${PATHS.ADMIN_EVENTS_APPROVAL}?eventId=${ref}` : null;
  }
  const type = notice.type || "";
  if (type === "REVIEW_CREATED") {
    const eventId = plainField(notice, "eventId");
    return eventId ? PATHS.EVENT_MANAGE_REVIEWS(eventId) : PATHS.ORGANIZER_REVIEWS;
  }
  if (type === "EVENT_QUESTION_CREATED") {
    const eventId = plainField(notice, "eventId");
    return eventId ? PATHS.EVENT_MANAGE_QUESTIONS(eventId) : PATHS.MY_EVENTS;
  }
  if (type === "EVENT_QUESTION_REPLIED") {
    const eventId = plainField(notice, "eventId");
    return eventId ? `${PATHS.EVENT_DETAIL(eventId)}#event-qa-section` : PATHS.HOME;
  }
  if (type === "REVIEW_REPLIED" || type === "REVIEW_HIDDEN" || type === "REVIEW_ELIGIBLE_REMINDER") {
    return PATHS.MY_REVIEWS;
  }
  if (type === "REPORT_RESOLVED") {
    return role === "organizer" ? PATHS.ORGANIZER_REVIEWS : PATHS.MY_REVIEWS;
  }
  if (type === "GIFT_INVITATION") {
    const sagaId = notice.message?.match(SAGA_ID)?.[1];
    return sagaId ? `${PATHS.GIFT_ACCEPT}?sagaId=${encodeURIComponent(sagaId)}` : null;
  }
  if (type === "PAYOUT_APPROVED" || type === "PAYOUT_REQUESTED") return PATHS.REPORTS;
  if (type === "EVENT_APPROVED" || type === "EVENT_UPDATE_APPROVED" || type === "EVENT_REJECTED") return eventTargetOfNotification(notice);
  if (type === "BLOG_APPROVED") {
    const slug = plainField(notice, "slug", PLAIN_SLUG);
    return slug ? PATHS.BLOG_DETAIL(slug) : PATHS.ORGANIZER_POSTS;
  }
  if (type === "BLOG_REJECTED" || type === "BLOG_UNPUBLISHED") {
    const postId = plainField(notice, "postId");
    return postId ? PATHS.ORGANIZER_POST_EDIT(postId) : PATHS.ORGANIZER_POSTS;
  }
  if (type === "TICKETS_ISSUED" || type === "TICKET_ISSUED") {
    const code = bookingCodeOf(notice);
    return code ? PATHS.ORDER_DETAIL(encodeURIComponent(code)) : PATHS.MY_TICKETS;
  }
  if (type.startsWith("RESALE_") || type.startsWith("GIFT_") || type.startsWith("TICKET_")) return PATHS.MY_TICKETS;
  return null;
}
