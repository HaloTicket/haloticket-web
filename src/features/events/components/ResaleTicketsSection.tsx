import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FiArrowRight, FiRefreshCw } from "react-icons/fi";
import { LuTicket } from "react-icons/lu";
import { EventCard, type EventCardData } from "@/components/common/EventCard";
import { PATHS } from "@/routes/paths";
import { eventApi } from "@/services/eventApi";
import { marketplaceApi } from "@/services/marketplaceApi";
import "./ResaleTicketsSection.css";

interface ResaleTicketsSectionProps {
  title?: string;
  limit?: number;
}

type SectionState =
  | { status: "loading" | "error" }
  | { status: "ready"; events: EventCardData[] };

export function ResaleTicketsSection({ title, limit = 4 }: ResaleTicketsSectionProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<SectionState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const count = state.status === "ready" ? state.events.length : 0;

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const summaries = await marketplaceApi.getResaleEvents();
        const available = summaries.filter(summary => summary.activeListings > 0
          && (summary.availableTickets == null || summary.availableTickets > 0)
          && Number.isFinite(summary.minPrice) && summary.minPrice > 0);
        const results = await Promise.allSettled(available.slice(0, Math.max(3, limit)).map(async summary => {
          const [event, resaleCount] = await Promise.all([
            eventApi.getEventById(summary.eventId),
            summary.availableTickets ?? marketplaceApi.getAvailableTicketCount(summary.eventId),
          ]);
          if (!event?.title) throw new Error("Resale event details unavailable");
          return {
            id: summary.eventId,
            title: String(event.title),
            image: String(event.bannerUrl || event.thumbnailUrl || event.posterImage || ""),
            startTime: event.startTime ? String(event.startTime) : undefined,
            locationName: String(event.locationName || event.address || ""),
            resaleCount,
            minResalePrice: summary.minPrice,
          };
        }));
        const events = results.flatMap(result =>
          result.status === "fulfilled" && result.value.resaleCount > 0 ? [result.value] : []);
        if (active) {
          setState(events.length === 0 && results.some(result => result.status === "rejected")
            ? { status: "error" }
            : { status: "ready", events });
        }
      } catch {
        if (active) setState({ status: "error" });
      }
    }

    void load();
    return () => { active = false; };
  }, [attempt, limit]);

  useEffect(() => {
    if (count <= 3) return;
    const track = trackRef.current;
    if (!track) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hover = window.matchMedia("(hover: hover)");
    const timer = window.setInterval(() => {
      if (document.hidden || reducedMotion.matches || track.contains(document.activeElement) || track.matches(":active")
        || (hover.matches && track.matches(":hover"))) return;
      const end = track.scrollWidth - track.clientWidth;
      if (end < 1) return;
      const next = track.scrollLeft >= end - 2 ? 0 : Math.min(end, track.scrollLeft + track.clientWidth);
      track.scrollTo({ left: next, behavior: "smooth" });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [count]);

  const loading = state.status === "loading";
  const failed = state.status === "error";

  return (
    <section aria-labelledby={headingId} aria-busy={loading} className="home-resale">
      <div className="home-resale-panel rounded-2xl border shadow-sm">
        <div className="home-resale-art" aria-hidden />
        <div className="home-resale-content min-w-0">
          <header className="home-resale-header">
            <div className="min-w-0">
              <h2 id={headingId} className="flex items-start gap-2 text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
                <LuTicket aria-hidden className="mt-0.5 size-6 shrink-0 app-text-brand" />
                {t(title?.toLowerCase() === "sàn nhượng vé chính thức" || !title ? "Sàn nhượng vé chính thức" : title)}
              </h2>
              <p className="home-resale-muted mt-2 text-sm">{t("An tâm mua bán vé với cơ chế hủy vé cũ – cấp vé mới.")}</p>
            </div>
            <Link to={PATHS.RESALE} className="section-more-link">
              {t("Khám phá vé bán lại")}<FiArrowRight aria-hidden />
            </Link>
          </header>

          <div className="relative min-w-0">
            <div ref={trackRef} className="home-resale-track">
              {state.status === "ready" && count > 0 ? state.events.map(event =>
                <EventCard key={event.id} event={event} variant="resale" />
              ) : Array.from({ length: 3 }, (_, index) => (
                <div key={index} aria-hidden className={loading ? "home-resale-skeleton motion-safe:animate-pulse" : "home-resale-skeleton invisible"}>
                  <div className="home-resale-skeleton-tone aspect-video" />
                  <div className="space-y-3 p-3">
                    <div className="home-resale-skeleton-tone h-4 w-3/4 rounded" />
                    <div className="home-resale-skeleton-tone h-3 w-1/2 rounded" />
                    <div className="home-resale-skeleton-tone h-3 w-2/3 rounded" />
                  </div>
                </div>
              ))}
            </div>
            {!loading && count === 0 && (
              <div className="home-resale-state absolute inset-1 flex flex-col items-center justify-center gap-3 rounded-xl border px-4 text-center">
                <p role="status" className="home-resale-muted text-sm font-semibold">
                  {failed ? t("Không thể tải vé bán lại.") : t("Hiện chưa có vé bán lại.")}
                </p>
                {failed && (
                  <button type="button" className="section-more-link" onClick={() => {
                    setState({ status: "loading" });
                    setAttempt(value => value + 1);
                  }}>
                    <FiRefreshCw aria-hidden />{t("Thử lại")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default ResaleTicketsSection;
