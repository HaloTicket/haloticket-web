import { useTranslation } from "react-i18next";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiFlag,
  FiThumbsUp,
  FiX,
} from "react-icons/fi";
import { PATHS } from "@/routes/paths";
import type { PublicReviewItem, ReportTargetType } from "@/types/interaction";
import { StarRating } from "./StarRating";
import { formatInteractionDate } from "./interactionHelpers";

interface ReviewCardProps {
  review: PublicReviewItem;
  showEventLink?: boolean;
  onToggleHelpful?: (review: PublicReviewItem) => void;
  helpfulBusy?: boolean;
  onReport?: (targetType: ReportTargetType, targetId: string, preview?: string) => void;
  highlighted?: boolean;
  highlightedReplyId?: string | null;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  review,
  showEventLink = false,
  onToggleHelpful,
  helpfulBusy = false,
  onReport,
  highlighted = false,
  highlightedReplyId = null,
}) => {
  const { t, i18n } = useTranslation();
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const mediaList = Array.isArray(review.media)
    ? review.media.filter((m) => Boolean(m.url || m.objectKey))
    : [];

  useEffect(() => {
    if (lightboxIdx === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && mediaList.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + mediaList.length) % mediaList.length,
        );
      } else if (e.key === "ArrowRight" && mediaList.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % mediaList.length));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [lightboxIdx, mediaList.length]);

  const reviewerInitial = (review.reviewerName?.[0] || "K").toUpperCase();
  const reply = review.reply && review.reply.status === "PUBLISHED" ? review.reply : null;

  return (
    <article
      id={`review-${review.id}`}
      data-highlighted={highlighted ? "true" : undefined}
      className={`rounded-2xl border app-border app-bg-card p-5 shadow-xs space-y-4 transition-colors ${
        highlighted ? "ring-2 ring-blue-500 bg-blue-50/50 dark:bg-blue-950/30" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {review.reviewerAvatar ? (
            <img
              src={review.reviewerAvatar}
              alt={review.reviewerName}
              className="w-10 h-10 rounded-full object-cover border app-border shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
              {reviewerInitial}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sm app-text-main truncate">
                {review.reviewerName || t("Khách hàng HaloTicket")}
              </span>
              {review.attendanceVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                  <FiCheckCircle className="w-3 h-3 shrink-0" />
                  {t("Đã tham gia sự kiện")}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs app-text-muted">
              <StarRating value={review.rating} size="sm" />
              <span>{formatInteractionDate(review.createdAt, i18n?.language)}</span>
            </div>
          </div>
        </div>

        {showEventLink && review.eventTitle && (
          <Link
            to={PATHS.EVENT_DETAIL(review.eventId)}
            className="text-xs font-semibold px-3 py-1 rounded-full border app-border bg-slate-50 dark:bg-slate-800/70 app-text-sub hover:text-blue-600 dark:hover:text-blue-400 transition-colors max-w-full truncate"
          >
            {t("Sự kiện:")}{" "}{review.eventTitle}
          </Link>
        )}
      </div>

      {review.content && (
        <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
          {review.content}
        </p>
      )}

      {mediaList.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {mediaList.map((item, idx) => {
            const src = item.url || item.objectKey;
            return (
              <button
                key={`${item.objectKey}-${idx}`}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="w-20 h-20 rounded-xl overflow-hidden border app-border hover:opacity-90 transition-opacity cursor-pointer bg-slate-100 dark:bg-slate-800"
                aria-label={t("Xem ảnh đánh giá {{number}}", { number: idx + 1 })}
              >
                <img src={src} alt={t("Ảnh đánh giá {{number}}", { number: idx + 1 })} className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          disabled={helpfulBusy || !onToggleHelpful}
          onClick={() => onToggleHelpful?.(review)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
            review.viewerMarkedHelpful
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
              : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <FiThumbsUp className="w-3.5 h-3.5" />
          <span>{t("Hữu ích")}</span>
          <span className="tabular-nums">({review.helpfulCount})</span>
        </button>

        {onReport && (
          <button
            type="button"
            onClick={() => onReport("REVIEW", review.id, review.content || `${review.rating}★`)}
            className="inline-flex items-center gap-1 text-xs font-semibold app-text-muted hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            <FiFlag className="w-3.5 h-3.5" />
            <span>{t("Báo cáo")}</span>
          </button>
        )}
      </div>

      {reply && (
        <div
          id={`reply-${reply.id}`}
          data-highlighted={highlightedReplyId === reply.id ? "true" : undefined}
          className={`rounded-xl border-l-4 border-l-blue-600 border app-border bg-blue-50/50 dark:bg-blue-950/25 p-4 space-y-2 transition-colors ${
            highlightedReplyId === reply.id ? "ring-2 ring-blue-500" : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {reply.organizerLogo && (
                <img
                  src={reply.organizerLogo}
                  alt={reply.organizerName}
                  className="w-6 h-6 rounded-lg object-cover border app-border shrink-0"
                />
              )}
              <span className="text-xs sm:text-sm font-extrabold app-text-main truncate">
                {reply.organizerName}
              </span>
              {reply.organizerVerified && (
                <FiCheckCircle
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  title={t("Ban tổ chức đã xác minh")}
                />
              )}
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                {t("Phản hồi chính thức từ Ban tổ chức")}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] app-text-muted">
                {formatInteractionDate(reply.createdAt, i18n?.language)}
              </span>
              {onReport && (
                <button
                  type="button"
                  onClick={() => onReport("REVIEW_REPLY", reply.id, reply.content)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold app-text-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <FiFlag className="w-3 h-3" />
                  <span>{t("Báo cáo")}</span>
                </button>
              )}
            </div>
          </div>
          <p className="text-xs sm:text-sm app-text-main leading-relaxed whitespace-pre-line">
            {reply.content}
          </p>
        </div>
      )}

      <Dialog.Root
        open={lightboxIdx !== null}
        onOpenChange={(open) => !open && setLightboxIdx(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs" />
          <Dialog.Content className="fixed inset-4 z-50 flex items-center justify-center focus:outline-none">
            <Dialog.Title className="sr-only">{t("Xem ảnh đánh giá")}</Dialog.Title>
            <Dialog.Description className="sr-only">{t("Ảnh đính kèm đánh giá")}</Dialog.Description>
            {lightboxIdx !== null && mediaList[lightboxIdx] && (
              <div className="relative max-w-4xl max-h-[88vh] flex items-center justify-center">
                <img
                  src={mediaList[lightboxIdx].url || mediaList[lightboxIdx].objectKey}
                  alt={t("Ảnh {{number}}", { number: lightboxIdx + 1 })}
                  className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
                />
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label={t("Đóng")}
                  className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-lg hover:bg-slate-800 cursor-pointer"
                >
                  <FiX className="w-5 h-5" />
                </button>
                {mediaList.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx((lightboxIdx - 1 + mediaList.length) % mediaList.length)
                      }
                      aria-label={t("Ảnh trước")}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                    >
                      <FiChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxIdx((lightboxIdx + 1) % mediaList.length)}
                      aria-label={t("Ảnh tiếp theo")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                    >
                      <FiChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </article>
  );
};

export default ReviewCard;
