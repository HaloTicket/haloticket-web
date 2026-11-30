import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import {
  FiCheckCircle,
  FiFlag,
  FiMessageCircle,
  FiSend,
} from "react-icons/fi";
import { toast } from "sonner";
import { BlogFilterPanel, BlogFilterSearch, BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import "@/components/blog/management/blogManagement.css";
import { TablePagination } from "@/components/common/TablePagination";
import { ReportModal, formatInteractionDate, isInteractionNotFoundError } from "@/components/interaction";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import type { CommentItem } from "@/types/interaction";

export const EventManageQuestionsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { eventId } = useParams<{ eventId: string }>();
  const [filters, setFilters] = useState<{ keyword?: string; answered?: boolean; dateFrom?: string; dateTo?: string }>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const latestRequest = useRef(0);
  const [items, setItems] = useState<CommentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: string; preview: string } | null>(null);
  const { search } = useLocation();
  const targetQuestionId = new URLSearchParams(search).get("questionId")?.trim() || null;
  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({ focusId: targetQuestionId, scopeKey: eventId ?? "" });
  const questionHighlight = useHighlightTarget({
    targetId: targetQuestionId,
    domIdPrefix: "question-",
    ready: !loading && !error,
    itemIds: items.map((q) => q.id),
  });

  const loadQuestions = useCallback(async () => {
    if (!eventId) return;
    const request = ++latestRequest.current;
    const focusId = getFocusId();
    setLoading(true);
    setError(null);
    try {
      const res = await interactionApi.getOrganizerEventQuestions(eventId, {
        ...filters,
        ...(focusId ? { focusId } : {}),
        page,
        pageSize: 10,
      });
      if (request !== latestRequest.current) return;
      if (focusId) {
        syncResolvedPage(res?.page, page);
      }
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotalItems(res?.totalItems ?? 0);
      setTotalPages(res?.totalPages ?? 0);
    } catch (err) {
      if (request !== latestRequest.current) return;
      if (focusId && isInteractionNotFoundError(err)) {
        try {
          const fallback = await interactionApi.getOrganizerEventQuestions(eventId, {
            ...filters,
            page: 0,
            pageSize: 10,
          });
          if (request !== latestRequest.current) return;
          markFocusUnavailable(page, true);
          setItems(Array.isArray(fallback?.items) ? fallback.items : []);
          setTotalItems(fallback?.totalItems ?? 0);
          setTotalPages(fallback?.totalPages ?? 0);
        } catch (fallbackErr) {
          if (request === latestRequest.current) {
            setError(getInteractionErrorMessage(fallbackErr, t("Không thể tải danh sách bình luận & hỏi đáp.")));
          }
        }
        return;
      }
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách bình luận & hỏi đáp.")));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [t, eventId, filters, page, getFocusId, syncResolvedPage, markFocusUnavailable]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    void Promise.resolve().then(() => loadQuestions());
  }, [loadQuestions, refreshKey, consumeSkipNextLoad, page]);

  const handleReplySubmit = async (e: React.FormEvent, questionId: string) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await interactionApi.replyToEventQuestion(questionId, trimmed);
      toast.success(t("Đã gửi phản hồi chính thức của Ban tổ chức."));
      setReplyingId(null);
      setReplyText("");
      setRefreshKey((key) => key + 1);
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể gửi phản hồi.")));
    } finally {
      setSubmitting(false);
    }
  };

  const hasFilters = Object.values(filters).some((value) => value !== undefined);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight app-text-main">
            {t("Bình luận & hỏi đáp")}
          </h1>
          <p className="text-sm app-text-muted mt-0.5">
            {t("Trả lời câu hỏi của khán giả về sự kiện với tư cách Ban tổ chức.")}
          </p>
        </div>

      </div>

      <BlogFilterPanel dateLabel={t("Ngày gửi câu hỏi")}
        onApply={(data) => {
          const answered = data.get("answered");
          setFilters({
            keyword: String(data.get("keyword") ?? "").trim() || undefined,
            answered: answered ? answered === "true" : undefined,
            dateFrom: String(data.get("fromDate") ?? "") || undefined,
            dateTo: String(data.get("toDate") ?? "") || undefined,
          });
          setPage(0);
        }}
        onClear={() => { setFilters({}); setPage(0); }}
      >
        <BlogFilterSearch label={t("Tìm câu hỏi...")} />
        <BlogFilterSelect label={t("Phản hồi BTC")} name="answered">
          <option value="">{t("Tất cả")}</option>
          <option value="false">{t("Chưa trả lời")}</option>
          <option value="true">{t("Đã trả lời")}</option>
        </BlogFilterSelect>
      </BlogFilterPanel>

      {loading ? (
        <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
          {t("Đang tải danh sách hỏi đáp...")}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="px-4 py-2 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            {t("Thử lại")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-4">
          {focusUnavailable && (
            <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
              {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
            </div>
          )}
          <div className="rounded-2xl border app-border app-bg-card p-10 text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
              <FiMessageCircle className="w-6 h-6" />
            </div>
            <p className="text-base font-bold app-text-main">
              {hasFilters ? t("Không có câu hỏi nào khớp bộ lọc") : t("Chưa có câu hỏi nào")}
            </p>
            <p className="text-sm app-text-muted">
              {hasFilters
                ? t("Thử đổi từ khóa, trạng thái phản hồi hoặc khoảng ngày.")
                : t("Các câu hỏi công khai từ khách hàng trên trang chi tiết sự kiện sẽ hiển thị tại đây.")}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {focusUnavailable ? (
            <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
              {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
            </div>
          ) : questionHighlight.notFound && (
            <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
              {t("Câu hỏi được liên kết hiện không nằm trong trang này hoặc đã bị ẩn/xóa.")}
            </div>
          )}
          {items.map((q) => (
            <div
              key={q.id}
              id={`question-${q.id}`}
              data-highlighted={questionHighlight.isHighlighted(q.id) ? "true" : undefined}
              className={`rounded-2xl border app-border app-bg-card p-5 space-y-3.5 shadow-xs transition-colors ${
                questionHighlight.isHighlighted(q.id) ? "ring-2 ring-blue-500 bg-blue-50/50 dark:bg-blue-950/30" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-sm font-extrabold app-text-main">
                    {q.authorName}
                  </span>
                  <span className="ml-2 text-xs app-text-muted">
                    {formatInteractionDate(q.createdAt, i18n?.language)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingId(replyingId === q.id ? null : q.id);
                      setReplyText("");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <FiSend className="w-3.5 h-3.5" />
                    <span>{t("Trả lời")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTarget({ id: q.id, preview: q.content })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border app-border text-xs font-bold app-text-muted hover:text-rose-600 cursor-pointer"
                  >
                    <FiFlag className="w-3.5 h-3.5" />
                    <span>{t("Báo cáo")}</span>
                  </button>
                </div>
              </div>

              <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
                {q.content}
              </p>

              {Array.isArray(q.replies) && q.replies.length > 0 && (
                <div className="pl-4 border-l-2 border-blue-500/40 space-y-2">
                  {q.replies.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border app-border bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold app-text-main">
                          {rep.organizerName || rep.authorName}
                        </span>
                        {rep.organizerVerified && (
                          <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        {rep.authorType === "ORGANIZER" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                            {t("Phản hồi chính thức từ Ban tổ chức")}
                          </span>
                        )}
                        <span className="app-text-muted">
                          {formatInteractionDate(rep.createdAt, i18n?.language)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm app-text-main leading-relaxed">
                        {rep.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {replyingId === q.id && (
                <form
                  onSubmit={(e) => void handleReplySubmit(e, q.id)}
                  className="pt-2 space-y-2.5"
                >
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    maxLength={2000}
                    rows={3}
                    placeholder={t("Nhập câu trả lời chính thức của Ban tổ chức...")}
                    className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2.5 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyingId(null)}
                      className="px-3.5 py-1.5 rounded-xl border app-border text-xs font-bold app-text-sub cursor-pointer"
                    >
                      {t("Hủy")}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !replyText.trim()}
                      className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {submitting ? t("Đang gửi...") : t("Gửi câu trả lời")}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center">
          <TablePagination
            currentPage={page + 1}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={10}
            onPageChange={(next) => setPage(Math.max(0, next - 1))}
            onPageSizeChange={() => {}}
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
    </div>
  );
};

export default EventManageQuestionsPage;
