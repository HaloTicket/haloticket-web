import React from "react";
import { Archive, CheckCircle2, EyeOff, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { BlogPostStatus, BlogRevisionStatus } from "@/types/blog";

type BadgeStyle = { label: string; className: string; tone: "neutral" | "success" | "warning" | "error" | "info" };

const POST_STATUS_STYLES: Record<BlogPostStatus, BadgeStyle> = {
  DRAFT: {
    label: "Bản nháp",
    tone: "neutral",
    className: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
  PUBLISHED: {
    label: "Đã xuất bản",
    tone: "success",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  },
  UNPUBLISHED: {
    label: "Ngừng công khai",
    tone: "warning",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  },
  ARCHIVED: {
    label: "Đã lưu trữ",
    tone: "neutral",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700",
  },
};

const POST_STATUS_ICONS = { DRAFT: FileText, PUBLISHED: CheckCircle2, UNPUBLISHED: EyeOff, ARCHIVED: Archive };

const REVISION_STATUS_STYLES: Record<BlogRevisionStatus, BadgeStyle> = {
  DRAFT: {
    label: "Nháp chỉnh sửa",
    tone: "neutral",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700",
  },
  PENDING_REVIEW: {
    label: "Chờ duyệt",
    tone: "warning",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60",
  },
  APPROVED: {
    label: "Đã duyệt",
    tone: "success",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  },
  REJECTED: {
    label: "Bị từ chối",
    tone: "error",
    className: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
  },
  WITHDRAWN: {
    label: "Đã rút duyệt",
    tone: "warning",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  },
  SUPERSEDED: {
    label: "Phiên bản cũ",
    tone: "neutral",
    className: "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700",
  },
};

export interface BlogStatusBadgeProps {
  postStatus: BlogPostStatus;
  revisionStatus?: BlogRevisionStatus;
  /** Hiển thị nhãn kết hợp khi bài đã xuất bản có bản chỉnh sửa đang chờ duyệt / bị từ chối / nháp. */
  showRevision?: boolean;
  showIcon?: boolean;
  className?: string;
}

/**
 * Hiển thị đồng thời trạng thái công khai của bài viết và trạng thái phiên bản chỉnh sửa hiện tại
 * (ví dụ: `Đã xuất bản · Có bản chỉnh sửa chờ duyệt`).
 */
export const BlogStatusBadge: React.FC<BlogStatusBadgeProps> = ({
  postStatus,
  revisionStatus,
  showRevision = true,
  showIcon,
  className = "",
}) => {
  const { t } = useTranslation();
  const postMeta = POST_STATUS_STYLES[postStatus] ?? POST_STATUS_STYLES.DRAFT;
  const StatusIcon = POST_STATUS_ICONS[postStatus] ?? FileText;
  const revMeta = revisionStatus ? REVISION_STATUS_STYLES[revisionStatus] : null;

  // Chỉ hiển thị thêm huy hiệu phiên bản khi nó khác trạng thái hiển nhiên của bài viết.
  const shouldShowSecondary =
    showRevision &&
    revMeta !== null &&
    !(postStatus === "DRAFT" && revisionStatus === "DRAFT") &&
    !(postStatus === "PUBLISHED" && revisionStatus === "APPROVED");

  const secondaryLabel =
    postStatus === "PUBLISHED" && revisionStatus === "PENDING_REVIEW"
      ? t("Có bản chỉnh sửa chờ duyệt")
      : postStatus === "PUBLISHED" && revisionStatus === "DRAFT"
        ? t("Có bản nháp chỉnh sửa")
        : postStatus === "PUBLISHED" && revisionStatus === "REJECTED"
          ? t("Bản chỉnh sửa bị từ chối")
          : revMeta
            ? t(revMeta.label)
            : "";

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span
        data-blog-tone={postMeta.tone}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${postMeta.className}`}
      >
        {showIcon && <StatusIcon size={13} aria-hidden="true" />}
        {t(postMeta.label)}
      </span>
      {shouldShowSecondary && revMeta && (
        <span
          data-blog-tone={revMeta.tone}
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${revMeta.className}`}
        >
          {secondaryLabel}
        </span>
      )}
    </span>
  );
};

export const BlogRevisionStatusPill: React.FC<{ status: BlogRevisionStatus }> = ({ status }) => {
  const { t } = useTranslation();
  const meta = REVISION_STATUS_STYLES[status] ?? REVISION_STATUS_STYLES.DRAFT;
  return (
    <span
      data-blog-tone={meta.tone}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {t(meta.label)}
    </span>
  );
};

export default BlogStatusBadge;
