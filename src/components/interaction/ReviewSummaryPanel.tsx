import { useTranslation } from "react-i18next";
import React from "react";
import type { RatingSummaryDto } from "@/types/interaction";
import { StarRating } from "./StarRating";

interface ReviewSummaryPanelProps {
  summary: RatingSummaryDto | null;
  activeRating?: number | null;
  onSelectRating?: (rating: number | null) => void;
  subtitle?: string;
}

export const ReviewSummaryPanel: React.FC<ReviewSummaryPanelProps> = ({
  summary,
  activeRating = null,
  onSelectRating,
  subtitle,
}) => {
  const { t, i18n } = useTranslation();
  const totalReviews = summary?.totalReviews ?? 0;
  const averageRating = summary?.averageRating ?? null;
  const positiveRate = summary?.positiveRate ?? null;
  const distribution = summary?.distribution ?? { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };

  return (
    <div className="rounded-2xl border app-border app-bg-card p-5 sm:p-6 shadow-xs">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-4 flex flex-col items-start md:items-center md:text-center md:border-r md:pr-6 app-border">
          {totalReviews > 0 && averageRating !== null ? (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl sm:text-5xl font-black app-text-main tracking-tight">
                  {averageRating.toFixed(1)}
                </span>
                <span className="text-base font-bold app-text-muted">/ 5</span>
              </div>
              <StarRating value={averageRating} size="md" className="mt-2" />
              <p className="mt-2 text-xs sm:text-sm font-semibold app-text-sub">
                {totalReviews.toLocaleString(i18n?.language === "en" ? "en-US" : "vi-VN")}{" "}{t("đánh giá đã xác thực")}
              </p>
              {positiveRate !== null && (
                <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                  {positiveRate.toFixed(0)}{t("% tích cực (4–5★)")}
                </span>
              )}
            </>
          ) : (
            <>
              <div className="text-2xl font-extrabold app-text-main">{t("Chưa có đánh giá")}</div>
              <StarRating value={0} size="md" className="mt-2" />
              <p className="mt-2 text-xs app-text-muted">
                {t("Chưa có đánh giá nào từ người tham gia.")}
              </p>
            </>
          )}
          {subtitle && (
            <p className="mt-2 text-[11px] app-text-muted leading-relaxed">{subtitle}</p>
          )}
        </div>

        <div className="md:col-span-8 space-y-2.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = Number(distribution[String(star)] ?? 0);
            const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
            const isSelected = activeRating === star;

            return (
              <button
                key={star}
                type="button"
                disabled={!onSelectRating}
                onClick={() => onSelectRating?.(isSelected ? null : star)}
                className={`w-full flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                  onSelectRating ? "cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/70" : "cursor-default"
                } ${
                  isSelected
                    ? "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500/40"
                    : ""
                }`}
              >
                <span className="w-10 shrink-0 text-left font-bold app-text-main">
                  {star} ★
                </span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right font-semibold app-text-muted tabular-nums">
                  {count} ({pct}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ReviewSummaryPanel;
