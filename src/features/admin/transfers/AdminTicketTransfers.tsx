import { useCallback, useEffect, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChartNoAxesColumnIncreasing, CircleAlert, Gift, Settings, Ticket } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { adminTransferApi } from "@/services/adminTransferApi";
import { TransferListTab } from "./TransferListTab";
import { TransferOverviewTab } from "./TransferOverviewTab";
import { TransferPolicyTab } from "./TransferPolicyTab";
import { transferChangedEvent, type Translate } from "./transferPresentation";
import { useTransferRequest } from "./useTransferRequest";
import "@/components/blog/management/blogManagement.css";
import "../reports/adminReports.css";
import "./adminTransfers.css";

const tabs = [
  { id: "overview", vi: "Tổng quan", en: "Overview", icon: ChartNoAxesColumnIncreasing },
  { id: "listings", vi: "Bán lại vé", en: "Resale", icon: Ticket },
  { id: "gifts", vi: "Tặng vé", en: "Gifts", icon: Gift },
  { id: "issues", vi: "Cần xử lý", en: "Needs review", icon: CircleAlert },
  { id: "policy", vi: "Cấu hình", en: "Settings", icon: Settings },
] as const;
type Tab = typeof tabs[number]["id"];

export default function AdminTicketTransfers() {
  const { i18n } = useTranslation();
  const t: Translate = (vi, en) => i18n.language.startsWith("en") ? en : vi;
  const [search, setSearch] = useSearchParams();
  const active = tabs.find((tab) => tab.id === search.get("tab"))?.id ?? "overview";
  const eventId = search.get("eventId") ?? "";
  const request = useCallback((signal: AbortSignal) => adminTransferApi.issueCount(signal), []);
  const count = useTransferRequest(request);
  const refreshCount = count.refresh;
  useEffect(() => {
    window.addEventListener(transferChangedEvent, refreshCount);
    return () => window.removeEventListener(transferChangedEvent, refreshCount);
  }, [refreshCount]);

  function selectTab(tab: Tab, event = eventId) {
    const params = new URLSearchParams();
    if (tab !== "overview") params.set("tab", tab);
    if (event && (tab === "listings" || tab === "gifts" || tab === "issues")) params.set("eventId", event);
    setSearch(params);
  }
  function onKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length :
      event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (next == null) return;
    event.preventDefault();
    const tab = tabs[next].id;
    document.getElementById("admin-transfer-tab-" + tab)?.focus();
    selectTab(tab);
  }

  return <div className="blog-management-workspace admin-transfer-page space-y-4">
    <header>
      <nav aria-label={t("Đường dẫn", "Breadcrumb")} className="transfer-breadcrumb">
        <Link to={PATHS.ADMIN_EVENT_MANAGEMENT}>{t("Sự kiện & Vé", "Events & tickets")}</Link>
        <span aria-hidden="true">/</span><span aria-current="page">{t("Chuyển nhượng vé", "Ticket transfers")}</span>
      </nav>
      <h1 className="blog-management-page-title mt-2">{t("Chuyển nhượng vé", "Ticket transfers")}</h1>
      <p className="mt-1 text-sm app-text-muted">{t("Quản lý hoạt động bán lại, tặng vé và chính sách chuyển nhượng trên toàn hệ thống.", "Manage ticket resale, gifting and transfer policies across the platform.")}</p>
    </header>
    <div className="report-tabs-bar">
      <nav role="tablist" aria-label={t("Chuyển nhượng vé", "Ticket transfers")} className="report-tabs-nav">
        {tabs.map(({ id, vi, en, icon: Icon }, index) => <button key={id} type="button" role="tab" data-blog-page-tab=""
          id={"admin-transfer-tab-" + id} aria-controls={active === id ? "admin-transfer-tabpanel" : undefined} aria-selected={active === id}
          tabIndex={active === id ? 0 : -1} onClick={() => selectTab(id)} onKeyDown={(event) => onKey(event, index)}>
          <Icon className="size-4 shrink-0" aria-hidden="true" /><span>{t(vi, en)}</span>
          {id === "issues" && count.data && count.data.openCount > 0 && <span className="transfer-issue-count">{count.data.openCount}</span>}
        </button>)}
      </nav>
    </div>
    <div key={active} id="admin-transfer-tabpanel" role="tabpanel" aria-labelledby={"admin-transfer-tab-" + active} className="min-w-0 space-y-4">
      {active === "overview" ? <TransferOverviewTab t={t} onEvent={(id) => selectTab("listings", id)} /> :
        active === "policy" ? <TransferPolicyTab t={t} /> :
          <TransferListTab key={active + eventId} kind={active} eventId={eventId} t={t} />}
    </div>
  </div>;
}
