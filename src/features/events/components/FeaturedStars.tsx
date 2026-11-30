import { useTranslation } from "react-i18next";
import React, { useRef, useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { FiStar, FiCheck, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { eventApi } from "@/services/eventApi";
import type { EventApiData } from "@/services/eventApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { PATHS } from "@/routes/paths";
import type { CreatorDirectoryItem } from "@/types/interaction";

type ListedOrganizer = { id?: string; slug?: string; name?: string; avatar?: string; coverImage?: string; verificationStatus?: string };

function eventProfiles(events: EventApiData[]) {
  const profiles = new Map<string, CreatorDirectoryItem>();
  for (const event of events) {
    const organizer = event.organizer as ListedOrganizer | undefined;
    if (!organizer?.id || !organizer.name || profiles.has(organizer.id)) continue;
    const avatar = organizer.avatar?.includes("photo-1507003211169-0a1dd7228f2d") ? null : organizer.avatar;
    profiles.set(organizer.id, {
      id: organizer.id, slug: organizer.slug, name: organizer.name,
      logo: avatar, coverImage: organizer.coverImage, verificationStatus: organizer.verificationStatus,
    });
  }
  return [...profiles.values()];
}

/** Props của khu vực ngôi sao nổi bật: tiêu đề, số lượng tối đa và danh sách sự kiện (nếu không truyền thì tự tải từ API). */
interface FeaturedStarsProps {
  title?: string;
  limit?: number;
  events?: EventApiData[];
  directory?: boolean;
}

/** Khu vực ban tổ chức nổi bật: gom sự kiện theo ban tổ chức, xếp theo điểm phổ biến (lượt xem) và số sự kiện, hiển thị dưới dạng dải thẻ cuộn ngang. */
export const FeaturedStars: React.FC<FeaturedStarsProps> = ({ title, limit = 10, events, directory = false }) => {
  const { t: translate } = useTranslation();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);
  const [profiles, setProfiles] = useState<CreatorDirectoryItem[] | null>(null);
  const [fallbackEvents, setFallbackEvents] = useState<EventApiData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    organizerProfileApi.getDirectory()
      .then((items) => { if (active) setProfiles(items); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (loading || profiles !== null || events) return;
    let active = true;
    void eventApi.getAllEvents().then((items) => { if (active) setFallbackEvents(items); });
    return () => { active = false; };
  }, [loading, profiles, events]);

  const stars = useMemo(() => {
    const scores = new Map<string, number>();
    for (const event of events ?? fallbackEvents) {
      const organizer = event.organizer as ListedOrganizer | undefined;
      if (!organizer?.id) continue;
      const views = Number(event.pageViews) || 0;
      scores.set(organizer.id, (scores.get(organizer.id) ?? 0) + views + 10);
    }
    const items = profiles ?? eventProfiles(events ?? fallbackEvents);
    return directory ? items : [...items]
      .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0))
      .slice(0, limit);
  }, [directory, events, fallbackEvents, limit, profiles]);

  /** Cập nhật việc hiện hay ẩn nút cuộn trái và phải theo vị trí cuộn hiện tại. */
  const checkScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setShowLeft(scrollLeft > 10);
      setShowRight(scrollLeft + clientWidth < scrollWidth - 10);
    }
  };

  useEffect(() => {
    const region = scrollContainerRef.current;
    checkScroll();
    if (!region || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(checkScroll);
    observer.observe(region);
    return () => observer.disconnect();
  }, [stars]);

  /** Cuộn dải thẻ sang trái 300 điểm ảnh. */
  const scrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -300, behavior: "smooth" });
    }
  };

  /** Cuộn dải thẻ sang phải 300 điểm ảnh. */
  const scrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 300, behavior: "smooth" });
    }
  };

  if (!directory && stars.length === 0) return null;

  return (
    <div className="relative mb-12 py-7 px-4 md:px-6 rounded-3xl bg-[#121418] border border-slate-800/90 overflow-hidden shadow-2xl">
      {/* Họa tiết sóng SVG làm nền */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-90 z-0">
        <svg
          className="w-full h-full object-cover"
          viewBox="0 0 1400 300"
          preserveAspectRatio="none"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M-100 150 C 250 -40, 600 340, 1000 40 C 1200 -20, 1350 240, 1500 90"
            stroke="url(#star-wave-grad-1)"
            strokeWidth="8"
            filter="url(#star-glow-heavy)"
          />
          <path
            d="M-100 70 C 350 300, 750 -10, 1150 270 C 1300 310, 1420 90, 1500 160"
            stroke="url(#star-wave-grad-2)"
            strokeWidth="5"
            filter="url(#star-glow-heavy)"
          />
          <path
            d="M-100 220 C 380 20, 780 300, 1180 50 C 1320 -10, 1420 180, 1500 230"
            stroke="url(#star-wave-grad-3)"
            strokeWidth="3.5"
            filter="url(#star-glow-light)"
          />
          <path
            d="M-100 150 C 250 -40, 600 340, 1000 40 C 1200 -20, 1350 240, 1500 90"
            stroke="#FFFFFF"
            strokeWidth="2"
            opacity="0.9"
          />
          <defs>
            <linearGradient id="star-wave-grad-1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.9" />
              <stop offset="35%" stopColor="#06B6D4" stopOpacity="1" />
              <stop offset="70%" stopColor="#10B981" stopOpacity="1" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="star-wave-grad-2" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#06B6D4" stopOpacity="1" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="star-wave-grad-3" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#06B6D4" stopOpacity="1" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.8" />
            </linearGradient>
            <filter id="star-glow-heavy" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="10" result="blur1" />
              <feGaussianBlur stdDeviation="4" result="blur2" />
              <feMerge>
                <feMergeNode in="blur1" />
                <feMergeNode in="blur2" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="star-glow-light" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
        </svg>
      </div>

      {/* Các quầng sáng phát tán */}
      <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-96 h-96 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none z-0" />
      <div className="absolute top-1/2 right-1/4 -translate-y-1/2 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none z-0" />

      {/* Tiêu đề khu vực */}
      <div className="relative z-10 flex items-center justify-between mb-5 px-1">
        <h2 className="text-xl md:text-2xl font-extrabold text-white flex items-center gap-2 tracking-tight">
          <FiStar className="w-5 h-5 text-amber-400 fill-amber-400" />
          <span>{translate(title || (directory ? "Nghệ sĩ và Ban tổ chức" : "Nghệ sĩ nổi bật"))}</span>
        </h2>
        {!directory && <Link
          to={PATHS.ARTISTS}
          className="text-xs md:text-sm font-semibold text-slate-300 hover:text-cyan-400 flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>{translate("Xem thêm")}</span>
          <FiChevronRight className="w-4 h-4" />
        </Link>}
      </div>

      {directory && stars.length === 0 && (
        <p className="relative px-1 py-5 text-sm text-slate-300">{loading ? "Đang tải hồ sơ…" : "Chưa có hồ sơ hiển thị."}</p>
      )}
      {/* Danh sách hồ sơ */}
      <div className="relative z-10 group">
        {/* Nút mũi tên trái (chỉ hiện khi đã cuộn sang phải) */}
        {!directory && showLeft && (
          <button
            type="button"
            onClick={scrollLeft}
            className="absolute -left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-900/90 text-white border border-slate-700 shadow-xl backdrop-blur-md flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 hover:bg-cyan-500 hover:scale-110 cursor-pointer"
            aria-label={translate("Cuộn sang trái")}
          >
            <FiChevronLeft className="w-5 h-5" />
          </button>
        )}

        {/* Vùng chứa cuộn */}
        <div
          ref={scrollContainerRef}
          onScroll={checkScroll}
          className={directory
            ? "grid grid-cols-2 justify-items-center gap-3.5 pb-3 pt-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
            : "flex items-center gap-3.5 md:gap-4 overflow-x-auto pb-3 pt-1 no-scrollbar scroll-smooth"}
        >
          {stars.map((star) => (
            <Link
              key={star.id}
              to={star.profileKind === "ARTIST" ? PATHS.ARTIST_PROFILE(star.slug || star.id) : PATHS.ORGANIZER_PROFILE(star.slug || star.id)}
              title={star.name}
              className="group/card flex flex-col items-center justify-between shrink-0 w-36 max-w-full md:w-40 h-48 md:h-52 bg-slate-900/80 border border-emerald-500/40 hover:border-cyan-400 rounded-2xl p-3.5 transition-all duration-300 hover:scale-105 hover:shadow-xl hover:shadow-cyan-500/20 cursor-pointer backdrop-blur-md"
            >
              <div className="relative my-auto">
                <div className="w-24 h-24 md:w-28 md:h-28 rounded-full overflow-hidden p-0.5 border-2 border-emerald-400 group-hover/card:border-cyan-300 shadow-lg shadow-emerald-500/25 group-hover/card:shadow-cyan-400/40 transition-all duration-300 bg-slate-950">
                  <div className="relative grid h-full w-full place-items-center overflow-hidden rounded-full text-2xl font-black text-cyan-100">
                    {star.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}
                    {(star.logo || star.coverImage) && (
                      <img key={star.logo || star.coverImage} src={star.logo || star.coverImage || undefined} alt="" loading="lazy"
                        onError={(e) => { e.currentTarget.hidden = true; }}
                        className="absolute inset-0 h-full w-full bg-slate-900 object-cover" />
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 w-full pt-1">
                <span className="text-xs md:text-sm font-extrabold text-white group-hover/card:text-cyan-300 transition-colors truncate text-center">
                  {translate(star.name)}
                </span>
                {star.verificationStatus === "VERIFIED" && (
                  <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center text-[10px] shrink-0 font-black shadow-xs">
                    <FiCheck className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium text-slate-300">
                {star.profileKind === "ARTIST" ? "Nghệ sĩ" : "Ban tổ chức"}
              </span>
            </Link>
          ))}
        </div>

        {/* Nút mũi tên phải (chỉ hiện khi còn mục bên phải) */}
        {!directory && showRight && (
          <button
            type="button"
            onClick={scrollRight}
            className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-900/90 text-white border border-slate-700 shadow-xl backdrop-blur-md flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 hover:bg-cyan-500 hover:scale-110 cursor-pointer"
            aria-label={translate("Cuộn sang phải")}
          >
            <FiChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};

export default FeaturedStars;
