import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  GitCompare,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type {
  BlogCategoryAdmin,
  BlogLinkedEvent,
  BlogModerationDetail,
  BlogRevision,
  BlogTerm,
} from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { formatBlogDate } from "@/utils/blogRichText";
import { extractMediaIds, mapBlogErrorMessage } from "@/utils/blogManagement";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { BlogFeaturedApproval } from "./AdminBlogModerationDecision";
import { BlogStatusBadge } from "@/components/blog/management/BlogStatusBadge";
import { BlogPreviewArticle } from "@/components/blog/management/BlogPreviewModal";
import { BlogRevisionHistory } from "@/components/blog/management/BlogRevisionHistory";
import { BlogRejectionDialog } from "@/components/blog/management/BlogRejectionDialog";

const MODERATION_CHECKLIST = [
  "Tiêu đề và nội dung phù hợp với nền tảng HaloTicket",
  "Hình ảnh rõ ràng, phù hợp và không vi phạm bản quyền",
  "Không chứa nội dung lừa đảo, spam hoặc thông tin sai lệch",
  "Không chứa liên kết nguy hiểm hoặc điều hướng bất thường",
  "Thông tin sự kiện phù hợp và chính xác",
  "Danh sách sự kiện liên kết hợp lệ",
  "Không vi phạm chính sách cộng đồng HaloTicket",
];

type PreviewTab = "pending" | "published" | "diff";

/**
 * Trang chi tiết kiểm duyệt bài viết Blog phía Admin (`/admin/blog/moderation/:revisionId`).
 * Bố cục 2 cột (70% preview nội dung / 30% thông tin BTC, checklist, lịch sử kiểm duyệt & thao tác).
 * Hỗ trợ chuyển đổi & so sánh giữa phiên bản đang công khai (`publishedRevision`) và phiên bản chờ duyệt (`revision`).
 */
