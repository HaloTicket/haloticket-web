import type { AdminInteractionSummaryDto } from "@/types/interaction";

export interface AdminInteractionsOutletContext {
  summary: AdminInteractionSummaryDto | null;
  refreshSummary: () => void;
}

export const INTERACTION_STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  PUBLISHED: {
    label: "Công khai",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  },
  HIDDEN: {
    label: "Đã ẩn",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  },
  DELETED: {
    label: "Đã xóa",
    className:
      "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

export const REPORT_STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Chờ xử lý",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
  },
  RESOLVED: {
    label: "Đã xử lý",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  },
  DISMISSED: {
    label: "Đã bác bỏ",
    className:
      "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

export const REPORT_TARGET_LABELS: Record<string, string> = {
  REVIEW: "Đánh giá",
  REVIEW_REPLY: "Phản hồi BTC",
  COMMENT: "Bình luận / Hỏi đáp",
};

export const REPORT_REASON_LABELS: Record<string, string> = {
  SPAM: "Spam / Quảng cáo",
  ABUSIVE_LANGUAGE: "Ngôn từ xúc phạm",
  INAPPROPRIATE_CONTENT: "Nội dung không phù hợp",
  PERSONAL_INFORMATION: "Lộ thông tin cá nhân",
  FAKE_REVIEW: "Đánh giá giả mạo",
  IRRELEVANT: "Không liên quan",
  OTHER: "Lý do khác",
};

export const MODERATION_ACTION_LABELS: Record<string, string> = {
  HIDE: "Ẩn nội dung",
  RESTORE: "Khôi phục nội dung",
  REPORT_RESOLVE: "Xử lý báo cáo",
  REPORT_DISMISS: "Bác bỏ báo cáo",
};
