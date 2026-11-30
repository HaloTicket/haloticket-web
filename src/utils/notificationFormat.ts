import type { NotificationInboxCategory, NotificationItem } from "@/types";

/** Thông báo thô do API trả về, có thể dùng tên trường cũ (`subjectTemplate`, `bodyTemplate`) thay cho `title`, `message`. */
export interface RawNotification {
  id?: string;
  userId?: string;
  type?: string;
  title?: string;
  subjectTemplate?: string;
  message?: string;
  bodyTemplate?: string;
  readStatus?: boolean | null;
  priority?: string;
  variablesJson?: string | null;
  createdAt?: string;
  source?: string;
  eventId?: string;
  eventTitle?: string;
  category?: string;
  visibility?: string;
  inboxCategory?: string;
  organizerId?: string;
  organizerName?: string;
  aggregatedCount?: number;
  groupKey?: string;
  [key: string]: unknown;
}

const announcementCategories = new Set(["EVENT_UPDATE", "PROMOTION", "REMINDER", "INTERNAL"]);
const validInboxCategories = new Set<NotificationInboxCategory>(["SYSTEM", "EVENT", "BLOG", "INTERACTION", "FINANCE"]);

/**
 * Chuẩn hóa nguồn cho cả REST lẫn STOMP: thiếu `source` nghĩa là HaloTicket. Tên sự kiện chỉ lấy từ trường cấp cao
 * do dịch vụ gắn, không lấy từ nội dung `variablesJson`.
 */
function organizerMetadata(
  item: RawNotification,
  fromStaffTopic = false,
): Pick<NotificationItem, "source" | "eventId" | "eventTitle" | "category" | "visibility"> {
  const organizer = item.source === "ORGANIZER"
    || item.type === "ORGANIZER_ANNOUNCEMENT"
    || fromStaffTopic
    || item.visibility === "STAFF";
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
  const category = organizer && typeof item.category === "string" && announcementCategories.has(item.category)
    ? (item.category as NotificationItem["category"])
    : undefined;
  const visibility: NotificationItem["visibility"] = !organizer
    ? undefined
    : item.visibility === "STAFF" || fromStaffTopic || category === "INTERNAL"
      ? "STAFF"
      : item.visibility === "PUBLIC"
        ? "PUBLIC"
        : undefined;
  return {
    source: organizer ? "ORGANIZER" : "HALOTICKET",
    eventId: organizer ? text(item.eventId) : undefined,
    eventTitle: organizer ? text(item.eventTitle) : undefined,
    category,
    visibility,
  };
}

/** Chuẩn hóa thông báo thô từ REST hoặc STOMP thành `NotificationItem`. */
export function formatNotification(
  item: RawNotification,
  target: string,
  push = false,
  fromStaffTopic = false,
): NotificationItem {
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
  const inboxCategory = typeof item.inboxCategory === "string" && validInboxCategories.has(item.inboxCategory as NotificationInboxCategory)
    ? (item.inboxCategory as NotificationInboxCategory)
    : undefined;
  const aggregatedCount = typeof item.aggregatedCount === "number" && Number.isFinite(item.aggregatedCount) && item.aggregatedCount >= 1
    ? Math.floor(item.aggregatedCount)
    : undefined;

  return {
    id: item.id || `notif-${Date.now()}-${Math.random()}`,
    userId: item.userId || target,
    type: item.type || "GENERAL",
    priority: item.priority === "IMPORTANT" || item.priority === "URGENT" ? item.priority : "NORMAL",
    title: item.title || item.subjectTemplate || "Thông báo mới",
    message: item.message || item.bodyTemplate || (push ? "Có thông báo mới" : "Có cập nhật mới từ hệ thống."),
    readStatus: Boolean(item.readStatus),
    createdAt: typeof item.createdAt === "string" ? item.createdAt : undefined,
    variablesJson: item.variablesJson,
    inboxCategory,
    organizerId: text(item.organizerId),
    organizerName: text(item.organizerName),
    aggregatedCount,
    groupKey: text(item.groupKey),
    ...organizerMetadata(item, fromStaffTopic),
  };
}
