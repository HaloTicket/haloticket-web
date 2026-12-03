import type { IconType } from "react-icons";
import { FiAlertCircle, FiAlertTriangle, FiBell, FiCalendar, FiCheckCircle, FiClock, FiCornerUpLeft, FiCreditCard, FiEdit3, FiEyeOff, FiFileText, FiHelpCircle, FiInfo, FiMessageSquare, FiShield, FiStar, FiTag, FiThumbsUp, FiXCircle } from "react-icons/fi";
import { LuMegaphone, LuTicket } from "react-icons/lu";
import type { NotificationInboxCategory, NotificationItem } from "@/types";
import type { Label } from "./useLabel";

export const isOrganizer = (item: NotificationItem) => item.source === "ORGANIZER" || item.type === "ORGANIZER_ANNOUNCEMENT";
export const isInternalNotification = (item: NotificationItem) => item.visibility === "STAFF" || item.category === "INTERNAL";
export const isImportant = (item: NotificationItem) => item.priority === "IMPORTANT" || item.priority === "URGENT";
export const isUnread = (item: NotificationItem) => !item.readStatus;

const hasAny = (value: string, words: string[]) => words.some((word) => value.includes(word));
const validInboxCategories = new Set<NotificationInboxCategory>(["SYSTEM", "EVENT", "BLOG", "INTERACTION", "FINANCE"]);

/** Phân loại thông báo vào 5 nhóm hộp thư (ưu tiên trường `inboxCategory` do backend gắn). */
export function resolveInboxCategory(item: NotificationItem): NotificationInboxCategory {
  if (item.inboxCategory && validInboxCategories.has(item.inboxCategory)) {
    return item.inboxCategory;
  }
  const type = (item.type || "").toUpperCase();
  if (type.startsWith("BLOG_") || type === "FOLLOWED_POST_PUBLISHED") return "BLOG";
  if (
    type.startsWith("REVIEW_")
    || type.startsWith("EVENT_QUESTION_")
    || type.startsWith("COMMENT_")
    || type === "INTERACTION_REPORT_CREATED"
    || type === "REPORT_RESOLVED"
  ) {
    return "INTERACTION";
  }
  if (
    type.includes("PAYOUT")
    || type.includes("PAYMENT")
    || type.includes("REFUND")
    || type.includes("WITHDRAW")
    || type.includes("SETTLEMENT")
    || type.includes("RECONCIL")
    || type.startsWith("RESALE_")
  ) {
    return "FINANCE";
  }
  if (
    isOrganizer(item)
    || type.includes("EVENT")
    || type.startsWith("TICKET")
    || type.startsWith("GIFT_")
    || type === "FOLLOWED_EVENT_SALE_UPCOMING"
  ) {
    return "EVENT";
  }
  return "SYSTEM";
}

export const inboxCategoryMeta: Record<NotificationInboxCategory, {
  label: readonly [string, string];
  tone: string;
  Icon: IconType;
}> = {
  SYSTEM: {
    label: ["Hệ thống", "System"],
    tone: "bg-slate-100 text-slate-700 dark:bg-zinc-700/60 dark:text-zinc-200",
    Icon: FiBell,
  },
  EVENT: {
    label: ["Sự kiện", "Event"],
    tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
    Icon: FiCalendar,
  },
  BLOG: {
    label: ["Blog", "Blog"],
    tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
    Icon: FiFileText,
  },
  INTERACTION: {
    label: ["Tương tác", "Interaction"],
    tone: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300",
    Icon: FiMessageSquare,
  },
  FINANCE: {
    label: ["Tài chính", "Finance"],
    tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    Icon: FiCreditCard,
  },
};

/** Nhóm loại của thông báo HaloTicket, dùng cho nhãn và biểu tượng. */
export function systemKind(type: string): "transaction" | "event" | "blog" | "interaction" | "alert" | "system" {
  const upper = type.toUpperCase();
  if (upper.startsWith("BLOG_") || upper === "FOLLOWED_POST_PUBLISHED") return "blog";
  if (
    upper.startsWith("REVIEW_")
    || upper.startsWith("EVENT_QUESTION_")
    || upper.startsWith("COMMENT_")
    || upper === "INTERACTION_REPORT_CREATED"
    || upper === "REPORT_RESOLVED"
  ) {
    return "interaction";
  }
  const value = type.toLowerCase();
  if (hasAny(value, ["ticket", "order", "payment", "refund", "transfer", "payout"])) return "transaction";
  if (hasAny(value, ["alert", "warning", "error", "exception"])) return "alert";
  if (hasAny(value, ["event", "calendar"])) return "event";
  return "system";
}

