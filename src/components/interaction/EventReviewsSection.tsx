import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FaStar } from "react-icons/fa";
import { FiCamera, FiEdit2 } from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { PATHS } from "@/routes/paths";
import { TablePagination } from "@/components/common/TablePagination";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import { isInteractionNotFoundError } from "./interactionHelpers";
import type { EventDetailData } from "@/types/event";
import type {
  MyReviewItem,
  PublicReviewItem,
  RatingSummaryDto,
  ReportTargetType,
  ReviewEligibilityResponse,
} from "@/types/interaction";
import { ReviewSummaryPanel } from "./ReviewSummaryPanel";
import { ReviewCard } from "./ReviewCard";
import { ReviewModal } from "./ReviewModal";
import { ReportModal } from "./ReportModal";

interface EventReviewsSectionProps {
  event: EventDetailData;
  onCountChange?: (count: number) => void;
}

type SortOption = "newest" | "helpful" | "highest" | "lowest";

export const EventReviewsSection: React.FC<EventReviewsSectionProps> = ({ event, onCountChange }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = getKeycloakSession().isAuthenticated();

  const [summary, setSummary] = useState<RatingSummaryDto | null>(null);
  const [reviews, setReviews] = useState<PublicReviewItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [hasMediaOnly, setHasMediaOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [pageSize, setPageSize] = useState(10);
  const latestLoad = useRef(0);

  const [eligibility, setEligibility] = useState<ReviewEligibilityResponse | null>(null);
  const [existingMyReview, setExistingMyReview] = useState<MyReviewItem | null>(null);
  const [reviewModalMode, setReviewModalMode] = useState<"create" | "edit" | null>(null);
  const [helpfulBusyId, setHelpfulBusyId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    preview?: string;
  } | null>(null);

  const [mountNowMs] = useState(() => Date.now());
  const isUpcoming = Boolean(event.endTime && new Date(event.endTime).getTime() > mountNowMs);

  const reviewParams = new URLSearchParams(location.search);
  const targetReviewId = reviewParams.get("reviewId")?.trim() || null;
  const targetReplyId = reviewParams.get("replyId")?.trim() || null;
  const focusTargetId = targetReplyId ?? targetReviewId;
  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({ focusId: focusTargetId, scopeKey: event.id });
  const reviewHighlight = useHighlightTarget({
    targetId: focusTargetId,
    domIdPrefix: targetReplyId ? "reply-" : "review-",
    ready: !loading && !error,
    itemIds: targetReplyId
      ? reviews.map((r) => r.reply?.id).filter((id): id is string => Boolean(id))
      : reviews.map((r) => r.id),
  });

  const loadData = useCallback(async () => {
    const request = ++latestLoad.current;
    const focusId = getFocusId();
    let fellBack = false;
    setLoading(true);
    setError(null);
    try {
      const [sumRes, revRes] = await Promise.all([
        interactionApi.getEventRatingSummary(event.id),
        interactionApi.getEventReviews(event.id, {
          rating: ratingFilter ?? undefined,
          hasMedia: hasMediaOnly || undefined,
          sortBy,
          ...(focusId ? { focusId } : {}),
          page,
          pageSize,
        }).catch(async (err) => {
          if (focusId && isInteractionNotFoundError(err)) {
            fellBack = true;
            const fallback = await interactionApi.getEventReviews(event.id, {
              rating: ratingFilter ?? undefined,
              hasMedia: hasMediaOnly || undefined,
              sortBy,
              page: 0,
              pageSize,
            });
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
        syncResolvedPage(revRes?.page, page);
      }
      setSummary(sumRes);
      onCountChange?.(sumRes?.totalReviews ?? 0);
      setReviews(Array.isArray(revRes?.items) ? revRes.items : []);
      setTotalItems(revRes?.totalItems ?? 0);
      setTotalPages(revRes?.totalPages ?? 0);
    } catch (err) {
      if (request === latestLoad.current) {
        setError(getInteractionErrorMessage(err, t("Không thể tải đánh giá sự kiện.")));
      }
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [t, event.id, hasMediaOnly, onCountChange, page, pageSize, ratingFilter, sortBy, getFocusId, markFocusUnavailable, syncResolvedPage]);

  const loadEligibility = useCallback(async () => {
    if (!isAuthenticated) {
      setEligibility(null);
      setExistingMyReview(null);
      return;
    }
    try {
      const el = await interactionApi.getEventReviewEligibility(event.id);
      setEligibility(el);
      if (el?.existingReviewId) {
        const myPage = await interactionApi.getMyReviews(0, 50);
        const found = myPage?.items?.find((item) => item.id === el.existingReviewId) ?? null;
        setExistingMyReview(found);
      } else {
        setExistingMyReview(null);
      }
    } catch {
      setEligibility(null);
    }
  }, [event.id, isAuthenticated]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    void Promise.resolve().then(() => loadData());
  }, [loadData, consumeSkipNextLoad, page]);

  useEffect(() => {
    void Promise.resolve().then(() => loadEligibility());
  }, [loadEligibility]);

  const handleToggleHelpful = async (review: PublicReviewItem) => {
    if (!isAuthenticated) {
      sessionStorage.setItem("haloticket_auth_redirect", location.pathname + location.search);
      navigate(PATHS.LOGIN);
      return;
    }
    if (helpfulBusyId) return;
    setHelpfulBusyId(review.id);
    try {
      const updated = review.viewerMarkedHelpful
        ? await interactionApi.unmarkReviewHelpful(review.id)
        : await interactionApi.markReviewHelpful(review.id);
      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id
            ? {
                ...item,
                helpfulCount: updated.helpfulCount,
                viewerMarkedHelpful: updated.helpful,
              }
            : item,
        ),
      );
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể cập nhật lượt hữu ích.")));
    } finally {
      setHelpfulBusyId(null);
    }
  };

  const canWriteNew = Boolean(eligibility?.eligible && !eligibility.existingReviewId);
  const canEditExisting = Boolean(eligibility?.existingReviewId && eligibility.canEdit && existingMyReview);
  const compactEmpty = !loading && !error && (summary?.totalReviews ?? 0) === 0 && isUpcoming;

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold app-text-main flex items-center gap-2 tracking-tight">
            <FaStar className="w-5 h-5 text-amber-400" />
            <span>{t("Đánh giá & nhận xét")}</span>
          </h2>
          <p className="text-xs sm:text-sm app-text-muted mt-0.5">
            {t("Bạn có thể đánh giá sau khi đã check-in và suất tham dự kết thúc.")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {canWriteNew && (
            <button
              type="button"
              onClick={() => setReviewModalMode("create")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
            >
              <FaStar className="w-3.5 h-3.5" />
              <span>{t("Viết đánh giá")}</span>
            </button>
          )}
          {canEditExisting && (
            <button
              type="button"
              onClick={() => setReviewModalMode("edit")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <FiEdit2 className="w-3.5 h-3.5" />
              <span>{t("Chỉnh sửa đánh giá của bạn")}</span>
            </button>
          )}
        </div>
      </div>

      {compactEmpty ? (
        <div className="rounded-2xl border app-border app-bg-card px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold app-text-main">{t("Chưa có đánh giá")}</p>
            <p className="text-xs app-text-muted mt-0.5">
              {t("Đánh giá từ người tham dự sẽ hiển thị sau khi sự kiện hoặc suất diễn kết thúc.")}
            </p>
          </div>
        </div>
      ) : (
        <>
          <ReviewSummaryPanel
            summary={summary}
            activeRating={ratingFilter}
            onSelectRating={(next) => {
              setRatingFilter(next);
              setPage(0);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRatingFilter(null);
                  setPage(0);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  ratingFilter === null
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {t("Tất cả")}
              </button>
              {[5, 4, 3, 2, 1].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => {
                    setRatingFilter(ratingFilter === star ? null : star);
                    setPage(0);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    ratingFilter === star
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {star} ★
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setHasMediaOnly((prev) => !prev);
                  setPage(0);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  hasMediaOnly
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <FiCamera className="w-3.5 h-3.5" />
                <span>{t("Có hình ảnh")}</span>
              </button>
            </div>

            <select
              aria-label={t("Sắp xếp đánh giá")}
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(0);
              }}
              className="rounded-xl border app-border app-bg-card px-3 py-1.5 text-xs font-bold app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="newest">{t("Mới nhất")}</option>
              <option value="helpful">{t("Hữu ích nhất")}</option>
              <option value="highest">{t("Sao cao nhất")}</option>
              <option value="lowest">{t("Sao thấp nhất")}</option>
            </select>
          </div>

          {focusUnavailable ? (
            <div
              role="status"
              className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted"
            >
              {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
            </div>
          ) : reviewHighlight.notFound && (
            <div
              role="status"
              className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted"
            >
              {t("Đánh giá được liên kết hiện không hiển thị ở trang này hoặc đã bị ẩn/xóa.")}
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border app-border app-bg-card p-8 text-center text-xs app-text-muted">
              {t("Đang tải đánh giá...")}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-5 text-center space-y-2">
              <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-3.5 py-1.5 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                {t("Thử lại")}
              </button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border app-border app-bg-card p-6 text-center text-xs sm:text-sm app-text-muted">
              {t("Không có đánh giá nào khớp bộ lọc hiện tại.")}
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  highlighted={!targetReplyId && reviewHighlight.isHighlighted(review.id)}
                  highlightedReplyId={targetReplyId && reviewHighlight.isHighlighted(targetReplyId) ? targetReplyId : null}
                  helpfulBusy={helpfulBusyId === review.id}
                  onToggleHelpful={(item) => void handleToggleHelpful(item)}
                  onReport={(targetType, targetId, preview) => {
                    if (!isAuthenticated) {
                      sessionStorage.setItem(
                        "haloticket_auth_redirect",
                        location.pathname + location.search,
                      );
                      navigate(PATHS.LOGIN);
                      return;
                    }
                    setReportTarget({ targetType, targetId, preview });
                  }}
                />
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
        </>
      )}

      {reviewModalMode && (
        <ReviewModal
          open
          mode={reviewModalMode}
          target={{
            eventId: event.id,
            eventTitle: event.title,
            eventThumbnail: event.posterImage,
            organizerName: event.organizer?.name,
            attendanceVerified: eligibility?.attendanceVerified ?? true,
          }}
          initialReview={reviewModalMode === "edit" ? existingMyReview : null}
          onClose={() => setReviewModalMode(null)}
          onSaved={() => {
            setPage(0);
            void loadData();
            void loadEligibility();
          }}
        />
      )}

      {reportTarget && (
        <ReportModal
          open
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetPreview={reportTarget.preview}
          onClose={() => setReportTarget(null)}
        />
      )}
    </section>
  );
};

export default EventReviewsSection;
