import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  FiCheckCircle,
  FiCornerDownRight,
  FiEdit2,
  FiFlag,
  FiMessageSquare,
  FiSend,
  FiThumbsUp,
  FiTrash2,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile, parseJwt } from "@/services/userApi";
import { PATHS } from "@/routes/paths";
import { TablePagination } from "@/components/common/TablePagination";
import { BlogRowMenu } from "@/components/blog/management/BlogManagementTable";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import type { BlogCommentSort, CommentItem } from "@/types/interaction";
import { formatInteractionDate, isInteractionNotFoundError } from "./interactionHelpers";
import { ReportModal } from "./ReportModal";

interface BlogCommentSectionProps {
  postId: string;
}

const MAX_COMMENT_LENGTH = 2000;

function resolveCurrentUserId(): string | null {
  const session = getKeycloakSession();
  if (!session.isAuthenticated()) return null;
  const cached = getCachedUserProfile();
  if (cached?.id) return cached.id;
  const token = session.getCurrentToken();
  if (!token) return null;
  const payload = parseJwt(token);
  return payload?.sub ?? null;
}

export const BlogCommentSection: React.FC<BlogCommentSectionProps> = ({ postId }) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = getKeycloakSession().isAuthenticated();
  const currentUserId = resolveCurrentUserId();

  const commentParams = new URLSearchParams(location.search);
  const highlightTargetId = commentParams.get("replyId")?.trim() || commentParams.get("commentId")?.trim() || null;
  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({ focusId: highlightTargetId, scopeKey: postId });
  const [sortBy, setSortBy] = useState<BlogCommentSort>("newest");
  const [refreshKey, setRefreshKey] = useState(0);
  const latestLoad = useRef(0);
  const [pageSize, setPageSize] = useState(10);
  const [items, setItems] = useState<CommentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [likingId, setLikingId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; preview: string } | null>(null);

  const allCommentIds = items.flatMap((comment) => [comment.id, ...(comment.replies?.map((reply) => reply.id) ?? [])]);
  const { isHighlighted, notFound: highlightNotFound } = useHighlightTarget({
    targetId: highlightTargetId,
    domIdPrefix: "comment-",
    ready: !loading && !loadError,
    itemIds: allCommentIds,
  });

  const loadComments = useCallback(async () => {
    if (!postId) return;
    const request = ++latestLoad.current;
    const focusId = getFocusId();
    setLoading(true);
    setLoadError(null);
    try {
      const res = focusId
        ? await interactionApi.getBlogComments(postId, page, pageSize, sortBy, focusId)
        : await interactionApi.getBlogComments(postId, page, pageSize, sortBy);
      if (request !== latestLoad.current) return;
      if (focusId) {
        syncResolvedPage(res?.page, page);
      } else {
        const lastPage = Math.max(0, (res?.totalPages ?? 0) - 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
      }
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotalItems(res?.totalItems ?? 0);
      setTotalPages(res?.totalPages ?? 0);
    } catch (err) {
      if (request !== latestLoad.current) return;
      if (focusId && isInteractionNotFoundError(err)) {
        try {
          const fallback = await interactionApi.getBlogComments(postId, 0, pageSize, sortBy);
          if (request !== latestLoad.current) return;
          markFocusUnavailable(page, true);
          setItems(Array.isArray(fallback?.items) ? fallback.items : []);
          setTotalItems(fallback?.totalItems ?? 0);
          setTotalPages(fallback?.totalPages ?? 0);
        } catch (fallbackErr) {
          if (request === latestLoad.current) {
            setLoadError(getInteractionErrorMessage(fallbackErr, t("Không thể tải bình luận bài viết.")));
          }
        }
        return;
      }
      setLoadError(getInteractionErrorMessage(err, t("Không thể tải bình luận bài viết.")));
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [t, postId, page, pageSize, sortBy, getFocusId, syncResolvedPage, setPage, markFocusUnavailable]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    const timer = Promise.resolve().then(() => {
      void loadComments();
    });
    void timer;
  }, [loadComments, refreshKey, consumeSkipNextLoad, page]);

  const refresh = () => setRefreshKey((key) => key + 1);

  const handleLike = async (comment: CommentItem) => {
    if (!isAuthenticated) {
      navigate(PATHS.LOGIN, { state: { from: location.pathname + location.search } });
      return;
    }
    if (likingId) return;
    setLikingId(comment.id);
    try {
      const { likeCount, liked } = await interactionApi.setBlogCommentLike(comment.id, !comment.viewerLiked);
      const update = (item: CommentItem) => item.id === comment.id ? { ...item, likeCount, viewerLiked: liked } : item;
      setItems((current) => current.map((item) => ({ ...update(item), replies: item.replies?.map(update) ?? [] })));
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể cập nhật lượt thích.")));
    } finally {
      setLikingId(null);
    }
  };

  const handleCreateComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await interactionApi.createComment({
        targetType: "BLOG_POST",
        targetId: postId,
        content: trimmed,
      });
      setCommentText("");
      setPage(0);
      toast.success(t("Đã đăng bình luận của bạn."));
      refresh();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể gửi bình luận.")));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (parentId: string, e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || replySubmitting) return;
    setReplySubmitting(true);
    try {
      await interactionApi.createComment({
        targetType: "BLOG_POST",
        targetId: postId,
        parentId,
        content: trimmed,
      });
      setReplyingToId(null);
      setReplyText("");
      toast.success(t("Đã gửi phản hồi bình luận."));
      refresh();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể gửi phản hồi.")));
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editText.trim();
    if (!trimmed || editSubmitting) return;
    setEditSubmitting(true);
    try {
      await interactionApi.updateComment(commentId, trimmed);
      setEditingId(null);
      setEditText("");
      toast.success(t("Đã cập nhật bình luận."));
      refresh();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể cập nhật bình luận.")));
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return;
    setDeletingId(commentId);
    try {
      await interactionApi.deleteComment(commentId);
      toast.success(t("Đã xóa bình luận."));
      refresh();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể xóa bình luận.")));
    } finally {
      setDeletingId(null);
    }
  };

  const renderComment = (comment: CommentItem) => {
    const editing = editingId === comment.id;
    const liked = comment.viewerLiked ?? false;
    const ownComment = currentUserId === comment.authorId;
    const actionClass = "inline-flex min-h-8 items-center gap-1.5 rounded-md text-xs font-semibold app-text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand-primary";
    const inputClass = "w-full rounded-xl app-surface-soft border app-border px-3 py-2 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-brand-primary/40";
    const submitClass = "rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold px-3 py-1.5 cursor-pointer";
    const cancelClass = "rounded-lg border app-border px-3 py-1.5 text-xs app-text-muted cursor-pointer";
    const menuItemClass = "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-start hover:bg-brand-primary/10";
    return (
      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2.5">
        {comment.authorAvatar ? (
          <img src={comment.authorAvatar} alt="" className="size-8 rounded-full object-cover" loading="lazy" />
        ) : (
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-brand-primary/15 text-xs font-bold app-text-brand">
            {(comment.authorName || "U").slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="break-words text-sm font-semibold app-text-main">{comment.authorName}</span>
              {comment.authorType === "ORGANIZER" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-primary/15 px-2 py-0.5 text-[11px] font-semibold app-text-brand">
                  <FiCheckCircle className="size-3" aria-hidden="true" />
                  {comment.organizerName ? `BTC · ${comment.organizerName}` : t("Ban tổ chức")}
                </span>
              )}
              {comment.authorType === "ADMIN" && <span className="text-xs font-semibold app-text-brand">HaloTicket</span>}
              <time dateTime={comment.createdAt} className="text-xs app-text-muted">{formatInteractionDate(comment.createdAt, i18n?.language)}</time>
            </div>
            {isAuthenticated && (
              <BlogRowMenu
                label={t("Thao tác bình luận của {{name}}", { name: comment.authorName })}
                triggerClassName="inline-flex size-8 shrink-0 items-center justify-center rounded-md app-text-muted hover:bg-brand-primary/10"
                panelClassName="rounded-xl border app-border app-bg-card shadow-lg"
              >
                {ownComment ? (
                  <>
                    <button type="button" className={menuItemClass} onClick={() => { setEditingId(comment.id); setEditText(comment.content); }}>
                      <FiEdit2 aria-hidden="true" />{" "}{t("Sửa")}
                    </button>
                    <button type="button" className={menuItemClass} disabled={deletingId === comment.id} onClick={() => void handleDelete(comment.id)}>
                      <FiTrash2 aria-hidden="true" />{" "}{t("Xóa")}
                    </button>
                  </>
                ) : (
                  <button type="button" className={menuItemClass} onClick={() => setReportTarget({ id: comment.id, preview: comment.content })}>
                    <FiFlag aria-hidden="true" />{" "}{t("Báo cáo")}
                  </button>
                )}
              </BlogRowMenu>
            )}
          </div>

          {editing ? (
            <div className="space-y-2">
              <textarea aria-label={t("Sửa bình luận")} value={editText} onChange={(event) => setEditText(event.target.value)}
                maxLength={MAX_COMMENT_LENGTH} rows={2} className={inputClass} />
              <div className="flex gap-2">
                <button type="button" className={submitClass} disabled={editSubmitting || !editText.trim()} onClick={() => void handleSaveEdit(comment.id)}>
                  {editSubmitting ? t("Đang lưu...") : t("Lưu thay đổi")}
                </button>
                <button type="button" className={cancelClass} onClick={() => { setEditingId(null); setEditText(""); }}>{t("Hủy")}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="whitespace-pre-line break-words text-sm leading-relaxed app-text-main">{comment.content}</p>
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" aria-pressed={liked} disabled={likingId === comment.id}
                  className={`${actionClass} ${liked ? "bg-brand-primary/10 px-2" : ""}`}
                  onClick={() => void handleLike(comment)}>
                  <FiThumbsUp className="size-3.5" aria-hidden="true" />{" "}{t("Thích (")}{comment.likeCount ?? 0})
                </button>
                {isAuthenticated && (
                  <button type="button" aria-expanded={replyingToId === comment.id} className={actionClass}
                    onClick={() => { setReplyingToId((previous) => previous === comment.id ? null : comment.id); setReplyText(""); }}>
                    <FiCornerDownRight className="size-3.5" aria-hidden="true" />{" "}{t("Trả lời")}
                  </button>
                )}
              </div>
            </>
          )}

          {!editing && replyingToId === comment.id && (
            <form onSubmit={(event) => void handleReplySubmit(comment.id, event)} className="space-y-2">
              <textarea aria-label={t("Trả lời {{name}}", { name: comment.authorName })} placeholder={t("Trả lời {{name}}...", { name: comment.authorName })}
                value={replyText} onChange={(event) => setReplyText(event.target.value)} maxLength={MAX_COMMENT_LENGTH}
                rows={2} className={inputClass} />
              <div className="flex gap-2">
                <button type="submit" className={submitClass} disabled={replySubmitting || !replyText.trim()}>
                  {replySubmitting ? t("Đang gửi...") : t("Gửi trả lời")}
                </button>
                <button type="button" className={cancelClass} onClick={() => { setReplyingToId(null); setReplyText(""); }}>{t("Hủy")}</button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      id="blog-comments"
      aria-labelledby="blog-comments-heading"
      className="app-surface border app-border rounded-2xl p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="blog-comments-heading" className="text-lg sm:text-xl font-bold app-text-main flex items-center gap-2">
            <FiMessageSquare className="w-5 h-5 app-text-brand shrink-0" />
            {t("Bình luận bài viết ({{total}})", { total: totalItems })}
          </h2>
          <p className="text-xs app-text-muted mt-0.5">
            {t("Chia sẻ suy nghĩ và trao đổi về bài viết này.")}
          </p>
        </div>
      </div>

      {isAuthenticated ? (
        <form onSubmit={(e) => void handleCreateComment(e)} className="space-y-2.5">
          <label htmlFor="blog-comment-input" className="sr-only">
            {t("Nội dung bình luận bài viết")}
          </label>
          <textarea
            id="blog-comment-input"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            maxLength={MAX_COMMENT_LENGTH}
            rows={3}
            placeholder={t("Chia sẻ suy nghĩ của bạn về bài viết này...")}
            className="w-full rounded-xl app-surface-soft border app-border px-3.5 py-2.5 text-sm app-text-main placeholder:app-text-muted focus:outline-none focus:ring-2 focus:ring-brand-primary/40"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] app-text-muted">
              {commentText.length}/{MAX_COMMENT_LENGTH}{" "}{t("ký tự")}
            </span>
            <button
              type="submit"
              disabled={submitting || !commentText.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <FiSend className="w-3.5 h-3.5" />
              {submitting ? t("Đang gửi...") : t("Gửi bình luận")}
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl app-surface-soft border app-border px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm app-text-muted">
          <span>{t("Đăng nhập để tham gia bình luận hoặc trả lời trao đổi trong bài viết.")}</span>
          <Link
            to={PATHS.LOGIN}
            state={{ from: location.pathname + location.search }}
            className="inline-flex items-center rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors"
          >
            {t("Đăng nhập để bình luận")}
          </Link>
        </div>
      )}

      <div className="flex justify-end border-t app-border pt-3">
        <select
          aria-label={t("Sắp xếp bình luận")}
          value={sortBy}
          onChange={(event) => {
            setSortBy(event.target.value === "oldest" ? "oldest" : "newest");
            setPage(0);
          }}
          className="rounded-lg border app-border app-bg-card px-3 py-2 text-sm app-text-main focus-visible:outline-2 focus-visible:outline-brand-primary"
        >
          <option value="newest">{t("Mới nhất")}</option>
          <option value="oldest">{t("Cũ nhất")}</option>
        </select>
      </div>

      {focusUnavailable ? (
        <div
          role="status"
          className="rounded-xl border app-border app-surface-soft px-4 py-2.5 text-xs app-text-muted"
        >
          {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
        </div>
      ) : highlightNotFound && (
        <div
          role="status"
          className="rounded-xl border app-border app-surface-soft px-4 py-2.5 text-xs app-text-muted"
        >
          {t("Bình luận được liên kết hiện không hiển thị ở trang này hoặc đã bị ẩn/xóa.")}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label={t("Đang tải bình luận")}>
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl app-surface-soft border app-border animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs sm:text-sm text-rose-500 flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadComments()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
          >
            {t("Thử lại")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl app-surface-soft border border-dashed app-border p-8 text-center text-sm app-text-muted">
          {t("Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận!")}
        </div>
      ) : (
        <div>
          {items.map((comment) => (
            <article
              key={comment.id}
              id={`comment-${comment.id}`}
              data-highlighted={isHighlighted(comment.id) ? "true" : undefined}
              className={`border-b app-border py-4 first:pt-2 last:border-b-0 last:pb-0 transition-colors ${
                isHighlighted(comment.id) ? "rounded-xl bg-blue-50/70 px-3 ring-2 ring-blue-500/70 dark:bg-blue-950/30" : ""
              }`}
            >
              {renderComment(comment)}
              {comment.replies?.length > 0 && (
                <div className="ml-4 mt-3 space-y-2 border-l border-brand-primary/25 pl-3 sm:ml-8">
                  {comment.replies.map((reply) => (
                    <div
                      key={reply.id}
                      id={`comment-${reply.id}`}
                      data-highlighted={isHighlighted(reply.id) ? "true" : undefined}
                      className={`border-b app-border pb-3 last:border-b-0 last:pb-0 transition-colors ${
                        isHighlighted(reply.id) ? "rounded-xl bg-blue-50/70 p-2.5 ring-2 ring-blue-500/70 dark:bg-blue-950/30" : ""
                      }`}
                    >
                      {renderComment(reply)}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>

      )}

      {totalPages > 1 && (
        <div className="pt-2 flex justify-center">
          <TablePagination
            currentPage={page + 1}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={(next) => setPage(Math.max(0, next - 1))}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(0);
            }}
          />
        </div>
      )}

      {reportTarget && (
        <ReportModal
          open
          targetType="COMMENT"
          targetId={reportTarget.id}
          targetPreview={reportTarget.preview}
          onClose={() => setReportTarget(null)}
        />
      )}
    </section>
  );
};

export default BlogCommentSection;
