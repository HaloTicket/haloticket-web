import { useTranslation } from "react-i18next";
import { useState, useEffect, useRef } from "react";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import EventHero from "./components/detail/EventHero";
import { SalePanel } from "./components/SalePanel";
import { saleApi, type SaleWindow } from "@/services/saleApi";
import EventDescription from "./components/detail/EventDescription";
import EventSchedule from "./components/detail/EventSchedule";
import EventStickyHeader from "./components/detail/EventStickyHeader";
import EventOrganizer from "./components/detail/EventOrganizer";
import { EventQaSection, EventReviewsSection } from "@/components/interaction";
import EventCard from "@/components/common/EventCard";
import { eventApi } from "@/services/eventApi";
import { interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { PATHS } from "@/routes/paths";
import { FiGrid } from "react-icons/fi";

import type { EventDetailData, EventApiData } from "@/types";

const EVENT_TABS = [
  ["desc", "Giới thiệu"],
  ["schedule", "Giá vé"],
  ["organizer", "Ban tổ chức"],
  ["reviews", "Đánh giá"],
  ["qa", "Hỏi đáp"],
] as const;
type EventTab = (typeof EVENT_TABS)[number][0];

function hasFinishedShowtime(event: EventDetailData, now: number) {
  return event.eventStatus === "COMPLETED"
    || [event.endTime, ...(event.showtimes ?? []).map((show) => show.endTime)]
      .some((end) => end && Date.parse(end) <= now);
}

/** Trang chi tiết sự kiện: banner, mô tả, lịch và vé, ban tổ chức, sự kiện gợi ý, thanh tiêu đề dính khi cuộn và nút mua vé (yêu cầu đăng nhập trước khi chọn vé). */
export default function EventDetail() {
  const { t: translate } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const routeKey = pathname + search + hash;
  // routeKey tracks tab selection per URL
  const heroRef = useRef<HTMLDivElement>(null);
  const [isStickyVisible, setIsStickyVisible] = useState(false);
  const [buyScrollRequest, setBuyScrollRequest] = useState(0);
  const [eventData, setEventData] = useState<EventDetailData | null>(null);
  const [windowState, setWindowState] = useState<{ id: string; sale: SaleWindow | null; offset: number; checked: number }>();
  const saleState = windowState?.id === id ? windowState : undefined;
  const upcoming = saleState?.sale && !saleState.sale.open ? saleState.sale : null;
  const [recommendedEvents, setRecommendedEvents] = useState<EventApiData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selection, setSelection] = useState<{ routeKey: string; tab: EventTab }>();
  const [reviewCount, setReviewCount] = useState<number>();
  const [questionCount, setQuestionCount] = useState<number>();
  const [openedAt] = useState(() => Date.now());
  const showReviews = eventData ? hasFinishedShowtime(eventData, openedAt) : false;
  // sync tab with query/hash
  const queryTab = new URLSearchParams(search).get("tab");
  const preferredTab = selection?.routeKey === routeKey ? selection.tab
    : queryTab === "qa" || hash === "#event-qa-section" ? "qa"
      : queryTab === "reviews" || hash === "#event-reviews-section" ? "reviews"
        : queryTab === "schedule" ? "schedule"
          : "desc";
  const activeTab = preferredTab === "reviews" && !showReviews ? "desc" : preferredTab;
  const selectTab = (tab: EventTab) => {
    setSelection({ routeKey, tab });
    if (tab !== "schedule") setBuyScrollRequest(0);
  };

  // luôn cuộn lên đầu khi mở trang chi tiết sự kiện, đồng thời tải dữ liệu sự kiện từ API
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    let isMounted = true;
    let timer: number;

    if (!id) {
      return () => {
        isMounted = false;
      };
    }

    function scheduleRefresh(eventId: string, sale: SaleWindow | null, checked: number) {
      if (!sale?.nextChange) return;
      const untilChange = Date.parse(sale.nextChange) - checked + 100;
      timer = window.setTimeout(() => refreshWindow(eventId, sale),
        Math.min(60000, Math.max(1000, untilChange)));
    }

    async function refreshWindow(eventId: string, previous?: SaleWindow) {
      try {
        const result = await saleApi.window(eventId);
        if (!isMounted || !result?.serverTime) return;
        const checked = Date.parse(result.serverTime);
        const sale = result.sale;
        setWindowState({ id: eventId, sale, offset: checked - Date.now(), checked });
        scheduleRefresh(eventId, sale, checked);
        if (!previous || previous.open !== sale?.open || previous.nextChange !== sale?.nextChange) {
          const data = await eventApi.getEventById(eventId);
          if (isMounted && data) setEventData(data as unknown as EventDetailData);
        }
      } catch {
        if (isMounted) timer = window.setTimeout(() => refreshWindow(eventId, previous), 10000);
      }
    }

    void Promise.resolve().then(async () => {
      if (!isMounted) return;
      setIsLoading(true);
      setEventData(null);
      setReviewCount(undefined);
      setQuestionCount(undefined);
      try {
        const [raw, result] = await Promise.all([eventApi.getEventById(id), saleApi.window(id).catch(() => null)]);
        const data = raw as unknown as EventDetailData | null;
        if (isMounted) {
          if (result?.serverTime) {
            const checked = Date.parse(result.serverTime);
            setWindowState({ id, sale: result.sale, offset: checked - Date.now(), checked });
            scheduleRefresh(id, result.sale, checked);
          } else if (data) {
            timer = window.setTimeout(() => refreshWindow(id), 10000);
          }
          setEventData(data);
          void eventApi.logEventView(id);
          if (data) {
            void interactionApi.getEventQuestions(id, { pageSize: 1 }).then((result) => {
              if (isMounted) setQuestionCount(result.totalItems);
            }).catch(() => {});
            if (hasFinishedShowtime(data, openedAt)) {
              void interactionApi.getEventRatingSummary(id).then((result) => {
                if (isMounted) setReviewCount(result.totalReviews);
              }).catch(() => {});
            }
          }
        }
      } catch {
        if (isMounted) setEventData(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    });

    eventApi.getAllEvents().then((events) => {
      if (isMounted && events) {
        setRecommendedEvents(events.slice(0, 8));
      }
    }).catch(() => {
      if (isMounted) setRecommendedEvents([]);
    });

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [id, openedAt]);

  useEffect(() => {
    if (!eventData || (!hash && !queryTab) || selection?.routeKey === routeKey) return;
    const panel = document.getElementById(`event-panel-${activeTab}`);
    panel?.scrollIntoView?.({ block: "start" });
  }, [activeTab, eventData, hash, queryTab, routeKey, selection?.routeKey]);

  // Chỉ hiện thanh mua vé desktop sau khi phần mua vé chính đã cuộn ra ngoài.
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => {
      setIsStickyVisible(entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [eventData]);

  /** Đi tới trang chọn vé; nếu không chỉ rõ suất diễn thì tự chọn suất đang mở bán duy nhất, hoặc cuộn tới phần lịch để người dùng chọn. Chưa đăng nhập thì lưu đích và chuyển sang trang đăng nhập. */
  const handleGoToSelectTicket = (showtimeId?: string) => {
    if (eventData?.organizerSalesPaused || upcoming) return;
    if (typeof showtimeId !== "string") {
      selectTab("schedule");
      setBuyScrollRequest((request) => request + 1);
      return;
    }
    const target = `/events/${id}/select-ticket?showtimeId=${showtimeId}`;

    if (!getKeycloakSession().isAuthenticated()) {
      sessionStorage.setItem("haloticket_auth_redirect", target);
      navigate(PATHS.LOGIN);
      return;
    }

    navigate(target);
  };

  if (isLoading) {
    return (
      <div className="w-full min-h-[400px] flex items-center justify-center p-12">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-extrabold app-text-muted">{translate("Đang tải thông tin sự kiện...")}</p>
        </div>
      </div>
    );
  }

  if (!eventData) {
    return (
      <div className="w-full min-h-[400px] flex items-center justify-center p-12 text-center">
        <div className="space-y-3">
          <h3 className="text-lg font-bold app-text-main">{translate("Không tìm thấy sự kiện")}</h3>
          <p className="text-xs app-text-muted">{translate("Sự kiện này không tồn tại hoặc đã bị xóa.")}</p>
        </div>
      </div>
    );
  }

  const tabs = EVENT_TABS.filter(([tab]) => tab !== "reviews" || showReviews);

  return (
    <div className="event-detail-screen w-full transition-colors duration-300">
      {/* Thanh tiêu đề cố định khi cuộn */}
      {!upcoming && <EventStickyHeader
        event={eventData}
        saleOpen={saleState?.sale?.open}
        isVisible={isStickyVisible}
        onBuyTicketsClick={handleGoToSelectTicket}
      />}

      {/* Khung chính có lề hai bên */}
      <div className="w-full max-w-[1340px] mx-auto px-6 md:px-12 lg:px-16 py-6 md:py-8">
        {/* Phần đầu trang (banner và thẻ thông tin) */}
        <div ref={heroRef}>
          {upcoming ? <SalePanel hero sale={upcoming} offset={saleState!.offset} /> : <EventHero
            event={eventData}
            activePrice={saleState?.sale?.minPrice ?? undefined}
            onBuyTicketsClick={handleGoToSelectTicket}
          />}
        </div>

        <div className="event-detail-tabs sticky top-0 z-20 backdrop-blur-md border-b app-border mb-6 -mx-6 px-6 md:-mx-12 md:px-12 lg:-mx-16 lg:px-16 pt-3 shadow-2xs">
          <div
            role="tablist"
            aria-label={translate("Chi tiết sự kiện")}
            className="flex items-center gap-3 overflow-x-auto scrollbar-hide sm:gap-8"
            onKeyDown={(event) => {
              const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
              if (!keys.includes(event.key)) return;
              event.preventDefault();
              const index = tabs.findIndex(([tab]) => tab === activeTab);
              const last = tabs.length - 1;
              const next = event.key === "Home" ? 0 : event.key === "End" ? last
                : (index + (event.key === "ArrowRight" ? 1 : last)) % tabs.length;
              selectTab(tabs[next][0]);
              event.currentTarget.querySelectorAll("button")[next]?.focus();
            }}
          >
            {tabs.map(([tab, label]) => {
              const selected = tab === activeTab;
              const count = tab === "reviews" ? reviewCount : tab === "qa" ? questionCount : undefined;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  id={`event-tab-${tab}`}
                  aria-selected={selected}
                  aria-controls={`event-panel-${tab}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab)}
                  className={`relative cursor-pointer whitespace-nowrap pb-3 text-xs font-extrabold transition-colors sm:text-sm ${selected ? "app-text-brand" : "app-text-muted app-hover-text-brand"}`}
                >
                  {translate(label)}{count !== undefined && ` (${count})`}
                  {selected && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        {tabs.map(([tab]) => (
          <div
            key={tab}
            id={`event-panel-${tab}`}
            role="tabpanel"
            aria-labelledby={`event-tab-${tab}`}
            hidden={activeTab !== tab}
            className="scroll-mt-24"
          >
            {activeTab === tab && (
              <>
                {tab === "desc" && <EventDescription event={eventData} />}
                {tab === "schedule" && (
                  <EventSchedule event={eventData} checkedAt={saleState?.checked} buyScrollRequest={buyScrollRequest}
                    onSelectTicket={(showtime) => handleGoToSelectTicket(showtime.id)} />
                )}
                {tab === "organizer" && <EventOrganizer organizer={eventData.organizer} event={eventData} />}
                {tab === "reviews" && <EventReviewsSection event={eventData} onCountChange={setReviewCount} />}
                {tab === "qa" && <EventQaSection eventId={eventData.id} onCountChange={setQuestionCount} />}
              </>
            )}
          </div>
        ))}

        {/* Phần sự kiện gợi ý */}
        <div className="mt-8 mb-8 pt-8 border-t border-slate-200/60 dark:border-slate-800/60">
          <h2 className="text-xl md:text-2xl font-extrabold app-text-main flex items-center gap-2 mb-6 tracking-tight">
            <FiGrid className="w-5 h-5 app-text-brand" />
            <span>{translate("Có thể bạn cũng thích")}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {recommendedEvents.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>

          <div className="flex justify-center mt-8">
            <button
              type="button"
              onClick={() => navigate(PATHS.EVENTS)}
              className="px-8 py-3 gradient-btn text-white font-extrabold text-sm rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              {translate("Xem thêm sự kiện")}</button>
          </div>
        </div>
      </div>

      {/* Khoảng đệm phía dưới cho thanh CTA dính trên di động */}
      <div className="lg:hidden h-20" />
    </div>
  );
}
