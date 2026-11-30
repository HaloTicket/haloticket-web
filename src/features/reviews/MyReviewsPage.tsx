import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCalendar,
  FiCheckCircle,
  FiEdit2,
  FiStar,
  FiTrash2,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { PATHS } from "@/routes/paths";
import { TablePagination } from "@/components/common/TablePagination";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import {
  ReviewModal,
  StarRating,
  formatInteractionDate,
  isInteractionNotFoundError,
} from "@/components/interaction";
import type { EligibleEventItem, MyReviewItem } from "@/types/interaction";

type TabType = "pending" | "reviewed";

export const MyReviewsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { search } = useLocation();
  const urlParams = new URLSearchParams(search);
  const paramTab = urlParams.get("tab");
  const paramReviewId = urlParams.get("reviewId")?.trim() || null;
  const paramEventId = urlParams.get("eventId")?.trim() || null;
  const derivedTab: TabType = paramTab === "reviewed" || Boolean(paramReviewId) ? "reviewed" : "pending";

  const [prevSearch, setPrevSearch] = useState(search);
  const [activeTab, setActiveTab] = useState<TabType>(derivedTab);
  if (prevSearch !== search) {
    setPrevSearch(search);
    setActiveTab(derivedTab);
  }
  const [eligibleEvents, setEligibleEvents] = useState<EligibleEventItem[]>([]);
  const [myReviews, setMyReviews] = useState<MyReviewItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const latestLoad = useRef(0);

  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({
    focusId: activeTab === "reviewed" ? paramReviewId : null,
    scopeKey: "reviewed",
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [writeTarget, setWriteTarget] = useState<EligibleEventItem | null>(null);
  const [editTarget, setEditTarget] = useState<MyReviewItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MyReviewItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pendingHighlight = useHighlightTarget({
    targetId: activeTab === "pending" ? paramEventId : null,
    domIdPrefix: "eligible-event-",
    ready: !loading && !error,
    itemIds: eligibleEvents.map((item) => item.eventId),
  });
  const matchedReviewId = paramReviewId
    ?? (paramEventId ? myReviews.find((rev) => rev.eventId === paramEventId)?.id ?? null : null);
  const reviewedHighlight = useHighlightTarget({
    targetId: activeTab === "reviewed" ? (matchedReviewId ?? (paramEventId ? paramEventId : null)) : null,
    domIdPrefix: "review-",
    ready: !loading && !error,
    itemIds: myReviews.map((rev) => rev.id),
  });

  const loadAll = useCallback(async () => {
    const request = ++latestLoad.current;
    const focusId = getFocusId();
    let fellBack = false;
    setLoading(true);
    setError(null);
    try {
      const [eligibleRes, reviewedRes] = await Promise.all([
        interactionApi.getEligibleEvents(),
        (focusId
          ? interactionApi.getMyReviews(page, 10, focusId)
          : interactionApi.getMyReviews(page, 10)
        ).catch(async (err) => {
          if (focusId && isInteractionNotFoundError(err)) {
            fellBack = true;
            const fallback = await interactionApi.getMyReviews(0, 10);
            if (request === latestLoad.current) {
              markFocusUnavailable(page, true);
            }
            return fallback;
          }
          throw err;
        }),
      ]);
      if (request !== latestLoad.current) return;
      if (focusId && !fellBack) {
        syncResolvedPage(reviewedRes?.page, page);
      }
      setEligibleEvents(Array.isArray(eligibleRes) ? eligibleRes : []);
      setMyReviews(Array.isArray(reviewedRes?.items) ? reviewedRes.items : []);
      setTotalItems(reviewedRes?.totalItems ?? 0);
      setTotalPages(reviewedRes?.totalPages ?? 0);
    } catch (err) {
      if (request === latestLoad.current) {
        setError(getInteractionErrorMessage(err, t("Không thể tải danh sách đánh giá của bạn.")));
      }
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [t, page, getFocusId, markFocusUnavailable, syncResolvedPage]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    void Promise.resolve().then(() => loadAll());
  }, [loadAll, consumeSkipNextLoad, page]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await interactionApi.deleteReview(deleteTarget.id);
      toast.success(t("Đã xóa đánh giá của bạn."));
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể xóa đánh giá.")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen app-bg-page app-text-main pb-20">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm app-text-muted">
            <Link
              to={PATHS.PROFILE}
              className="hover:text-blue-600 transition-colors inline-flex items-center gap-1.5"
            >
              <FiArrowLeft className="w-4 h-4" />
              <span>{t("Tài khoản")}</span>
            </Link>
            <span>/</span>
            <span className="font-semibold app-text-main">{t("Đánh giá của tôi")}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight app-text-main">
            {t("Đánh giá của tôi")}
          </h1>
          <p className="text-sm app-text-muted">
            {t("Quản lý các sự kiện bạn đã tham dự và xem lại đánh giá, phản hồi từ Ban tổ chức.")}
          </p>
        </div>

        <div className="border-b app-border flex items-center gap-6 overflow-x-auto" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "pending"}
            onClick={() => setActiveTab("pending")}
            className={`relative pb-3 text-sm font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "pending"
                ? "text-blue-600 dark:text-blue-400"
                : "app-text-muted hover:app-text-main"
            }`}
          >
            {t("Chờ đánh giá (")}{eligibleEvents.length})
            {activeTab === "pending" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "reviewed"}
            onClick={() => setActiveTab("reviewed")}
            className={`relative pb-3 text-sm font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "reviewed"
                ? "text-blue-600 dark:text-blue-400"
                : "app-text-muted hover:app-text-main"
            }`}
          >
            {t("Đã đánh giá (")}{totalItems})
            {activeTab === "reviewed" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full" />
            )}
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border app-border app-bg-card p-12 text-center text-sm app-text-muted">
            {t("Đang tải dữ liệu đánh giá...")}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-4 py-2 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
            >
              {t("Thử lại")}
            </button>
          </div>
        ) : activeTab === "pending" ? (
          eligibleEvents.length === 0 ? (
            <div className="rounded-2xl border app-border app-bg-card p-10 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 flex items-center justify-center">
                <FiStar className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold app-text-main">{t("Không có sự kiện chờ đánh giá")}</h2>
              <p className="text-sm app-text-muted max-w-md mx-auto">
                {t("Sau khi bạn check-in tham gia sự kiện và suất diễn kết thúc, sự kiện sẽ xuất hiện tại đây để bạn đánh giá.")}
              </p>
              <Link
                to={PATHS.EVENTS}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold"
              >
                {t("Khám phá sự kiện")}
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingHighlight.notFound && (
                <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
                  {t("Sự kiện chờ đánh giá được liên kết hiện không còn trong danh sách.")}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {eligibleEvents.map((item) => (
                <div
                  key={item.eventId}
                  id={`eligible-event-${item.eventId}`}
                  data-highlighted={pendingHighlight.isHighlighted(item.eventId) ? "true" : undefined}
                  className={`rounded-2xl border app-border app-bg-card p-4 sm:p-5 flex gap-4 items-start shadow-xs transition-colors ${
                    pendingHighlight.isHighlighted(item.eventId) ? "ring-2 ring-blue-500 bg-blue-50/50 dark:bg-blue-950/30" : ""
                  }`}
                >
                  {item.eventThumbnail ? (
                    <img
                      src={item.eventThumbnail}
                      alt={item.eventTitle}
                      className="w-24 h-20 rounded-xl object-cover shrink-0 border app-border"
                    />
                  ) : (
                    <div className="w-24 h-20 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                  )}

                  <div className="min-w-0 flex-1 space-y-2">
                    <Link
                      to={PATHS.EVENT_DETAIL(item.eventId)}
                      className="text-sm sm:text-base font-extrabold app-text-main hover:text-blue-600 line-clamp-2 leading-snug block"
                    >
                      {item.eventTitle}
                    </Link>

                    <div className="space-y-1 text-xs app-text-muted">
                      {item.organizerName && <p>BTC: {item.organizerName}</p>}
                      {item.attendedAt && (
                        <p className="flex items-center gap-1.5">
                          <FiCalendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span>{t("Đã tham dự")}{" "}{formatInteractionDate(item.attendedAt, i18n?.language)}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        <FiCheckCircle className="w-3.5 h-3.5" />
                        {t("Đã xác thực check-in")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWriteTarget(item)}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {t("Viết đánh giá")}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
            </div>
          )
        ) : myReviews.length === 0 ? (
          <div className="space-y-4">
            {focusUnavailable && (
              <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
                {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
              </div>
            )}
            <div className="rounded-2xl border app-border app-bg-card p-10 text-center space-y-2">
              <h2 className="text-lg font-bold app-text-main">{t("Bạn chưa gửi đánh giá nào")}</h2>
              <p className="text-sm app-text-muted">
                {t("Các đánh giá sự kiện bạn đã viết sẽ được lưu tại đây để tiện xem lại hoặc chỉnh sửa.")}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {focusUnavailable ? (
              <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
                {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
              </div>
            ) : reviewedHighlight.notFound && (
              <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
                {t("Đánh giá được liên kết hiện không hiển thị ở trang này hoặc đã bị xóa.")}
              </div>
            )}
            {myReviews.map((rev) => {
              const isHidden = rev.status === "HIDDEN";
              const isDeleted = rev.status === "DELETED";

              return (
                <div
                  key={rev.id}
                  id={`review-${rev.id}`}
                  data-highlighted={reviewedHighlight.isHighlighted(rev.id) ? "true" : undefined}
                  className={`rounded-2xl border app-border app-bg-card p-5 space-y-4 shadow-xs transition-colors ${
                    reviewedHighlight.isHighlighted(rev.id) ? "ring-2 ring-blue-500 bg-blue-50/50 dark:bg-blue-950/30" : ""
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {rev.eventThumbnail && (
                        <img
                          src={rev.eventThumbnail}
                          alt={rev.eventTitle}
                          className="w-20 h-16 rounded-xl object-cover shrink-0 border app-border"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <Link
                          to={PATHS.EVENT_DETAIL(rev.eventId)}
                          className="text-base font-extrabold app-text-main hover:text-blue-600 block truncate"
                        >
                          {rev.eventTitle}
                        </Link>
                        {rev.organizerName && (
                          <div className="text-xs app-text-muted">
                            {t("Ban tổ chức:")}{" "}
                            {rev.organizerSlug || rev.organizerId ? (
                              <Link
                                to={PATHS.ORGANIZER_PROFILE(rev.organizerSlug || rev.organizerId!)}
                                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                {rev.organizerName}
                              </Link>
                            ) : (
                              rev.organizerName
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                          <StarRating value={rev.rating} size="sm" showLabel />
                          <span className="text-xs app-text-muted">
                            {formatInteractionDate(rev.createdAt, i18n?.language)}
                          </span>
                          {isHidden && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                              <FiAlertTriangle className="w-3 h-3" />
                              {t("Đã bị ẩn bởi quản trị viên")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isDeleted && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditTarget(rev)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FiEdit2 className="w-3.5 h-3.5" />
                          <span>{t("Chỉnh sửa")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rev)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                          <span>{t("Xóa")}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isHidden && rev.hiddenReason && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                      <span className="font-bold">{t("Lý do kiểm duyệt:")}{" "}</span>
                      <span>{rev.hiddenReason}</span>
                    </div>
                  )}

                  {rev.content && (
                    <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
                      {rev.content}
                    </p>
                  )}

                  {Array.isArray(rev.media) && rev.media.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {rev.media.map((m, idx) => (
                        <img
                          key={`${m.objectKey}-${idx}`}
                          src={m.url || m.objectKey}
                          alt={t("Ảnh {{number}}", { number: idx + 1 })}
                          className="w-18 h-18 rounded-xl object-cover border app-border"
                        />
                      ))}
                    </div>
                  )}

                  {rev.reply && rev.reply.status === "PUBLISHED" && (
                    <div className="rounded-xl border-l-4 border-l-blue-600 border app-border bg-blue-50/50 dark:bg-blue-950/25 p-3.5 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold app-text-main">
                        <span>{rev.reply.organizerName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                          {t("Phản hồi chính thức từ Ban tổ chức")}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm app-text-main leading-relaxed">
                        {rev.reply.content}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}

            {totalPages > 1 && (
              <div className="pt-2 flex justify-center">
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
          </div>
        )}
      </div>

      {writeTarget && (
        <ReviewModal
          open
          mode="create"
          target={{
            eventId: writeTarget.eventId,
            eventTitle: writeTarget.eventTitle,
            eventThumbnail: writeTarget.eventThumbnail,
            organizerName: writeTarget.organizerName,
            attendedAt: writeTarget.attendedAt,
            attendanceVerified: writeTarget.attendanceVerified,
          }}
          onClose={() => setWriteTarget(null)}
          onSaved={() => {
            setActiveTab("reviewed");
            void loadAll();
          }}
        />
      )}

      {editTarget && (
        <ReviewModal
          open
          mode="edit"
          target={{
            eventId: editTarget.eventId,
            eventTitle: editTarget.eventTitle,
            eventThumbnail: editTarget.eventThumbnail,
            organizerName: editTarget.organizerName,
            attendedAt: editTarget.verifiedAt,
            attendanceVerified: editTarget.attendanceVerified,
          }}
          initialReview={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            void loadAll();
          }}
        />
      )}

      <AlertDialog.Root open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border app-border app-bg-card p-6 shadow-2xl space-y-4">
            <AlertDialog.Title className="text-lg font-extrabold app-text-main">
              {t("Xóa đánh giá này?")}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm app-text-muted">
              {t('Đánh giá cho sự kiện "{{name}}" sẽ được gỡ khỏi trang công khai và không còn tính vào điểm trung bình.', { name: deleteTarget?.eventTitle ?? "" })}
            </AlertDialog.Description>
            <div className="flex justify-end gap-2.5 pt-2">
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl border app-border text-xs sm:text-sm font-bold app-text-sub cursor-pointer"
                >
                  {t("Hủy")}
                </button>
              </AlertDialog.Cancel>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {deleting ? t("Đang xóa...") : t("Xác nhận xóa")}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
};

export default MyReviewsPage;
