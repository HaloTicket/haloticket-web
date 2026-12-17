import { useTranslation } from "react-i18next";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FiChevronLeft, FiChevronRight, FiPlay } from "react-icons/fi";
import { eventApi } from "@/services/eventApi";
import type { Banner } from "@/types/adminConfig";

/** Một banner trong dải băng chuyền: mã, tiêu đề, ảnh, liên kết, nhãn và phụ đề. */
interface HeroBannerItem {
  id: string;
  title: string;
  image?: string;
  link: string;
  badge?: string;
  subtitle?: string;
}

/** Props của băng chuyền: danh sách banner tùy chỉnh do quản trị cấu hình. */
interface HeroCarouselProps {
  customBanners?: Banner[];
}

/** Băng chuyền banner trang chủ, hiện hai banner cạnh nhau và tự chuyển sau 4,5 giây; dùng banner quản trị đang hoạt động, nếu không có thì lấy từ danh sách sự kiện. */
export const HeroCarousel: React.FC<HeroCarouselProps> = ({ customBanners }) => {
  const { t: translate } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [eventSlides, setEventSlides] = useState<HeroBannerItem[]>([]);

  const hasCustomConfig = Boolean(customBanners && customBanners.length > 0);
  const activeCustomBanners = useMemo(
    () => (customBanners ?? []).filter((b) => b.active),
    [customBanners],
  );
  const needsAutoEvents = !hasCustomConfig || activeCustomBanners.some((b) => b.sourceType === "auto_events");

  useEffect(() => {
    if (!needsAutoEvents) return;
    let active = true;
    eventApi.getAllEvents().then((data) => {
      if (!active || !Array.isArray(data) || data.length === 0) return;
      setEventSlides(data.map((ev) => ({
        id: ev.id,
        title: ev.title,
        image: ev.bannerUrl || ev.thumbnailUrl || ev.image || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1200&q=80",
        link: `/events/${ev.id}`,
        badge: ev.categoryName || "Sự kiện nổi bật",
      })));
    }).catch(() => {});
    return () => { active = false; };
  }, [needsAutoEvents]);

  const banners = useMemo<HeroBannerItem[]>(() => {
    if (!hasCustomConfig) return eventSlides;
    if (activeCustomBanners.length === 0) return [];
    const merged: HeroBannerItem[] = [];
    let insertedAuto = false;
    for (const b of activeCustomBanners) {
      if (b.sourceType === "auto_events") {
        if (!insertedAuto) {
          merged.push(...eventSlides.slice(0, 5).map((item) => ({ ...item, id: `auto-${item.id}` })));
          insertedAuto = true;
        }
      } else {
        merged.push({
          id: b.id,
          title: b.title,
          image: b.imageUrl || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1200&q=80",
          link: b.linkUrl || "#",
          badge: "Quảng cáo",
        });
      }
    }
    return merged;
  }, [hasCustomConfig, activeCustomBanners, eventSlides]);

  useEffect(() => {
    if (!banners || banners.length === 0) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev === banners.length - 1 ? 0 : prev + 1));
    }, 4500);
    return () => clearInterval(timer);
  }, [banners]);

  /** Chuyển sang cặp banner kế tiếp, quay vòng về đầu khi hết. */
  const nextBanner = () => {
    if (!banners || banners.length === 0) return;
    setActiveIndex((prev) => (prev === banners.length - 1 ? 0 : prev + 1));
  };

  /** Chuyển về cặp banner trước, quay vòng về cuối khi ở đầu. */
  const prevBanner = () => {
    if (!banners || banners.length === 0) return;
    setActiveIndex((prev) => (prev === 0 ? banners.length - 1 : prev - 1));
  };

  if (!banners || banners.length === 0) return null;

  const currentBanner1 = banners[activeIndex % banners.length];
  const currentBanner2 = banners[(activeIndex + 1) % banners.length];

  return (
    <div data-customer-hero="" className="relative mb-8 group">
      {/* Hai banner cạnh nhau */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        {[currentBanner1, currentBanner2].map((banner, index) => (
          <div
            key={`${banner.id}-${index}`}
            className={`relative aspect-[16/9] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl group/item ${index === 1 ? 'hidden md:block' : ''}`}
          >
            <img
              src={banner.image}
              alt={banner.title}
              className="w-full h-full object-cover group-hover/item:scale-105 transition-transform duration-700 brightness-90"
            />
            {/* Lớp phủ gradient */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent flex flex-col justify-end p-5 md:p-6">
              {banner.badge && (
                <span className="self-start px-2.5 py-0.5 bg-blue-600 dark:bg-blue-500 text-white text-[10px] font-extrabold rounded-md mb-2 shadow-md">
                  {translate(banner.badge)}
                </span>
              )}
              <h3 className="text-lg md:text-xl font-extrabold text-white mb-3 line-clamp-2 leading-tight">
                {banner.title}
              </h3>

                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={banner.link}
                    className="px-3 md:px-4 py-1.5 gradient-btn text-white text-[10px] md:text-xs font-bold rounded-lg transition-all shadow-md active:scale-95 whitespace-nowrap"
                  >
                    {translate("Xem chi tiết")}
                  </Link>
                  <div className="w-7 h-7 md:w-8 md:h-8 shrink-0 rounded-full bg-slate-950/60 flex items-center justify-center text-white backdrop-blur-md">
                  <FiPlay className="w-3.5 h-3.5 fill-current ml-0.5" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Mũi tên điều hướng */}
      <button
        type="button"
        onClick={prevBanner}
        className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/70 hover:bg-brand-600 text-white backdrop-blur-md flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 shadow-lg"
      >
        <FiChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={nextBanner}
        className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/70 hover:bg-brand-600 text-white backdrop-blur-md flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 shadow-lg"
      >
        <FiChevronRight className="w-5 h-5" />
      </button>

      {/* Chấm chỉ báo slide */}
      <div className="flex items-center justify-center gap-2 mt-4">
        {banners.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className={`transition-all duration-300 rounded-full ${idx === activeIndex
                ? "w-6 h-2 bg-brand-500 shadow-md shadow-brand-500/50"
                : "w-2 h-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-500"
              }`}
          />
        ))}
      </div>
    </div>
  );
};

export default HeroCarousel;