/** Biểu tượng và màu nền theo nguồn, danh mục và loại. */
export function itemVisual(item: NotificationItem): { Icon: IconType; tone: string } {
  const kind = systemKind(item.type);
  const blueTone = inboxCategoryMeta.BLOG.tone;
  switch (item.type.toUpperCase()) {
    case "REVIEW_CREATED":
    case "REVIEW_REPLIED": return { Icon: FiStar, tone: blueTone };
    case "EVENT_QUESTION_CREATED":
    case "EVENT_QUESTION_REPLIED": return { Icon: FiHelpCircle, tone: blueTone };
    case "REVIEW_ELIGIBLE_REMINDER": return { Icon: FiInfo, tone: blueTone };
    case "INTERACTION_REPORT_CREATED":
      return { Icon: FiAlertTriangle, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" };
  }
  if (kind === "blog") {
    const tone = blueTone;
    switch (item.type.toUpperCase()) {
      case "BLOG_COMMENT_CREATED": return { Icon: FiMessageSquare, tone };
      case "BLOG_COMMENT_REPLIED": return { Icon: FiCornerUpLeft, tone };
      case "BLOG_COMMENT_LIKED": return { Icon: FiThumbsUp, tone };
      case "BLOG_SUBMITTED":
        return { Icon: FiClock, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" };
      case "BLOG_RISK_HIGH":
        return { Icon: FiAlertTriangle, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" };
      case "BLOG_APPROVED":
      case "BLOG_RESTORED":
        return { Icon: FiCheckCircle, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" };
      case "BLOG_CHANGES_REQUESTED":
        return { Icon: FiEdit3, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" };
      case "BLOG_REJECTED":
      case "BLOG_UNPUBLISHED":
        return {
          Icon: item.type.toUpperCase() === "BLOG_REJECTED" ? FiXCircle : FiEyeOff,
          tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
        };
      default: return { Icon: FiFileText, tone };
    }
  }
  if (isOrganizer(item)) {
    if (item.category === "INTERNAL") return { Icon: FiShield, tone: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300" };
    if (item.category === "PROMOTION") return { Icon: FiTag, tone: "bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300" };
    if (item.category === "REMINDER") return { Icon: FiBell, tone: "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300" };
    return { Icon: LuMegaphone, tone: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300" };
  }
  switch (kind) {
    case "transaction": return { Icon: LuTicket, tone: "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300" };
    case "event": return { Icon: FiCalendar, tone: "bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300" };
    case "interaction": return { Icon: FiMessageSquare, tone: "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300" };
    case "alert": return { Icon: FiAlertCircle, tone: "bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300" };
    default: return { Icon: FiBell, tone: "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300" };
  }
}

export const categoryLabels = {
  EVENT_UPDATE: ["Cập nhật sự kiện", "Event update"],
  PROMOTION: ["Quảng bá & ưu đãi", "Promotion & offers"],
  REMINDER: ["Nhắc nhở", "Reminder"],
  INTERNAL: ["Nội bộ", "Internal"],
} as const;

/** Đọc tên Ban tổ chức hiển thị từ trường cấp cao hoặc `variablesJson`. */
export function organizerDisplayName(item: NotificationItem): string | undefined {
  if (typeof item.organizerName === "string" && item.organizerName.trim()) {
    return item.organizerName.trim();
  }
  if (typeof item.variablesJson === "string" && item.variablesJson.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(item.variablesJson) as { organizerName?: unknown };
      if (typeof parsed.organizerName === "string" && parsed.organizerName.trim()) {
        return parsed.organizerName.trim();
      }
    } catch {
      // bỏ qua chuỗi JSON không hợp lệ
    }
  }
  return undefined;
}

/** Trích xuất lý do kiểm duyệt hoặc ghi chú xử lý từ `variablesJson`. */
export function moderationReasonOf(item: NotificationItem): { text: string; kind: "reason" | "note" } | null {
  if (typeof item.variablesJson !== "string" || !item.variablesJson.trim().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(item.variablesJson) as { reason?: unknown; note?: unknown };
    if (typeof parsed.reason === "string" && parsed.reason.trim()) {
      return { text: parsed.reason.trim(), kind: "reason" };
    }
    if (typeof parsed.note === "string" && parsed.note.trim()) {
      return { text: parsed.note.trim(), kind: "note" };
    }
  } catch {
    // bỏ qua chuỗi JSON không hợp lệ
  }
  return null;
}

/** Nhãn nguồn: "Từ HaloTicket · Hệ thống" hoặc "Từ BTC · Tên sự kiện". */
export function sourceText(item: NotificationItem, label: Label) {
  if (isOrganizer(item)) return `${label("Từ BTC", "From organizer")} · ${item.eventTitle ?? organizerDisplayName(item) ?? label("Ban tổ chức", "Organizer")}`;
  const kind = {
    transaction: label("Giao dịch", "Transactions"),
    event: label("Sự kiện", "Event"),
    blog: label("Blog", "Blog"),
    interaction: label("Tương tác", "Interaction"),
    alert: label("Cảnh báo", "Alert"),
    system: label("Hệ thống", "System"),
  }[systemKind(item.type)];
  return `${label("Từ HaloTicket", "From HaloTicket")} · ${kind}`;
}
