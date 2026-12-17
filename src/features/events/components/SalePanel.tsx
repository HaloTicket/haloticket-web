import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiBell, FiCalendar, FiMapPin } from "react-icons/fi";
import { LuBellRing } from "react-icons/lu";
import { Link, useNavigate } from "react-router-dom";
import { getKeycloakSession } from "@/services/keycloakSession";
import { saleApi, type SaleWindow } from "@/services/saleApi";
import { PATHS } from "@/routes/paths";
import "./sales.css";

function countdownParts(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, "0"));
}

function SaleCountdown({ deadline }: { deadline: number }) {
  const { t } = useTranslation();
  const [remaining, setRemaining] = useState(() => deadline - Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const left = deadline - Date.now();
      setRemaining(left);
      if (left <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const units = [t("Ngày"), t("Giờ"), t("Phút"), t("Giây")];
  return <div className="sale-clock" role="timer" aria-label={t("Bắt đầu mở bán sau")}>
    {countdownParts(remaining).map((value, index) => <div key={units[index]}>
      <strong>{value}</strong><span>{units[index]}</span>
    </div>)}
  </div>;
}

function Reminder({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const loggedIn = getKeycloakSession().isAuthenticated();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(loggedIn);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    saleApi.subscribed(id).then(value => { if (active) setEnabled(value); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [id, loggedIn]);

  async function toggle() {
    if (!loggedIn) {
      sessionStorage.setItem("haloticket_auth_redirect", PATHS.EVENT_DETAIL(id));
      navigate(PATHS.LOGIN);
      return;
    }
    setBusy(true);
    try {
      setEnabled(await (enabled ? saleApi.cancel(id) : saleApi.subscribe(id)));
      setError(false);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <>
    <button className="sale-action" type="button" aria-pressed={enabled} disabled={busy} onClick={toggle}
      title={enabled ? t("Hủy nhắc nhở") : undefined}>
      {enabled ? <LuBellRing aria-hidden /> : <FiBell aria-hidden />}
      {busy ? t("Đang tải...") : enabled ? t("Đã đặt nhắc nhở") : t("Nhắc tôi")}
    </button>
    {error && <span role="alert" className="text-xs text-amber-200">{t("Không thể cập nhật nhắc nhở. Vui lòng thử lại.")}</span>}
  </>;
}

export function SalePanel({ sale, offset, hero = false }: { sale: SaleWindow; offset: number; hero?: boolean }) {
  const { t, i18n } = useTranslation();
  const Title = hero ? "h1" : "h3";
  const date = sale.open ? sale.startsAt : sale.opensAt;
  const locale = i18n.language.startsWith("vi") ? "vi-VN" : "en-US";
  const image = sale.bannerUrl || sale.thumbnailUrl;
  return <div className={hero ? "sale-panel sale-hero" : "sale-panel"}>
    {image && <img src={image} alt="" className="sale-banner" />}
    <div className="sale-copy">
      <span className="sale-badge">{sale.open ? t("Mới mở bán") : t("Sắp mở bán")}</span>
      <Title className="line-clamp-2 font-extrabold leading-tight">{sale.title}</Title>
      {sale.locationName && <p><FiMapPin aria-hidden /><span className="truncate">{sale.locationName}</span></p>}
      {date && <p><FiCalendar aria-hidden /><span>{!sale.open && t("Mở bán lúc") + " "}
        {new Intl.DateTimeFormat(locale, { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
          hourCycle: "h23", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(date))}</span></p>}
      {sale.open ? <>
        <strong className="text-lg">{sale.minPrice === 0 ? t("Miễn phí") :
          t("Từ {{price}}", { price: new Intl.NumberFormat(locale, { style: "currency", currency: "VND" }).format(sale.minPrice!) })}</strong>
        <Link className="sale-action" to={PATHS.EVENT_DETAIL(sale.id) + "?tab=schedule"}>{t("Đặt vé")}</Link>
      </> : sale.opensAt && <>
        <SaleCountdown key={sale.opensAt} deadline={Date.parse(sale.opensAt) - offset} />
        <Reminder key={sale.id} id={sale.id} />
      </>}
    </div>
  </div>;
}
