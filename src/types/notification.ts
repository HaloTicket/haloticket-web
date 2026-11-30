export type NotificationSource = "HALOTICKET" | "ORGANIZER";
export type NotificationVisibility = "PUBLIC" | "STAFF";
export type NotificationChannel = "PUBLIC" | "STAFF" | "ALL";
export type AnnouncementCategory = "EVENT_UPDATE" | "PROMOTION" | "REMINDER" | "INTERNAL";
export type NotificationPriority = "NORMAL" | "IMPORTANT" | "URGENT";
export type NotificationInboxCategory = "SYSTEM" | "EVENT" | "BLOG" | "INTERACTION" | "FINANCE";
export type NotificationStatusFilter = "ALL" | "UNREAD" | "IMPORTANT";

export type AnnouncementTargetGroup = "CUSTOMER" | "STAFF";
export type CustomerAnnouncementScope = "ALL" | "TICKET_TYPE" | "SHOWTIME" | "CHECKED_IN" | "NOT_CHECKED_IN";
export type StaffAnnouncementScope = "ALL" | "CHECKIN_STAFF" | "ROLE" | "MEMBER";
export type AnnouncementTargetScope = CustomerAnnouncementScope | StaffAnnouncementScope;
export type AnnouncementStaffRole = "OWNER" | "ADMIN" | "MANAGER" | "CHECKIN_STAFF";

export interface AnnouncementTarget {
  group: AnnouncementTargetGroup;
  scope: AnnouncementTargetScope;
  ticketTypeId?: string;
  showtimeId?: string;
  role?: AnnouncementStaffRole;
  memberId?: string;
}

/** Một thông báo gửi tới người dùng. */
export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  priority?: NotificationPriority;
  title: string;
  message: string;
  readStatus?: boolean;
  createdAt?: string;
  /** Văn bản JSON; thông báo duyệt sự kiện mang {eventId, link, flaggedFields} (thông báo cũ có thể không có). */
  variablesJson?: string | null;
  /** Nguồn hiển thị; thiếu nghĩa là HaloTicket (gồm thông báo hệ thống như duyệt sự kiện). */
  source?: NotificationSource;
  /** Mã sự kiện gắn sẵn với thông báo của BTC. */
  eventId?: string;
  /** Tên sự kiện do dịch vụ gắn sẵn, chỉ có với thông báo của BTC. */
  eventTitle?: string;
  category?: AnnouncementCategory;
  /** Kênh hiển thị của thông báo BTC: công khai cho khách hoặc nội bộ cho nhân sự. */
  visibility?: NotificationVisibility;
  /** Nhóm danh mục hộp thư do backend phân loại. */
  inboxCategory?: NotificationInboxCategory;
  /** Mã Ban tổ chức liên quan (nếu có). */
  organizerId?: string;
  /** Tên Ban tổ chức liên quan (nếu có). */
  organizerName?: string;
  /** Số sự kiện được gộp chung vào một dòng thông báo. */
  aggregatedCount?: number;
  /** Khóa gộp nhóm từ backend. */
  groupKey?: string;
}

export interface NotificationPageQuery {
  channel?: NotificationChannel;
  status?: NotificationStatusFilter;
  category?: NotificationInboxCategory | "";
  organizerId?: string;
  q?: string;
  page?: number;
  size?: number;
  includeAdmin?: boolean;
}

export interface NotificationPageResponse {
  items: Record<string, unknown>[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
  unreadCount: number;
  countsByCategory: Partial<Record<NotificationInboxCategory, number>>;
}
