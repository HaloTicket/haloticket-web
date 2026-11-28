import React from "react";
import { useTranslation } from "react-i18next";
import { Clock, FileClock, ShieldAlert } from "lucide-react";
import type { BlogAuditEntry, BlogRevision } from "@/types/blog";
import { formatBlogDate } from "@/utils/blogRichText";
import { BlogRevisionStatusPill } from "./BlogStatusBadge";

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Tạo bài viết",
  SUBMIT: "Gửi kiểm duyệt",
  WITHDRAW: "Rút yêu cầu duyệt",
  APPROVE: "Phê duyệt & xuất bản",
  REJECT: "Từ chối kiểm duyệt",
  PUBLISH: "Xuất bản trực tiếp",
  UNPUBLISH: "Ngừng công khai",
  ARCHIVE: "Lưu trữ",
  RESTORE: "Khôi phục xuất bản",
  FEATURE: "Đánh dấu nổi bật",
  UNFEATURE: "Bỏ đánh dấu nổi bật",
  DETACH_TERMS: "Gỡ phân loại",
};

export interface BlogRevisionHistoryProps {
  revisions?: BlogRevision[];
  history: BlogAuditEntry[];
  publishedRevisionId?: string | null;
  latestRevisionId?: string | null;
}

/** Hiển thị danh sách phiên bản bài viết và lịch sử kiểm duyệt / thay đổi trạng thái. */
export const BlogRevisionHistory: React.FC<BlogRevisionHistoryProps> = ({
  revisions = [],
  history,
  publishedRevisionId,
  latestRevisionId,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-5">
      {revisions.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider app-text-muted">
            <FileClock className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
            <span>{t("Các phiên bản nội dung")}</span>
          </h4>
          <ul className="space-y-2">
            {revisions.map((rev) => {
              const isPublished = rev.id === publishedRevisionId;
              const isLatest = rev.id === latestRevisionId;
              return (
                <li
                  key={rev.id}
                  className="rounded-xl border app-border app-bg-card p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold app-text-main">
                      <span>v{rev.versionNumber}</span>
                      {isPublished && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {t("Đang công khai")}
                        </span>
                      )}
                      {isLatest && (
                        <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                          {t("Mới nhất")}
                        </span>
                      )}
                    </div>
                    <BlogRevisionStatusPill status={rev.status} />
                  </div>
                  <div className="line-clamp-1 font-medium app-text-main">{rev.title}</div>
                  {rev.updatedAt && (
                    <div className="text-[11px] app-text-muted">
                      {t("Cập nhật: {{date}}", { date: formatBlogDate(rev.updatedAt) })}
                    </div>
                  )}
                  {rev.rejectionReason && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/30 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{rev.rejectionReason}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="space-y-2.5">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider app-text-muted">
          <Clock className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
          <span>{t("Lịch sử kiểm duyệt")}</span>
        </h4>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed app-border p-3 text-xs app-text-muted">
            {t("Chưa có lịch sử kiểm duyệt.")}
          </p>
        ) : (
          <ol className="space-y-2.5 border-l-2 border-slate-200 dark:border-zinc-700 pl-3.5">
            {history.map((entry) => (
              <li key={entry.id} className="relative text-xs space-y-1">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-brand-primary bg-white dark:bg-zinc-900" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold app-text-main">
                    {t(ACTION_LABELS[entry.action] ?? entry.action)}
                  </span>
                  <span className="text-[11px] app-text-muted">
                    {formatBlogDate(entry.createdAt)}
                  </span>
                </div>
                {(entry.previousStatus || entry.newStatus) && (
                  <div className="text-[11px] app-text-muted">
                    {entry.previousStatus ? `${entry.previousStatus} → ` : ""}
                    {entry.newStatus ?? ""}
                  </div>
                )}
                {entry.reason && (
                  <p className="rounded-lg bg-slate-100/80 dark:bg-zinc-800/80 px-2.5 py-1.5 text-[11px] app-text-main">
                    {t("Lý do")}: {entry.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};

export default BlogRevisionHistory;
