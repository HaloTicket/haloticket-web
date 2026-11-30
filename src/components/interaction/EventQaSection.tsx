import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  FiCheckCircle,
  FiEdit2,
  FiFlag,
  FiMessageCircle,
  FiSearch,
  FiSend,
  FiTrash2,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile, parseJwt } from "@/services/userApi";
import { PATHS } from "@/routes/paths";
import { TablePagination } from "@/components/common/TablePagination";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import type { CommentItem } from "@/types/interaction";
import { formatInteractionDate, isInteractionNotFoundError } from "./interactionHelpers";
import { ReportModal } from "./ReportModal";

interface EventQaSectionProps {
  eventId: string;
  onCountChange?: (count: number) => void;
}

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

export const EventQaSection: React.FC<EventQaSectionProps> = ({ eventId, onCountChange }) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const isAuthenticated = getKeycloakSession().isAuthenticated();
  const currentUserId = resolveCurrentUserId();

  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const latestLoad = useRef(0);
  const [items, setItems] = useState<CommentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [questionText, setQuestionText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const [reportTarget, setReportTarget] = useState<{ id: string; preview: string } | null>(null);

  const qaParams = new URLSearchParams(location.search);
  const targetQuestionId = qaParams.get("questionId")?.trim() || null;
  const targetReplyId = qaParams.get("replyId")?.trim() || null;
  const focusTargetId = targetReplyId ?? targetQuestionId;
  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({ focusId: focusTargetId, scopeKey: eventId });
  const qaHighlight = useHighlightTarget({
    targetId: focusTargetId,
    domIdPrefix: targetReplyId ? "reply-" : "question-",
    ready: !loading && !loadError,
    itemIds: targetReplyId
      ? items.flatMap((q) => q.replies?.map((r) => r.id) ?? [])
      : items.map((q) => q.id),
  });

  const loadQuestions = useCallback(async () => {
    const request = ++latestLoad.current;
    const focusId = getFocusId();
    setLoading(true);
    setLoadError(null);
    try {
      const res = await interactionApi.getEventQuestions(eventId, {
        keyword: appliedKeyword || undefined,
        ...(focusId ? { focusId } : {}),
        page,
        pageSize,
      });
      if (request !== latestLoad.current) return;
      if (focusId) {
        syncResolvedPage(res?.page, page);
      }
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotalItems(res?.totalItems ?? 0);
      if (!appliedKeyword) onCountChange?.(res?.totalItems ?? 0);
      setTotalPages(res?.totalPages ?? 0);
    } catch (err) {
      if (request !== latestLoad.current) return;
      if (focusId && isInteractionNotFoundError(err)) {
        try {
          const fallback = await interactionApi.getEventQuestions(eventId, {
            keyword: appliedKeyword || undefined,
            page: 0,
            pageSize,
          });
          if (request !== latestLoad.current) return;
          markFocusUnavailable(page, true);
          setItems(Array.isArray(fallback?.items) ? fallback.items : []);
          setTotalItems(fallback?.totalItems ?? 0);
          if (!appliedKeyword) onCountChange?.(fallback?.totalItems ?? 0);
          setTotalPages(fallback?.totalPages ?? 0);
        } catch (fallbackErr) {
          if (request === latestLoad.current) {
            setLoadError(getInteractionErrorMessage(fallbackErr, t("Không thể tải danh sách hỏi đáp.")));
          }
        }
        return;
      }
      setLoadError(getInteractionErrorMessage(err, t("Không thể tải danh sách hỏi đáp.")));
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [t, appliedKeyword, eventId, onCountChange, page, pageSize, getFocusId, syncResolvedPage, markFocusUnavailable]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    const timer = Promise.resolve().then(() => {
      void loadQuestions();
    });
    void timer;
  }, [loadQuestions, consumeSkipNextLoad, page]);

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = questionText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await interactionApi.createComment({
        targetType: "EVENT",
        targetId: eventId,
        content: trimmed,
      });
      setQuestionText("");
      setPage(0);
      toast.success(t("Đã gửi câu hỏi tới Ban tổ chức."));
      await loadQuestions();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể gửi câu hỏi.")));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateComment = async (commentId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    try {
      await interactionApi.updateComment(commentId, trimmed);
      setEditingId(null);
      setEditText("");
      toast.success(t("Đã cập nhật câu hỏi."));
      await loadQuestions();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể cập nhật câu hỏi.")));
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await interactionApi.deleteComment(commentId);
      toast.success(t("Đã xóa câu hỏi."));
      await loadQuestions();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể xóa câu hỏi.")));
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold app-text-main flex items-center gap-2 tracking-tight">
            <FiMessageCircle className="w-5 h-5 app-text-brand" />
            <span>{t("Hỏi đáp sự kiện")}</span>
            <span className="text-sm font-bold app-text-muted">({totalItems})</span>
          </h2>
          <p className="text-xs sm:text-sm app-text-muted mt-0.5">
            {t("Đặt câu hỏi cho Ban tổ chức trước hoặc sau khi mua vé.")}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(0);
            setAppliedKeyword(keyword.trim());
          }}
          className="relative w-full sm:w-72"
        >
          <FiSearch className="w-4 h-4 app-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={t("Tìm trong hỏi đáp...")}
            className="w-full rounded-xl border app-border app-bg-card pl-9 pr-3 py-2 text-xs sm:text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </form>
      </div>

      {isAuthenticated ? (
        <form
          onSubmit={handleAskSubmit}
          className="rounded-2xl border app-border app-bg-card p-4 sm:p-5 space-y-3 shadow-xs"
        >
          <textarea
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder={t("Đặt câu hỏi về lịch diễn, chỗ gửi xe, quy định check-in...")}
            className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2.5 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] app-text-muted font-mono">
              {questionText.length} / 2000
            </span>
            <button
              type="submit"
              disabled={submitting || !questionText.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <FiSend className="w-3.5 h-3.5" />
              <span>{submitting ? t("Đang gửi...") : t("Gửi câu hỏi")}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border app-border app-bg-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm app-text-sub">
            {t("Bạn cần đăng nhập để đặt câu hỏi cho Ban tổ chức.")}
          </p>
          <Link
            to={PATHS.LOGIN}
            onClick={() =>
              sessionStorage.setItem(
                "haloticket_auth_redirect",
                location.pathname + location.search,
              )
            }
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
          >
            {t("Đăng nhập để đặt câu hỏi")}
          </Link>
        </div>
      )}

      {focusUnavailable ? (
        <div
          role="status"
          className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted"
        >
          {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
        </div>
      ) : qaHighlight.notFound && (
        <div
          role="status"
          className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted"
        >
          {t("Câu hỏi được liên kết hiện không hiển thị ở trang này hoặc đã bị ẩn/xóa.")}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border app-border app-bg-card p-8 text-center text-xs app-text-muted">
          {t("Đang tải câu hỏi...")}
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-5 text-center space-y-2">
          <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="px-3.5 py-1.5 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            {t("Thử lại")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border app-border app-bg-card p-6 text-center text-xs sm:text-sm app-text-muted">
          {t("Chưa có câu hỏi nào cho sự kiện này. Hãy là người đầu tiên đặt câu hỏi!")}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((q) => {
            const isOwner = Boolean(currentUserId && q.authorId === currentUserId);
            const isQuestionHighlighted = !targetReplyId && qaHighlight.isHighlighted(q.id);
            return (
              <div
                key={q.id}
                id={`question-${q.id}`}
                data-highlighted={isQuestionHighlighted ? "true" : undefined}
                className={`rounded-2xl border app-border app-bg-card p-4 sm:p-5 space-y-3 shadow-xs transition-colors ${
                  isQuestionHighlighted ? "ring-2 ring-blue-500 bg-blue-50/50 dark:bg-blue-950/30" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 text-xs font-bold app-text-main flex items-center justify-center shrink-0">
                      {(q.authorName?.[0] || "U").toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-bold app-text-main truncate block">
                        {q.authorName}
                      </span>
                      <span className="text-[11px] app-text-muted">
                        {formatInteractionDate(q.createdAt, i18n?.language)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(q.id);
                            setEditText(q.content);
                          }}
                          className="text-xs font-semibold app-text-muted hover:text-blue-600 cursor-pointer inline-flex items-center gap-1"
                        >
                          <FiEdit2 className="w-3.5 h-3.5" />
                          <span>{t("Sửa")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(q.id)}
                          className="text-xs font-semibold app-text-muted hover:text-rose-600 cursor-pointer inline-flex items-center gap-1"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                          <span>{t("Xóa")}</span>
                        </button>
                      </>
                    )}
                    {isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => setReportTarget({ id: q.id, preview: q.content })}
                        className="text-xs font-semibold app-text-muted hover:text-rose-600 cursor-pointer inline-flex items-center gap-1"
                      >
                        <FiFlag className="w-3.5 h-3.5" />
                        <span>{t("Báo cáo")}</span>
                      </button>
                    )}
                  </div>
                </div>

                {editingId === q.id ? (
                  <div className="space-y-2">
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      rows={2}
                      maxLength={2000}
                      className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-sm app-text-main"
                    />
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1 rounded-lg border app-border text-xs font-bold app-text-sub cursor-pointer"
                      >
                        {t("Hủy")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateComment(q.id)}
                        className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {t("Lưu")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
                    {q.content}
                  </p>
                )}

                {Array.isArray(q.replies) && q.replies.length > 0 && (
                  <div className="mt-3 pl-4 border-l-2 border-blue-500/40 space-y-2.5">
                    {q.replies.map((rep) => {
                      const isOrg = rep.authorType === "ORGANIZER";
                      const isReplyHighlighted = Boolean(targetReplyId && qaHighlight.isHighlighted(rep.id));
                      return (
                        <div
                          key={rep.id}
                          id={`reply-${rep.id}`}
                          data-highlighted={isReplyHighlighted ? "true" : undefined}
                          className={`rounded-xl bg-slate-50 dark:bg-slate-800/60 border app-border p-3 space-y-1.5 transition-colors ${
                            isReplyHighlighted ? "ring-2 ring-blue-500 bg-blue-50/70 dark:bg-blue-950/40" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-extrabold app-text-main truncate">
                                {isOrg ? rep.organizerName || rep.authorName : rep.authorName}
                              </span>
                              {isOrg && rep.organizerVerified && (
                                <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                              {isOrg && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                                  {t("Phản hồi chính thức từ Ban tổ chức")}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] app-text-muted">
                              {formatInteractionDate(rep.createdAt, i18n?.language)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm app-text-main leading-relaxed whitespace-pre-line">
                            {rep.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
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

export default EventQaSection;
