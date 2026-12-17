import { useEffect, useMemo, useRef, useState } from "react";
import { FiArrowRight, FiCalendar, FiCheck, FiChevronDown, FiFilter, FiMapPin } from "react-icons/fi";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import NotificationModal from "@/components/common/NotificationModal";
import { PATHS } from "@/routes/paths";
import { eventApi } from "@/services/eventApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { marketplaceApi } from "@/services/marketplaceApi";
import type { TicketListing } from "@/types/marketplace";

/** Định dạng số tiền VND, không có phần thập phân. */
const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);

/** Định dạng ngày sự kiện theo ngôn ngữ hiện tại (vi-VN hoặc en-US); thiếu giá trị thì dùng {@code fallback}, không phải ngày hợp lệ thì giữ nguyên chuỗi. */
const formatEventDate = (val: unknown, locale: string, fallback: string) => {
  if (!val) return fallback;
  const d = new Date(String(val));
  if (isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat(locale.startsWith("vi") ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
};

/** Lấy giờ:phút của sự kiện; không tự gán giờ khi thiếu dữ liệu. */
const formatEventTime = (val?: unknown) => {
  if (!val) return "—";
  const d = new Date(String(val));
  if (isNaN(d.getTime())) return "—";
  const hours = String(d.getHours()).padStart(2, "0");
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${hours}:${mins}`;
};

/** Chọn màu chấm và chữ theo tên hạng vé (VVIP, VIP, thường/GA, lầu/ban công, còn lại dùng màu mặc định). */
const getTierColor = (tierName: string) => {
  const t = tierName.toUpperCase();
  if (t.includes("VVIP")) return { dot: "bg-emerald-400 shadow-emerald-400/80", text: "text-emerald-400" };
  if (t.includes("VIP")) return { dot: "bg-pink-500 shadow-pink-500/80", text: "text-pink-400" };
  if (t.includes("THƯỜNG") || t.includes("STANDARD") || t.includes("GA")) {
    return { dot: "bg-sky-400 shadow-sky-400/80", text: "text-sky-400" };
  }
  if (t.includes("LẦU") || t.includes("BALCONY")) {
    return { dot: "bg-amber-400 shadow-amber-400/80", text: "text-amber-400" };
  }
  return { dot: "bg-indigo-400 shadow-indigo-400/80", text: "text-indigo-400" };
};

/** Lấy mã vé của tin đăng; nếu chưa có thì suy ra mã dạng {@code RSL} + 9 chữ số từ id tin đăng. */
const getListingCode = (listing: TicketListing & { ticketCode?: string | null }) => {
  if (listing.ticketCode) return listing.ticketCode;
  const numOnly = String(listing.id).replace(/\D/g, "");
  return `RSL${(numOnly || "758250945").slice(-9).padEnd(9, "0")}`;
};

/** Trang danh sách vé bán lại của một sự kiện: tải sự kiện và các tin đăng, lọc theo suất diễn, sắp xếp theo giá và dẫn tới trang thanh toán (yêu cầu đăng nhập). */
export const ResaleEventDetail = () => {
  const { t, i18n } = useTranslation();
  const { eventId = "" } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<Record<string, unknown> | null>(null);
  const [listings, setListings] = useState<TicketListing[]>([]);
  const [sort, setSort] = useState("price-asc");
  const [selectedShow, setSelectedShow] = useState("");
  const [pendingShow, setPendingShow] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loginPrompt, setLoginPrompt] = useState<string | null>(null);
  const [showtimeOpen, setShowtimeOpen] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const showtimeMenuRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Đóng các menu chọn suất diễn và bộ lọc khi bấm chuột ra ngoài vùng của chúng. */
    const handleClickOutside = (event: MouseEvent) => {
      if (showtimeMenuRef.current && !showtimeMenuRef.current.contains(event.target as Node)) {
        setShowtimeOpen(false);
      }
      if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
        setShowFilterMenu(false);
      }
    };
    /** Đóng các menu khi nhấn Esc. */
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowtimeOpen(false);
        setShowFilterMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
    let active = true;
    async function loadListings() {
      const first = await marketplaceApi.getEventListings(eventId, 0, 100);
      const items = [...first.content];
      for (let page = 1; active && page < first.totalPages; page++) {
        const next = await marketplaceApi.getEventListings(eventId, page, 100);
        items.push(...next.content);
      }
      return items;
    }
    Promise.all([eventApi.getEventById(eventId), loadListings()])
      .then(([eventData, items]) => {
        if (!active) return;
        setEvent(eventData);
        setListings(items);
      })
      .catch(() => active && setError(t("Không thể tải danh sách vé bán lại.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [eventId, t]);

  const shows = useMemo(() => {
    const rows = Array.isArray(event?.showtimes) ? event.showtimes : [];
    return new Map(rows
      .filter((row): row is { id: string; startTime: string } =>
        !!row?.id && !!row.startTime && Number.isFinite(Date.parse(row.startTime)))
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))
      .map(row => [row.id, row.startTime]));
  }, [event]);
  const appliedShow = shows.has(selectedShow) ? selectedShow : "";
  const onlyShow = shows.size === 1 ? shows.keys().next().value : undefined;
  const showLabel = (id: string) => {
    const start = shows.get(id);
    return start ? `${formatEventTime(start)}, ${formatEventDate(start, i18n.language, "")}` : t("Tất cả suất diễn");
  };
  const sorted = useMemo(() => {
    const items = listings.filter(listing => !appliedShow ||
      listing.tickets?.some(ticket => ticket.showtimeId === appliedShow) ||
      (onlyShow === appliedShow && !listing.tickets?.some(ticket => ticket.showtimeId)));
    return items.sort((a, b) => sort === "price-desc" ? b.price - a.price : a.price - b.price);
  }, [listings, sort, appliedShow, onlyShow]);

  /** Mua một tin đăng: đã đăng nhập thì chuyển tới trang thanh toán vé bán lại, chưa thì mở hộp thoại yêu cầu đăng nhập. */
  const buy = (listing: TicketListing) => {
    const target = `/resale-ticket/${eventId}/ticket/${listing.id}`;
    if (!getKeycloakSession().isAuthenticated()) {
      setLoginPrompt(target);
      return;
    }
    navigate(target);
  };

  const eventTitle = String(event?.title ?? t("Sự kiện"));
  const venueName = String(event?.venueName ?? event?.locationName ?? t("Địa điểm đang cập nhật"));
  const address = String(event?.address ?? event?.location ?? "");
  const posterImage = String(event?.posterImage ?? event?.thumbnailUrl ?? event?.bannerUrl ?? "");
  const startTime = event?.startTime ? String(event.startTime) : undefined;
  const endTime = event?.endTime ? String(event.endTime) : undefined;

  const showtimeString = startTime
    ? `${formatEventTime(startTime)}${endTime ? ` - ${formatEventTime(endTime)}` : ""}, ${formatEventDate(startTime, i18n.language, t("Đang cập nhật"))}`
    : t("Đang cập nhật thời gian");

  return (
    <>
      <main className="min-h-[calc(100vh-220px)] bg-slate-50 dark:bg-slate-950 transition-colors">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <nav className="mb-5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/" className="hover:text-blue-600 transition-colors">
              {t("Trang chủ")}
            </Link>
            <span>/</span>
            <Link to="/resale-ticket" className="hover:text-blue-600 transition-colors">
              {t("Vé bán lại")}
            </Link>
            <span>/</span>
            <span className="max-w-xs truncate font-medium text-slate-700 dark:text-slate-200">
              {eventTitle}
            </span>
          </nav>

          {/* Ticket-stub Top Event Banner (Ảnh 2) */}
          <section
            aria-label={t("Thông tin sự kiện vé bán lại")}
            className="relative mb-8 overflow-hidden rounded-2xl md:rounded-3xl border app-border bg-slate-900 text-white shadow-xl"
          >
            <div className="relative grid grid-cols-1 md:grid-cols-10 min-h-[280px] md:h-[390px] lg:h-[430px] xl:h-[450px] md:min-h-0">
              {/* Left Ticket Stub Info (4 parts - 40%) */}
              <div className="flex flex-col justify-between p-6 sm:p-7 lg:p-8 xl:p-9 md:col-span-4 z-10">
                <div>
                  <span className="inline-flex items-center rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold tracking-wide text-white shadow-sm">
                    {t("Bán lại vé")}
                  </span>
                  <h1 className="mt-3.5 text-xl sm:text-2xl lg:text-3xl font-black leading-snug text-white line-clamp-3">
                    {eventTitle}
                  </h1>
                  {event && !event.isPrivate && (
                    <Link to={PATHS.EVENT_DETAIL(eventId)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-300 hover:text-white hover:underline">
                      {t("Xem thông tin sự kiện")} <FiArrowRight aria-hidden />
                    </Link>
                  )}
                </div>

                <div className="mt-5 space-y-3 text-xs sm:text-sm">
                  <div className="flex items-center gap-2.5 text-slate-200 font-medium">
                    <FiCalendar className="text-blue-400 shrink-0 text-base" />
                    <span className="line-clamp-1">{showtimeString}</span>
                  </div>
                  <div className="flex items-start gap-2.5 text-slate-200 font-medium">
                    <FiMapPin className="text-blue-400 shrink-0 text-base mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-white font-bold block truncate">{venueName}</span>
                      {address && (
                        <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed mt-0.5">{address}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Seam Cutouts & Perforation Line (Visible on desktop at exact 40% mark) */}
              <div
                className="hidden md:block absolute -top-5 left-[40%] -translate-x-1/2 w-10 h-10 rounded-full app-bg-page z-20 border-b app-border"
                aria-hidden="true"
              />
              <div
                className="hidden md:block absolute -bottom-5 left-[40%] -translate-x-1/2 w-10 h-10 rounded-full app-bg-page z-20 border-t app-border"
                aria-hidden="true"
              />
              <div
                className="hidden md:block absolute top-6 bottom-6 left-[40%] -translate-x-1/2 border-l-2 border-dashed app-border z-10"
                aria-hidden="true"
              />

              {/* Right Ticket Stub Poster Banner (6 parts - 60%) */}
              <div className="relative md:col-span-6 min-h-[220px] md:min-h-0 md:h-full bg-slate-900 overflow-hidden">
                {posterImage ? (
                  <img
                    src={posterImage}
                    alt={eventTitle}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-950 p-6 text-center text-slate-400 text-sm">
                    {eventTitle}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none md:bg-gradient-to-r md:from-black/30 md:via-transparent" />
              </div>
            </div>
          </section>

          {/* Title & Filter Header (Nền nổi bật nhẹ trên màu nền hiện có) */}
          <div className="mb-6 flex flex-col gap-4 rounded-2xl border app-border app-bg-card p-4 sm:px-6 sm:py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {t("Danh sách vé bán lại")}
              </h2>
            </div>

            <div className="relative flex flex-wrap items-center gap-3">
              <div ref={showtimeMenuRef} className="max-w-full">
                <button
                  type="button"
                  aria-label={t("Lọc theo suất diễn")}
                  aria-expanded={showtimeOpen}
                  onClick={() => {
                    setPendingShow(appliedShow);
                    setShowtimeOpen(prev => !prev);
                    setShowFilterMenu(false);
                  }}
                  className="flex max-w-full items-center justify-between gap-3 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer"
                >
                  <span className="truncate">{showLabel(appliedShow)}</span>
                  <FiChevronDown className={`shrink-0 transition-transform ${showtimeOpen ? "rotate-180" : ""}`} />
                </button>
                {showtimeOpen && (
                  <div className="absolute left-0 top-full z-30 mt-2 w-full rounded-xl border app-border app-bg-card p-3 shadow-xl sm:right-0 sm:left-auto sm:w-96">
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700">
                      {["", ...shows.keys()].map(id => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={pendingShow === id}
                          onClick={() => setPendingShow(id)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-4 text-left text-sm app-text-main hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <span className={pendingShow === id ? "font-semibold text-blue-600 dark:text-blue-400" : ""}>{showLabel(id)}</span>
                          {pendingShow === id && <FiCheck className="size-5 shrink-0 text-blue-600 dark:text-blue-400" />}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm font-semibold">
                      <button type="button" onClick={() => setPendingShow("")}
                        className="cursor-pointer rounded-lg border border-blue-600 py-2.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">
                        {t("Thiết lập lại")}
                      </button>
                      <button type="button" onClick={() => {
                        setSelectedShow(pendingShow);
                        setShowtimeOpen(false);
                      }} className="cursor-pointer rounded-lg bg-blue-600 py-2.5 text-white hover:bg-blue-700">
                        {t("Áp dụng")}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Button 2: Bộ lọc */}
              <div className="relative" ref={filterMenuRef}>
                <button
                  type="button"
                  aria-label={t("Bộ lọc sắp xếp")}
                  onClick={() => {
                    setShowFilterMenu((prev) => !prev);
                    setShowtimeOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-full bg-slate-200/90 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300 dark:bg-[#515158] dark:text-white dark:hover:bg-[#606068] transition-colors shadow-xs cursor-pointer"
                >
                  <FiFilter className="text-sm shrink-0" />
                  <span>{t("Bộ lọc")}</span>
                  <FiChevronDown
                    className={`text-xs transition-transform duration-200 ${showFilterMenu ? "rotate-180" : ""}`}
                  />
                </button>

                {showFilterMenu && (
                  <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border app-border app-bg-card p-1.5 shadow-xl z-30">
                    <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {t("Sắp xếp theo giá")}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSort("price-asc");
                        setShowFilterMenu(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                        sort === "price-asc"
                          ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span>{t("Giá thấp trước")}</span>
                      {sort === "price-asc" && <FiCheck className="text-sm shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSort("price-desc");
                        setShowFilterMenu(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                        sort === "price-desc"
                          ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span>{t("Giá cao trước")}</span>
                      {sort === "price-desc" && <FiCheck className="text-sm shrink-0" />}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {loading && (
            <div className="rounded-2xl border app-border bg-white p-12 text-center text-sm app-text-muted dark:bg-zinc-900">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
              <p className="mt-3 text-sm">{t("Đang tải danh sách vé bán lại…")}</p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {!loading && !error && sorted.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {appliedShow ? t("Suất diễn này chưa có vé bán lại.") : t("Sự kiện hiện chưa có vé bán lại.")}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("Vui lòng quay lại sau hoặc theo dõi cập nhật từ ban tổ chức.")}
              </p>
            </div>
          )}

          {/* Ticket Items Grid - Shape & Layout like Ảnh 2, Clickable Entire Ticket */}
          <section
            aria-label={t("Danh sách các vé bán lại")}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {sorted.map((listing) => {
              const owner = listing.ownedByCurrentUser === true;
              const quantity = listing.quantity || 1;
              const retail = quantity <= 1 || listing.allowRetail !== false;
              const tier = listing.ticketTypeName || listing.section || t("Tiêu chuẩn");
              const tierColor = getTierColor(tier);
              const listingCode = getListingCode(listing);
              const showId = appliedShow || listing.tickets?.find(ticket => ticket.showtimeId)?.showtimeId || onlyShow;
              const showStart = showId ? shows.get(showId) : shows.size ? undefined : startTime;
              const eventDateString = formatEventDate(showStart, i18n.language, t("Đang cập nhật"));
              const eventTimeString = formatEventTime(showStart);

              return (
                <article
                  key={listing.id}
                  onClick={() => buy(listing)}
                  className="group relative flex min-h-[220px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border app-border app-bg-card p-4 sm:p-5 app-text-main shadow-md transition-all duration-200 hover:-translate-y-1 hover:border-blue-500 hover:shadow-xl"
                >
                  {/* Top Tier Header */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${tierColor.dot}`} />
                        <span className="text-sm font-black uppercase tracking-wider app-text-main">
                          {t("{{tier}} · {{count}} vé", { tier, count: quantity })}
                        </span>
                      </div>
                      {owner && (
                        <span className="rounded-full border border-blue-500/40 bg-blue-900/40 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                          {t("Vé của bạn")}
                        </span>
                      )}
                    </div>

                    {/* Semicircle Notches on Left and Right borders */}
                    <div
                      className="absolute -left-2.5 top-[46px] h-5 w-5 rounded-full app-bg-page border-r app-border"
                      aria-hidden="true"
                    />
                    <div
                      className="absolute -right-2.5 top-[46px] h-5 w-5 rounded-full app-bg-page border-l app-border"
                      aria-hidden="true"
                    />

                    {/* Perforation line */}
                    <div className="my-3.5 border-t border-dashed app-border" />

                    {/* Badge & Listing Code Row */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs ${
                          retail ? "bg-blue-600" : "bg-indigo-600"
                        }`}
                      >
                        {retail ? t("Bán lẻ") : t("Không bán lẻ")}
                      </span>
                      <span className="font-mono text-xs font-bold app-text-muted tracking-wider">
                        {listingCode}
                      </span>
                    </div>

                    {/* Ticket Details Rows (Image 2 style) */}
                    <div className="mt-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="app-text-muted">{t("Số lượng:")}</span>
                        <span className="font-bold app-text-main">{quantity}</span>
                      </div>

                      <div className="flex items-start justify-between">
                        <span className="app-text-muted mt-0.5">{t("Suất diễn:")}</span>
                        <div className="text-right">
                          <p className="font-bold app-text-main">{eventTimeString}</p>
                          <p className="text-[11px] app-text-muted">{eventDateString}</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="app-text-muted">{t("Khu vực:")}</span>
                        <span className="font-bold app-text-main truncate max-w-[120px]">
                          {listing.section || tier}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Price Row (Bottom) */}
                  <div className="mt-5 flex items-center justify-between border-t app-border pt-3">
                    <div>
                      <span className="text-xs app-text-muted block">{t("Giá bán mỗi vé:")}</span>
                      <span className="text-base sm:text-lg font-black text-blue-600 dark:text-blue-400 tracking-tight">
                        {money(listing.price)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        buy(listing);
                      }}
                      className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 shadow-xs transition-colors cursor-pointer"
                    >
                      {t("Mua vé")}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      </main>

      <NotificationModal
        open={Boolean(loginPrompt)}
        title={t("Đăng nhập để mua vé")}
        message={t("Bạn có thể xem toàn bộ vé bán lại mà không cần đăng nhập. Hãy đăng nhập để giữ vé và tiếp tục thanh toán.")}
        variant="info"
        onClose={() => setLoginPrompt(null)}
        actions={[
          {
            label: t("Đăng nhập"),
            variant: "primary",
            /** Chuyển tới trang đăng nhập và nhớ đường dẫn mua vé để quay lại sau. */
            onClick: () => {
              if (loginPrompt) navigate(PATHS.LOGIN, { state: { from: loginPrompt } });
            },
          },
          { label: t("Ở lại trang"), variant: "secondary",
            /** Đóng hộp thoại và ở lại trang. */
            onClick: () => setLoginPrompt(null) },
        ]}
      />
    </>
  );
};

export default ResaleEventDetail;
