import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { FiChevronLeft, FiChevronRight, FiSmartphone } from "react-icons/fi";
import { CHECK_IN_APP_URL, CheckInAppLinks } from "@/components/common/CheckInAppLinks";
import qr from "@/assets/checkin/expo-qr.png";
import eventsPreview from "@/assets/checkin/ticketbox-slide-1.jpg";
import revenuePreview from "@/assets/checkin/ticketbox-slide-2.jpg";
import attendeesPreview from "@/assets/checkin/ticketbox-slide-3.jpg";
import ordersPreview from "@/assets/checkin/ticketbox-slide-4.jpg";
import scanPreview from "@/assets/checkin/ticketbox-slide-5.jpg";

const features = [
  { title: "Quét vé", description: "Nhanh chóng, dễ dàng", image: scanPreview },
  { title: "Dễ dàng quản lý", description: "Tất cả sự kiện", image: eventsPreview },
  { title: "Theo dõi doanh thu", description: "Ngay trên điện thoại", image: revenuePreview },
  { title: "Quản lý người tham gia", description: "Tại từng sự kiện", image: attendeesPreview },
  { title: "Quản lý đơn hàng", description: "Ngay trên điện thoại", image: ordersPreview },
];

interface Props {
  collapsed: boolean;
  onToggle: () => void;
}

