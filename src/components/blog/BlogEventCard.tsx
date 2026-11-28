import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Calendar, MapPin, Ticket } from "lucide-react";
import type { BlogLinkedEvent } from "@/types/blog";
import { PATHS } from "@/routes/paths";

interface BlogEventCardProps {
  event: BlogLinkedEvent;
  variant?: "inline" | "sidebar" | "grid";
  className?: string;
}

/**
 * Thẻ sự kiện liên kết dùng trong nội dung bài viết (custom eventCard node), thanh bên và chân trang Blog.
 * Chỉ hiện nút "Mua vé" khi sự kiện đủ điều kiện mở bán; sự kiện đã kết thúc hoặc hết vé vẫn hiển thị nút "Xem sự kiện".
 */
export const BlogEventCard: React.FC<BlogEventCardProps> = ({
  event,
  variant = "grid",
  className = "",
}) => {
  const { t } = useTranslation();

  const targetHref = event.canBuyTickets
    ? PATHS.EVENT_DETAIL(event.id)
    : PATHS.EVENT_DETAIL(event.id);

  const ctaLabel =
    variant === "sidebar" && event.canBuyTickets
      ? t("Mua vé")
      : variant === "inline" && event.canBuyTickets
        ? t("Mua vé")
        : t("Xem sự kiện");

  const statusPill = event.isEnded
    ? { label: t("Đã kết thúc"), tone: "bg-slate-200 text-slate-700 dark:bg-zinc-700 dark:text-zinc-200" }
    : event.isSoldOut
      ? { label: t("Hết vé"), tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" }
      : event.isUpcomingSale
        ? { label: t("Sắp mở bán"), tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" }
        : event.canBuyTickets
          ? { label: t("Đang mở bán"), tone: "text-emerald-600 dark:text-emerald-400" }
          : null;

  if (variant === "sidebar") {
    return (
      <div
        className={`flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-700/70 bg-slate-50/70 dark:bg-zinc-900/60 p-2.5 transition-colors hover:border-brand-primary/50 ${className}`}
      >
        <Link
          to={targetHref}
          className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-zinc-800"
        >
          {event.image ? (
            <img
              src={event.image}
              alt={event.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
              <Ticket className="h-5 w-5" />
            </div>
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            to={targetHref}
            className="block truncate text-sm font-bold app-text-main hover:text-brand-primary transition-colors"
            title={event.title}
          >
            {event.title}
          </Link>

          <div className="mt-1 space-y-0.5 text-xs app-text-muted">
            {event.dateLabel && (
              <div className="flex items-center gap-1 truncate">
                <Calendar className="h-3 w-3 shrink-0" />
                <span className="truncate">{event.dateLabel}</span>
              </div>
            )}
            {event.locationLabel && (
              <div className="flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{event.locationLabel}</span>
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            {event.priceLabel ? (
              <span className="truncate text-xs font-bold app-text-brand">
                {event.priceLabel}
              </span>
            ) : (
              <span />
            )}
            <Link
              to={targetHref}
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-primary px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
            >
              {ctaLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <div
        className={`my-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 rounded-2xl border border-slate-200/90 dark:border-zinc-700/80 app-bg-card p-3.5 shadow-xs transition-all hover:border-brand-primary/50 hover:shadow-md ${className}`}
      >
        <Link
          to={targetHref}
          className="relative aspect-[16/9] sm:aspect-[16/10] sm:w-48 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-zinc-800"
        >
          {event.image ? (
            <img
              src={event.image}
              alt={event.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
              <Ticket className="h-7 w-7" />
            </div>
          )}
        </Link>

        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
          <div>
            <Link
              to={targetHref}
              className="block text-base font-extrabold app-text-main hover:text-brand-primary transition-colors line-clamp-2"
            >
              {event.title}
            </Link>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs app-text-muted">
              {event.dateLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>{event.dateLabel}</span>
                </span>
              )}
              {event.locationLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate max-w-[240px]">{event.locationLabel}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {event.priceLabel && (
                <span className="text-sm font-extrabold app-text-brand">
                  {event.priceLabel}
                </span>
              )}
              {statusPill && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${statusPill.tone}`}
                >
                  {event.canBuyTickets && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  )}
                  {statusPill.label}
                </span>
              )}
            </div>

            <Link
              to={targetHref}
              className="inline-flex items-center justify-center rounded-full bg-brand-primary px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
            >
              {ctaLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Biến thể thẻ ngang cho khu vực sự kiện liên quan ở chân trang danh sách Blog
  return (
    <div
      className={`group flex items-stretch gap-3.5 rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card p-3 shadow-xs transition-all hover:border-brand-primary/50 hover:shadow-md ${className}`}
    >
      <Link
        to={targetHref}
        className="relative w-32 sm:w-36 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-zinc-800 aspect-[4/3]"
      >
        {event.image ? (
          <img
            src={event.image}
            alt={event.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
            <Ticket className="h-6 w-6" />
          </div>
        )}
      </Link>

      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
        <div>
          <Link
            to={targetHref}
            className="block text-sm font-bold app-text-main hover:text-brand-primary transition-colors line-clamp-2 leading-snug"
          >
            {event.title}
          </Link>

          <div className="mt-1.5 space-y-1 text-xs app-text-muted">
            {event.dateLabel && (
              <div className="flex items-center gap-1.5 truncate">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{event.dateLabel}</span>
              </div>
            )}
            {event.locationLabel ? (
              <div className="flex items-center gap-1.5 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{event.locationLabel}</span>
              </div>
            ) : (
              statusPill && (
                <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusPill.tone}`}>
                  {event.canBuyTickets && (
                    <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  )}
                  <span>{statusPill.label}</span>
                </div>
              )
            )}
          </div>
        </div>

        <div>
          <Link
            to={targetHref}
            className="inline-flex items-center justify-center rounded-full bg-brand-primary px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default BlogEventCard;