export const AdminBlogModerationDetailPage: React.FC = () => {
  const { revisionId = "" } = useParams<{ revisionId: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<BlogModerationDetail | null>(null);
  const [categories, setCategories] = useState<BlogCategoryAdmin[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [eventsById, setEventsById] = useState<Map<string, BlogLinkedEvent>>(new Map());
  const [resolvedMedia, setResolvedMedia] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  const [previewTab, setPreviewTab] = useState<PreviewTab>("pending");
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [approveNote, setApproveNote] = useState("");
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [approveFeatured, setApproveFeatured] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [actionPending, setActionPending] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!revisionId) return;
    setLoading(true);
    setError(null);
    setConflictMsg(null);
    try {
      const [modDetail, cats, tagList] = await Promise.all([
        blogManagementApi.adminModerationDetail(revisionId),
        blogManagementApi.adminListCategories().catch(() => []),
        blogManagementApi.adminListTags().catch(() => []),
      ]);
      setDetail(modDetail);
      setCategories(cats);
      setTags(tagList);

      const existingMedia = modDetail.media ?? modDetail.post.media ?? {};
      const mediaIds = Array.from(
        new Set([
          ...extractMediaIds(modDetail.revision.content, modDetail.revision.coverMediaId),
          ...(modDetail.publishedRevision
            ? extractMediaIds(
                modDetail.publishedRevision.content,
                modDetail.publishedRevision.coverMediaId,
              )
            : []),
        ]),
      ).filter((mid) => !existingMedia[mid]);
      if (mediaIds.length > 0) {
        const freshUrls = await blogManagementApi.resolveMediaUrls("admin", mediaIds);
        setResolvedMedia({ ...existingMedia, ...freshUrls });
      } else {
        setResolvedMedia(existingMedia);
      }

      const allEventIds = Array.from(
        new Set([
          ...(modDetail.revision.relatedEventIds ?? []),
          ...(modDetail.publishedRevision?.relatedEventIds ?? []),
        ]),
      );
      if (allEventIds.length > 0) {
        const resolved = await blogApi.resolveLinkedEvents(allEventIds);
        const map = new Map<string, BlogLinkedEvent>();
        for (const ev of resolved) map.set(ev.id, ev);
        setEventsById(map);
      } else {
        setEventsById(new Map());
      }
    } catch (err) {
      const info = extractBlogApiError(err);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setLoading(false);
    }
  }, [revisionId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDetail]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, BlogCategoryAdmin>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const handleApprove = async () => {
    if (!detail) return;
    setActionPending(true);
    setConflictMsg(null);
    try {
      await blogManagementApi.adminApproveRevision(detail.revision.id, {
        expectedVersion: detail.revision.version,
        reason: approveNote.trim() || undefined,
        ...(detail.revision.featuredRequested && approveFeatured ? { featured: true } : {}),
      });
      toast.success(t("Đã phê duyệt và xuất bản phiên bản bài viết."));
      setApproveConfirmOpen(false);
      navigate(PATHS.ADMIN_BLOG_MODERATION);
    } catch (err) {
      const info = extractBlogApiError(err);
      const msg = mapBlogErrorMessage(info.code, info.message);
      if (info.isConflict) {
        setConflictMsg(msg);
        setApproveConfirmOpen(false);
      } else {
        toast.error(msg);
      }
    } finally {
      setActionPending(false);
    }
  };

  const handleReject = async (reason: string) => {
    if (!detail) return;
    setActionPending(true);
    setConflictMsg(null);
    try {
      await blogManagementApi.adminRejectRevision(detail.revision.id, {
        expectedVersion: detail.revision.version,
        reason,
      });
      toast.success(t("Đã từ chối phiên bản bài viết và gửi thông báo cho Ban tổ chức."));
      setRejectDialogOpen(false);
      navigate(PATHS.ADMIN_BLOG_MODERATION);
    } catch (err) {
      const info = extractBlogApiError(err);
      const msg = mapBlogErrorMessage(info.code, info.message);
      if (info.isConflict) {
        setConflictMsg(msg);
        setRejectDialogOpen(false);
      } else {
        toast.error(msg);
      }
    } finally {
      setActionPending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-brand-primary" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card p-6 text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <p className="text-sm app-text-main">{error ?? t("Không tìm thấy yêu cầu kiểm duyệt.")}</p>
        <button
          type="button"
          onClick={() => navigate(PATHS.ADMIN_BLOG_MODERATION)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t("Quay lại hàng đợi kiểm duyệt")}</span>
        </button>
      </div>
    );
  }

  const { post, revision, publishedRevision, history } = detail;
  const media = resolvedMedia;
  const canDecide = revision.status === "PENDING_REVIEW" && post.authorType === "ORGANIZER";
  const hasPublishedComparison = Boolean(publishedRevision && publishedRevision.id !== revision.id);

  const renderRevisionPreview = (rev: BlogRevision) => (
    <BlogPreviewArticle
      title={rev.title}
      excerpt={rev.excerpt}
      content={rev.content}
      authorType={post.authorType}
      authorName={post.author?.name}
      category={rev.categoryId ? (categoryMap.get(rev.categoryId) ?? null) : null}
      tags={tags.filter((tag) => rev.tagIds.includes(tag.id))}
      coverUrl={rev.coverMediaId ? media?.[rev.coverMediaId] : null}
      coverAlt={rev.coverAlt}
      coverCaption={rev.coverCaption}
      readingTime={rev.readingTime}
      updatedAt={rev.updatedAt}
      media={media}
      relatedEventIds={rev.relatedEventIds}
      eventsById={eventsById}
    />
  );

  const diffRows = hasPublishedComparison && publishedRevision
    ? [
        {
          label: t("Tiêu đề"),
          before: publishedRevision.title,
          after: revision.title,
          changed: publishedRevision.title !== revision.title,
        },
        {
          label: t("Mô tả ngắn"),
          before: publishedRevision.excerpt || "—",
          after: revision.excerpt || "—",
          changed: (publishedRevision.excerpt || "") !== (revision.excerpt || ""),
        },
        {
          label: t("Danh mục"),
          before:
            (publishedRevision.categoryId && categoryMap.get(publishedRevision.categoryId)?.name) ||
            "—",
          after: (revision.categoryId && categoryMap.get(revision.categoryId)?.name) || "—",
          changed: (publishedRevision.categoryId || "") !== (revision.categoryId || ""),
        },
        {
          label: t("Sự kiện liên kết"),
          before: `${publishedRevision.relatedEventIds.length} ${t("sự kiện")}`,
          after: `${revision.relatedEventIds.length} ${t("sự kiện")}`,
          changed:
            JSON.stringify(publishedRevision.relatedEventIds) !==
            JSON.stringify(revision.relatedEventIds),
        },
        {
          label: t("Nội dung"),
          before: `${publishedRevision.readingTime} ${t("phút đọc")}`,
          after: `${revision.readingTime} ${t("phút đọc")}`,
          changed:
            JSON.stringify(publishedRevision.content) !== JSON.stringify(revision.content),
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border app-border app-bg-card px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(PATHS.ADMIN_BLOG_MODERATION)}
            className="inline-flex items-center gap-1.5 rounded-xl border app-border app-bg-page px-3 py-1.5 text-xs font-semibold app-text-main hover:border-brand-primary cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("Hàng đợi kiểm duyệt")}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold app-text-main truncate">
              {t("Kiểm duyệt phiên bản")} v{revision.versionNumber}
            </h1>
            <div className="mt-0.5">
              <BlogStatusBadge postStatus={post.status} revisionStatus={revision.status} />
            </div>
          </div>
        </div>

        {hasPublishedComparison && (
          <div className="inline-flex rounded-xl border app-border p-1 app-bg-page text-xs">
            <button
              type="button"
              onClick={() => setPreviewTab("pending")}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                previewTab === "pending"
                  ? "bg-brand-primary text-white"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              {t("Bản chờ duyệt")} (v{revision.versionNumber})
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab("published")}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                previewTab === "published"
                  ? "bg-brand-primary text-white"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              {t("Bản đang công khai")} (v{publishedRevision?.versionNumber})
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab("diff")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                previewTab === "diff"
                  ? "bg-brand-primary text-white"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>{t("So sánh thay đổi")}</span>
            </button>
          </div>
        )}
      </div>

      {conflictMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-600/50 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{conflictMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("Tải lại")}</span>
          </button>
        </div>
      )}

      {/* Bố cục 2 cột: 70% Preview / 30% Thông tin & Kiểm duyệt */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {previewTab === "pending" && (
            <div className="rounded-2xl border app-border app-bg-card p-6">
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300">
                <span>
                  {t("Đang xem phiên bản chờ duyệt")} · v{revision.versionNumber}
                </span>
              </div>
              {renderRevisionPreview(revision)}
            </div>
          )}

          {previewTab === "published" && publishedRevision && (
            <div className="rounded-2xl border app-border app-bg-card p-6">
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span>
                  {t("Đang xem phiên bản đang công khai trên Customer")} · v
                  {publishedRevision.versionNumber}
                </span>
              </div>
              {renderRevisionPreview(publishedRevision)}
            </div>
          )}

          {previewTab === "diff" && publishedRevision && (
            <div className="rounded-2xl border app-border app-bg-card p-5 space-y-4">
              <h2 className="text-sm font-extrabold app-text-main">
                {t("Tóm tắt thay đổi giữa bản công khai và bản chờ duyệt")}
              </h2>
              <div className="overflow-x-auto rounded-xl border app-border">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b app-border bg-slate-50 dark:bg-zinc-900/60 text-left font-bold app-text-muted">
                      <th className="px-3 py-2">{t("Trường")}</th>
                      <th className="px-3 py-2">{t("Đang công khai")} (v{publishedRevision.versionNumber})</th>
                      <th className="px-3 py-2">{t("Chờ duyệt")} (v{revision.versionNumber})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {diffRows.map((row) => (
                      <tr
                        key={row.label}
                        className={
                          row.changed ? "bg-amber-50/50 dark:bg-amber-950/20" : undefined
                        }
                      >
                        <td className="px-3 py-2.5 font-bold app-text-main whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="px-3 py-2.5 app-text-muted">{row.before}</td>
                        <td className="px-3 py-2.5 font-medium app-text-main">{row.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Cột phải 30% */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Thông tin gửi duyệt */}
          <div className="rounded-2xl border app-border app-bg-card p-4 space-y-2.5 text-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider app-text-muted">
              {t("Thông tin yêu cầu")}
            </h3>
            <div className="flex justify-between gap-2">
              <span className="app-text-muted">{t("Loại yêu cầu")}</span>
              <span className="font-bold app-text-main">
                {hasPublishedComparison ? t("Bản chỉnh sửa") : t("Bài viết mới")}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="app-text-muted">{t("Ban tổ chức")}</span>
              <span className="font-semibold app-text-main truncate max-w-[180px]">
                {post.author?.name || t("Ban tổ chức")}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="app-text-muted">{t("Người gửi")}</span>
              <span
                className="font-semibold app-text-main truncate max-w-[180px]"
                title={detail.submittedByName || post.author?.name || undefined}
              >
                {detail.submittedByName || post.author?.name || t("Ban tổ chức")}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="app-text-muted">{t("Thời điểm gửi")}</span>
              <span className="font-semibold app-text-main">
                {revision.submittedAt ? formatBlogDate(revision.submittedAt) : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="app-text-muted">{t("Sự kiện liên kết")}</span>
              <span className="inline-flex items-center gap-1 font-semibold app-text-main">
                <Calendar className="h-3.5 w-3.5 text-brand-primary" />
                <span>{revision.relatedEventIds.length}</span>
              </span>
            </div>
          </div>

          {/* Checklist hỗ trợ kiểm duyệt */}
          <div className="rounded-2xl border app-border app-bg-card p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider app-text-muted">
              {t("Checklist kiểm duyệt")}
            </h3>
            <ul className="space-y-2">
              {MODERATION_CHECKLIST.map((item, idx) => (
                <li key={item}>
                  <label className="flex items-start gap-2 text-xs app-text-main cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[idx])}
                      onChange={(e) =>
                        setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      className="mt-0.5 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
                    />
                    <span>{t(item)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          {/* Thao tác phê duyệt / từ chối */}
          <div className="rounded-2xl border app-border app-bg-card p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider app-text-muted">
              {t("Quyết định kiểm duyệt")}
            </h3>
            {!canDecide ? (
              <p className="text-xs app-text-muted">
                {t("Phiên bản này không còn ở trạng thái chờ duyệt nên không thể phê duyệt hoặc từ chối.")}
              </p>
            ) : (
              <>
                {revision.featuredRequested && (
                  <p className="rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    {t("Ban tổ chức đã yêu cầu hiển thị bài viết nổi bật.")}
                  </p>
                )}
                <div className="space-y-1">
                  <label htmlFor="moderation-note" className="text-xs font-semibold app-text-main">
                    {t("Ghi chú kiểm duyệt (tùy chọn khi duyệt)")}
                  </label>
                  <textarea
                    id="moderation-note"
                    rows={2}
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                    placeholder={t("Ghi chú nội bộ lưu vào nhật ký kiểm duyệt...")}
                    className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main focus:border-brand-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => { setApproveFeatured(false); setApproveConfirmOpen(true); }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{t("Duyệt và xuất bản")}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => setRejectDialogOpen(true)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-extrabold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>{t("Từ chối bài viết")}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Lịch sử kiểm duyệt */}
          <div className="rounded-2xl border app-border app-bg-card p-4">
            <BlogRevisionHistory
              history={history}
              publishedRevisionId={post.publishedRevisionId}
              latestRevisionId={post.latestRevision.id}
            />
          </div>
        </aside>
      </div>

      {/* Confirmation duyệt bài */}
      {approveConfirmOpen && (
        <AdminConfirmModal
          title={t("Phê duyệt và xuất bản phiên bản này?")}
          subtitle={
            hasPublishedComparison
              ? t("Phiên bản mới sẽ thay thế phiên bản đang hiển thị trên trang Customer Blog.")
              : t("Bài viết sẽ được công khai ngay trên trang Customer Blog.")
          }
          confirmText={t("Duyệt và xuất bản")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={actionPending}
          onClose={() => setApproveConfirmOpen(false)}
          onConfirm={() => void handleApprove()}
        >
          {revision.featuredRequested && <BlogFeaturedApproval checked={approveFeatured} disabled={actionPending} onChange={setApproveFeatured} />}
        </AdminConfirmModal>
      )}

      {/* Dialog từ chối kèm lý do bắt buộc */}
      {rejectDialogOpen && (
        <BlogRejectionDialog
          title={t("Từ chối phiên bản bài viết")}
          subtitle={
            hasPublishedComparison
              ? t("Phiên bản đang công khai hiện tại vẫn sẽ tiếp tục hiển thị trên Customer Blog.")
              : revision.title
          }
          confirmText={t("Xác nhận từ chối")}
          pending={actionPending}
          onClose={() => setRejectDialogOpen(false)}
          onConfirm={(reason) => void handleReject(reason)}
        />
      )}
    </div>
  );
};

export default AdminBlogModerationDetailPage;