export function CheckInAppPanel({ collapsed, onToggle }: Props) {
  const { t } = useTranslation();
  const panelId = useId();
  const [active, setActive] = useState(0);
  const [autoPlay] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const gesture = useRef<{ pointerId: number; startX: number } | null>(null);
  const [dragOffset, setDragOffset] = useState<number | null>(null);

  const move = (step: number) => setActive(index => (index + step + features.length) % features.length);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (gesture.current || !event.isPrimary || event.button !== 0) return;
    gesture.current = { pointerId: event.pointerId, startX: event.clientX };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragOffset(0);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (gesture.current?.pointerId !== event.pointerId) return;
    const distance = event.clientX - gesture.current.startX;
    gesture.current = null;
    setDragOffset(null);
    if (!cancelled && Math.abs(distance) >= 35) move(distance < 0 ? 1 : -1);
  };

  useEffect(() => {
    if (collapsed || !autoPlay || hovered || focused || dragOffset !== null) return;
    const timer = window.setTimeout(() => setActive((active + 1) % features.length), 4200);
    return () => window.clearTimeout(timer);
  }, [active, collapsed, focused, hovered, autoPlay, dragOffset]);

  const toggleLabel = t(collapsed ? "Mở khối tải ứng dụng" : "Thu gọn khối tải ứng dụng");
  const ToggleIcon = collapsed ? FiChevronLeft : FiChevronRight;
  const feature = features[active];

  return (
    <aside aria-label={t("Ứng dụng check-in cho Ban tổ chức")}
      className={`min-w-0 rounded-2xl border app-border app-bg-card shadow-sm motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-in-out xl:transition-none ${collapsed ? "w-11 justify-self-end xl:w-full" : "w-full"}`}>
      <div className={`flex items-center gap-2 ${collapsed ? "justify-center p-0.5" : "justify-between px-4 pt-4"}`}>
        {!collapsed && <h2 className="flex min-w-0 items-center gap-2 text-sm font-extrabold app-text-main">
          <FiSmartphone aria-hidden className="size-5 shrink-0 text-blue-600 dark:text-blue-400" />HaloTicket Event Manager
        </h2>}
        <button type="button" aria-label={toggleLabel} title={toggleLabel} aria-controls={panelId} aria-expanded={!collapsed}
          onClick={() => { setHovered(false); setFocused(false); onToggle(); }}
          className={`flex shrink-0 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-300 dark:hover:bg-blue-950 ${collapsed ? "w-full flex-col gap-3 bg-blue-50 py-3 dark:bg-blue-950/60" : "size-8"}`}>
          <ToggleIcon aria-hidden className="size-5" />
          {collapsed && <>
            <FiSmartphone aria-hidden className="size-4" />
            <span className="whitespace-nowrap text-xs font-extrabold tracking-wide [writing-mode:vertical-rl]">Mobile App</span>
          </>}
        </button>
      </div>
      <div id={panelId} inert={collapsed} aria-hidden={collapsed}
        className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-in-out ${collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}>
        <div className="min-h-0 min-w-0 overflow-hidden">
          <div className="min-w-64 space-y-4 px-4 pb-4 pt-3">
            <div className="overflow-hidden rounded-xl border border-blue-100 bg-gradient-to-b from-[#f2f8ff] to-[#e5efff] pt-4 text-center text-slate-900 dark:border-blue-950 dark:from-[#142646] dark:to-[#0a142a] dark:text-white"
              onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
              onFocus={() => setFocused(true)} onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
              }}>
              <div key={active} aria-live={autoPlay && !focused ? "off" : "polite"} className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
                <p className="text-base font-bold">{t(feature.title)}</p>
                <p className="text-sm font-semibold text-blue-700 dark:text-sky-300">{t(feature.description)}</p>
              </div>
              <div role="group" tabIndex={0} aria-label={t("Kéo hoặc vuốt để đổi ảnh")}
                className={`relative mx-auto mt-4 h-56 w-full touch-pan-y select-none [perspective:550px] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-500 ${dragOffset === null ? "cursor-grab" : "cursor-grabbing"}`}
                onPointerDown={startDrag}
                onPointerMove={event => {
                  if (gesture.current?.pointerId === event.pointerId) {
                    const distance = event.clientX - gesture.current.startX;
                    setDragOffset(Math.max(-110, Math.min(110, distance)));
                  }
                }}
                onPointerUp={event => finishDrag(event)}
                onPointerCancel={event => finishDrag(event, true)}
                onLostPointerCapture={event => finishDrag(event, true)}
                onKeyDown={event => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  move(event.key === "ArrowRight" ? 1 : -1);
                }}>
                {features.map((item, index) => {
                  const offset = (index - active + 7) % features.length - 2;
                  const position = offset + (dragOffset ?? 0) / 110;
                  const distance = Math.abs(position);
                  const prominence = Math.max(0, 1 - distance);
                  return (
                    <img key={item.image} src={item.image} alt="" draggable={false}
                      className={`pointer-events-none absolute left-1/2 top-2 h-48 max-w-none rounded-xl border border-blue-500/60 object-contain shadow-lg shadow-blue-950/25 [filter:hue-rotate(75deg)] dark:shadow-black/50 ${dragOffset === null ? "motion-safe:transition-[transform,opacity] motion-safe:duration-500 motion-safe:ease-out" : ""}`}
                      style={{
                        opacity: Math.max(0, 1 - distance * 0.52),
                        zIndex: Math.round(30 - distance * 10),
                        transform: `translateX(calc(-50% + ${position * 54}px)) rotateY(${Math.max(-35, Math.min(35, -position * 25))}deg) scale(${0.82 + prominence * 0.26})`,
                      }} />
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-1 pb-3">
                {features.map((item, index) => (
                  <button key={item.title} type="button" aria-label={t(item.title)} aria-pressed={index === active}
                    onClick={() => setActive(index)} className="grid size-6 place-items-center rounded-full">
                    <span className={index === active ? "size-2 rounded-full bg-blue-600 dark:bg-sky-300" : "size-2 rounded-full bg-slate-400 dark:bg-slate-500"} />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <h3 className="text-xs font-bold app-text-main">{t("Tải ứng dụng HaloTicket Event Manager")}</h3>
              <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-center gap-2.5">
                <a href={CHECK_IN_APP_URL} target="_blank" rel="noopener noreferrer"
                  className="overflow-hidden rounded-lg bg-white focus-visible:outline-2 focus-visible:outline-blue-500">
                  <img src={qr} width="112" height="112" alt={t("Mã QR tải ứng dụng HaloTicket Event Manager")} className="block size-full" />
                </a>
                <CheckInAppLinks />
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
