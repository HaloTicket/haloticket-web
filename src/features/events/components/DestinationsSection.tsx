import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowRight, FiCalendar, FiMapPin, FiX } from "react-icons/fi";
import { FaMapSigns } from "react-icons/fa";
import { eventApi, type EventApiData } from "@/services/eventApi";
import { venueApi } from "@/services/venueApi";
import { PATHS } from "@/routes/paths";
import { CITY_OTHER, normalizeText } from "../eventSearchFilters";

interface DestinationsSectionProps {
  title?: string;
  events?: EventApiData[];
}

const featured = [
  { city: "Hồ Chí Minh", label: "TP. Hồ Chí Minh", aliases: ["ho chi minh", "hcm", "tphcm", "saigon"], position: "left top" },
  { city: "Hà Nội", label: "Hà Nội", aliases: ["hanoi"], position: "right top" },
  { city: "Đà Lạt", label: "Đà Lạt", aliases: ["dalat"], position: "left bottom" },
];
const keyForCity = (city: string) => normalizeText(city).replace(/[^a-z0-9 ]/g, " ")
  .replace(/^(?:thanh pho|tinh|tp) +/, "").replaceAll(" ", "");
const eventsAt = (city: string) => `${PATHS.EVENTS}?${new URLSearchParams({ city })}`;

export function DestinationsSection({ title, events }: DestinationsSectionProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [venueCities, setVenueCities] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const locations = useMemo(() => {
    const cities = new Map<string, string>();
    for (const raw of [...venueCities, ...(events ?? []).map(event => event.city)]) {
      const city = raw?.trim();
      if (!city) continue;
      const key = keyForCity(city);
      if (key && !cities.has(key)) cities.set(key, city);
    }
    const isFeatured = (keys: string[], key: string) => keys.some(alias => keyForCity(alias) === key);
    return {
      featured: featured.filter(entry => [...cities.keys()].some(key => isFeatured(entry.aliases, key))),
      other: [...cities].filter(([key]) => !featured.some(entry => isFeatured(entry.aliases, key)))
        .map(([, name]) => name).sort((a, b) => a.localeCompare(b, "vi")),
    };
  }, [venueCities, events]);

  useEffect(() => {
    let active = true;
    venueApi.getVenues().then(venues => {
      if (active) setVenueCities(venues.flatMap(venue => venue.city ? [venue.city] : []));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    for (const { city } of locations.featured) {
      eventApi.searchEvents({ city, size: 1 }).then(({ totalElements }) => {
        if (active) setCounts(previous => ({ ...previous, [city]: totalElements }));
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [locations.featured]);

  const openOther = () => {
    if (locations.other.length) dialog.current?.showModal();
    else navigate(eventsAt(CITY_OTHER));
  };
  const arrow = <span className="grid size-7 shrink-0 place-items-center sm:size-9 rounded-full bg-brand-primary text-white transition-colors group-hover:bg-brand-700 md:size-11">
    <FiArrowRight className="size-4 sm:size-5" aria-hidden />
  </span>;
  const cardClass = "group relative isolate flex min-w-0 items-end overflow-hidden rounded-2xl border border-blue-400/80 text-left text-white shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 aspect-[3/2]";
  const photo = (position: string) => <div aria-hidden className="absolute inset-0 -z-20 bg-slate-800 bg-[length:200%_200%] bg-no-repeat"
    style={{ backgroundPosition: position, backgroundImage: "url(/destinations/vietnam.jpg)" }} />;
  const overlay = <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071b3b] via-[#071b3b]/35 to-transparent" />;

  return (
    <section className="app-text-main">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-xl font-extrabold sm:text-2xl">
          <FaMapSigns aria-hidden className="app-text-brand" />{t(title || "Điểm đến thú vị")}
        </h2>
        <Link to={PATHS.EVENTS} className="section-more-link">
          {t("Khám phá thêm")}<FiArrowRight aria-hidden />
        </Link>
      </header>

      <div className={`grid grid-cols-2 gap-3 ${["", "", "md:grid-cols-3", "md:grid-cols-4"][locations.featured.length]}`}>
        {locations.featured.map(({ city, label, position }) => (
          <Link key={city} to={eventsAt(city)} className={cardClass}>
            {photo(position)}{overlay}
            <div className="flex w-full items-end justify-between gap-2 p-3 sm:p-4">
              <div className="min-w-0">
                <h3 className="flex items-start gap-1.5 text-sm font-extrabold lg:text-xl"><FiMapPin className="mt-0.5 shrink-0" aria-hidden />{t(label)}</h3>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-100 sm:text-sm">
                  <FiCalendar aria-hidden className="mt-0.5 hidden shrink-0 sm:block" />
                  {counts[city] === undefined ? t("Xem sự kiện") : `${counts[city]} ${t("sự kiện")}`}
                </p>
              </div>
              {arrow}
            </div>
          </Link>
        ))}
        <button type="button" onClick={openOther} className={cardClass}>
          {photo("right bottom")}{overlay}
          <span className="flex w-full items-end justify-between gap-2 p-3 sm:p-4">
            <span className="min-w-0">
              <strong className="flex items-center gap-1.5 text-sm font-extrabold lg:text-xl"><FiMapPin aria-hidden />{t("Khác")}</strong>
              <span className="mt-1 block text-xs text-slate-100 sm:text-sm">{t("Các địa điểm còn lại")}</span>
            </span>
            {arrow}
          </span>
        </button>
      </div>

      <dialog ref={dialog} aria-label={t("Các địa điểm còn lại")}
        className="m-auto max-h-[80dvh] w-[min(90vw,28rem)] rounded-2xl border app-border app-bg-card p-5 app-text-main backdrop:bg-slate-950/65">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{t("Các địa điểm còn lại")}</h3>
          <button type="button" aria-label={t("Đóng")} onClick={() => dialog.current?.close()} className="rounded-lg p-2 hover:bg-slate-500/10"><FiX className="size-5" /></button>
        </header>
          <ul className="space-y-2">
            {locations.other.map(city => <li key={city}>
              <Link to={eventsAt(city)} onClick={() => dialog.current?.close()}
                className="flex items-center gap-2 rounded-lg border app-border px-3 py-2.5 font-semibold hover:border-sky-500">
                <FiMapPin aria-hidden className="text-blue-500" />{city}<FiArrowRight aria-hidden className="ml-auto" />
              </Link>
            </li>)}
          </ul>
      </dialog>
    </section>
  );
}

export default DestinationsSection;
