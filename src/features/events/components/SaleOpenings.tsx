import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { SectionHeader } from "@/components/common/SectionHeader";
import { PATHS } from "@/routes/paths";
import { saleApi, type SaleFeed } from "@/services/saleApi";
import { SalePanel } from "./SalePanel";

const tabs = [{ id: "upcoming", label: "Sắp mở bán" }, { id: "recent", label: "Mới mở bán" }];
const arrowClass = "absolute top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-900/90 text-white border border-slate-700 shadow-xl backdrop-blur-md flex items-center justify-center transition-colors hover:bg-brand-primary cursor-pointer";

export function SaleOpenings() {
  const { t } = useTranslation();
  const [tab, setTab] = useState("upcoming");
  const [data, setData] = useState<{ feed: SaleFeed; offset: number }>();
  const [expanded, setExpanded] = useState("");
  const delay = useRef<number | undefined>(undefined);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number } | null>(null);
  const dragged = useRef(false);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(false);

  function updateArrows() {
    const rail = track.current;
    if (!rail) return;
    setShowLeft(rail.scrollLeft > 1);
    setShowRight(rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 1);
  }

  useEffect(() => {
    const rail = track.current;
    if (!rail || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateArrows);
    observer.observe(rail);
    if (rail.firstElementChild) observer.observe(rail.firstElementChild);
    return () => observer.disconnect();
  }, [data, tab]);

  function shift(direction: number) {
    const rail = track.current;
    if (!rail) return;
    close();
    const poster = rail.querySelector<HTMLElement>('[data-expanded="false"]');
    const step = (poster?.offsetWidth || rail.clientWidth) + (parseFloat(getComputedStyle(rail).columnGap) || 0);
    rail.scrollBy({
      left: direction * step * Math.max(1, Math.floor(rail.clientWidth / step)),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  function endDrag() {
    drag.current = null;
    track.current?.removeAttribute("data-dragging");
  }

  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      let wait = 60000;
      try {
        const feed = await saleApi.feed();
        if (!active || !Array.isArray(feed?.upcoming) || !Array.isArray(feed.recent)) return;
        const now = Date.parse(feed.serverTime);
        if (feed.refreshAt) wait = Math.min(wait, Math.max(1000, Date.parse(feed.refreshAt) - now + 100));
        setData({ feed, offset: now - Date.now() });
      } catch {
        wait = 30000;
      }
      if (active) timer = window.setTimeout(refresh, wait);
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); window.clearTimeout(delay.current); };
  }, []);

  function close() {
    window.clearTimeout(delay.current);
    if (moved) setTab("recent");
    setExpanded("");
  }

  function reveal(node: HTMLElement) {
    const rail = track.current;
    if (!rail) return;
    const distance = node.offsetLeft + node.offsetWidth - rail.scrollLeft - rail.clientWidth;
    if (distance > 0) rail.scrollLeft += distance;
    if (node.offsetLeft < rail.scrollLeft) rail.scrollLeft = node.offsetLeft;
  }

  useEffect(() => {
    if (!expanded || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = track.current?.querySelector<HTMLElement>('[data-expanded="true"]');
    if (node) reveal(node);
  }, [expanded]);

  if (!data) return null;
  const { feed, offset } = data;
  const moved = tab === "upcoming" && feed.recent.some(item => item.id === expanded);
  const activeTab = moved ? "recent" : tab;
  const items = activeTab === "recent" ? feed.recent : feed.upcoming;
  return <section className="sale-openings">
    <SectionHeader title="" tabs={tabs} activeTab={activeTab} onTabChange={key => {
      close();
      setTab(key);
      if (track.current) track.current.scrollLeft = 0;
    }} />
    <div className="relative">
      {items.length > 0 && showLeft && <button type="button" className={`${arrowClass} -left-3`}
        aria-label={t("Cuộn sang trái")} onClick={() => shift(-1)}><FiChevronLeft size={20} /></button>}
      <div className={items.length ? "sale-track no-scrollbar" : "flex py-6 rounded-xl border app-border app-bg-card"}
        ref={track} onScroll={updateArrows} onMouseLeave={close}
        onPointerDown={e => {
          dragged.current = false;
          if (e.button !== 0 || e.pointerType === "touch" || (e.target as Element).closest(".sale-action")) return;
          window.clearTimeout(delay.current);
          drag.current = { id: e.pointerId, x: e.clientX, left: e.currentTarget.scrollLeft };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || start.id !== e.pointerId) return;
          const dx = e.clientX - start.x;
          if (!dragged.current) {
            if (Math.abs(dx) < 5) return;
            dragged.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            e.currentTarget.setAttribute("data-dragging", "");
            close();
          }
          e.currentTarget.scrollLeft = start.left - dx;
        }}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={e => {
          if (dragged.current && e.detail > 0) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}>
        {items.map(item => {
          const selected = expanded === item.id;
          return <article key={item.id} className="sale-poster" data-expanded={selected}
            onMouseEnter={() => {
              if (drag.current || !window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches) return;
              window.clearTimeout(delay.current);
              delay.current = window.setTimeout(() => setExpanded(item.id), 150);
            }}
            onMouseLeave={() => window.clearTimeout(delay.current)}
            onTransitionEnd={e => {
              if (e.propertyName !== "width") return;
              if (selected) reveal(e.currentTarget);
              updateArrows();
            }}
            onFocus={e => { if (e.target.matches(":focus-visible") && window.matchMedia("(min-width: 1024px) and (hover: hover)").matches) setExpanded(item.id); }}
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
            <Link draggable={false} className="sale-link" aria-label={item.title} to={PATHS.EVENT_DETAIL(item.id)}>
              {(item.thumbnailUrl || item.bannerUrl) ? <img draggable={false} src={item.thumbnailUrl || item.bannerUrl} alt="" loading="lazy" />
                : <strong className="p-4">{item.title}</strong>}
              <span className="sale-badge">{item.open ? t("Mới mở bán") : t("Sắp mở bán")}</span>
            </Link>
            {selected && <SalePanel sale={item} offset={offset} />}
          </article>;
        })}
        {!items.length && <p role="status" className="app-text-muted text-sm text-center px-3 self-center mx-auto">
          {activeTab === "recent" ? t("Chưa có sự kiện mới mở bán.") : t("Chưa có sự kiện sắp mở bán.")}
        </p>}
      </div>
      {items.length > 0 && showRight && <button type="button" className={`${arrowClass} -right-3`}
        aria-label={t("Cuộn sang phải")} onClick={() => shift(1)}><FiChevronRight size={20} /></button>}
    </div>
  </section>;
}
