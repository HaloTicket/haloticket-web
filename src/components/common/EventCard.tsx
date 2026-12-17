import { useTranslation } from "react-i18next";
import React from "react";
import { Link } from "react-router-dom";
import { FiCalendar, FiMapPin } from "react-icons/fi";
import { LuTicket } from "react-icons/lu";
import { PATHS } from "@/routes/paths";
import type { EventItem } from "@/mock/eventData";
import type { EventApiData } from "@/types";
import { formatCurrency, formatDate, formatLegacyVietnameseDate, parseVndAmount } from "@/utils/formatters";
import { getTicketsMinPrice, toDate } from "@/features/events/eventSearchFilters";
import { Badge } from "./Badge";

/** Dữ liệu sự kiện cho thẻ, ghép từ dữ liệu mock cũ và dữ liệu API nên mọi trường đều tùy chọn. */
export type EventCardData = Partial<EventItem> & Partial<EventApiData> & {
  resaleCount?: number;
  minResalePrice?: number;
};

/** Props của thẻ sự kiện: dữ liệu sự kiện, kiểu hiển thị và lớp CSS thêm. */
interface EventCardProps {
  event: EventCardData | null | undefined;
  variant?: "standard" | "compact" | "ranked" | "poster" | "resale";
  className?: string;
}

/**
 * Thẻ sự kiện dạng liên kết tới `/events/{id}`: ảnh, huy hiệu (vé bán lại, HOT, danh mục), tiêu đề, giá thấp nhất,
 * ngày và địa điểm. Trả về `null` khi không có sự kiện; kiểu `poster` dùng ảnh dọc 3:4.
 */
export const EventCard: React.FC<EventCardProps> = ({
  event,
  variant = "standard",
  className = ""
}) => {
  const { t: translate } = useTranslation();
  if (!event) return null;

  const isPoster = variant === "poster";
  const isResale = variant === "resale";
  
  // giá thấp nhất so trong mọi hạng vé (bỏ vé HIDDEN), kể cả vé trong từng suất
  const computedMinPrice = getTicketsMinPrice(event as Record<string, unknown>);

  const rawPrice = isResale ? event.minResalePrice : computedMinPrice ?? event.minPrice ?? event.price;
  const numericPrice = parseVndAmount(rawPrice);
  const displayPrice = numericPrice !== undefined
    ? numericPrice > 0
      ? translate("Từ {{price}}", { price: formatCurrency(numericPrice) })
      : translate("Miễn phí")
    : rawPrice ? String(rawPrice) : translate("Chưa mở bán");
  const displayDate = event.startTime
    ? formatDate(event.startTime)
    : event.date ? formatLegacyVietnameseDate(event.date) ?? translate(event.date) : translate("Sắp diễn ra");

  // trạng thái bán suy từ dữ liệu có sẵn trong danh sách; thiếu dữ liệu thì không hiện nhãn (không đoán)
  const now = new Date();
  const saleStart = toDate((event as Record<string, unknown>).saleStartTime);
  const saleStatusBadge: { label: string; variant: "warning" | "danger" } | null = (event as Record<string, unknown>).isSoldOut
    ? { label: translate("Hết vé"), variant: "danger" }
    : saleStart && now < saleStart
    ? { label: translate("Sắp mở bán"), variant: "warning" }
    : null;

  const locationText = event.location || event.locationName || event.address || translate("Địa điểm chưa cập nhật");

  const date = (
    <div className="flex items-center gap-1.5 text-xs font-medium">
      <FiCalendar aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate" title={displayDate}>{displayDate}</span>
    </div>
  );
  const location = (
    <div className="flex items-center gap-1.5 text-xs font-medium">
      <FiMapPin aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate" title={locationText}>{locationText}</span>
    </div>
  );
  const cardStyle = isResale
    ? "home-resale-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
    : "app-bg-card border-slate-200/80 dark:border-slate-800/80 card-hover-zoom shadow-xs hover:shadow-lg hover:border-blue-500/40 transition-all duration-300";

  return (
    <Link
      to={isResale ? PATHS.RESALE_EVENT(String(event.id)) : PATHS.EVENT_DETAIL(String(event.id))}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border ${cardStyle} ${className}`}
    >
      <div className={`relative w-full shrink-0 overflow-hidden ${isPoster ? "aspect-[3/4]" : "aspect-video"} bg-slate-200 dark:bg-slate-800`}>
        <img
          src={event.image || event.bannerUrl || event.thumbnailUrl || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=80"}
          alt={isResale ? "" : event.title || translate("Sự kiện")}
          className={`h-full w-full object-cover ${isResale ? "home-resale-cover" : "group-hover:scale-105 transition-transform duration-500"}`}
          loading="lazy"
          width={320}
          height={isPoster ? 427 : 180}
        />
        {!isResale && (
          <>
            <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5">
              {event.isResale && <Badge variant="resale">{translate("VÉ BÁN LẠI")}</Badge>}
              {saleStatusBadge && <Badge variant={saleStatusBadge.variant}>{saleStatusBadge.label}</Badge>}
              {event.isHot && !saleStatusBadge && <Badge variant="danger">{translate("HOT")}</Badge>}
              {(event.category || event.categoryName) && (
                <Badge variant="dark">{translate(String(event.category || event.categoryName))}</Badge>
              )}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          </>
        )}
      </div>

      <div className={`flex grow flex-col ${isResale ? "home-resale-card-body p-3" : "p-3.5"}`}>
        <h4 className="app-text-main mb-2 min-h-[2.6rem] line-clamp-2 text-sm font-extrabold leading-snug transition-colors group-hover:text-blue-600 md:text-base dark:group-hover:text-blue-400">
          {event.title}
        </h4>
        {isResale ? (
          <>
            <div className="home-resale-muted mb-2 space-y-1">
              {location}
              {date}
            </div>
            <div className="home-resale-card-footer mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2">
              <span className="app-text-brand text-sm font-extrabold md:text-base">{displayPrice}</span>
              <span className="home-resale-quantity inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold">
                <LuTicket aria-hidden className="size-3.5 app-text-brand" />
                {translate("{{quantity}} vé", { quantity: event.resaleCount })}
              </span>
            </div>
          </>
        ) : (
          <div className="app-text-muted mt-auto space-y-1.5 border-t border-slate-200/50 pt-2 dark:border-slate-800/50">
            <div className="text-sm font-extrabold text-blue-600 md:text-base dark:text-blue-400">{displayPrice}</div>
            {date}
            {location}
          </div>
        )}
      </div>
    </Link>
  );
};

export default EventCard;
