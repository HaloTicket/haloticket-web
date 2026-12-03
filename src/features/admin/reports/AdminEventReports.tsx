import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import type { ReportTabKey } from "@/services/adminReportsApi";
import {
  buildReportSearchQuery,
  defaultSortForTab,
  hcmToday,
  parseReportStateFromSearch,
  reportRequestError,
  shiftDate,
  type SharedReportUrlState,
} from "@/utils/reportUtils";
import { ReportTabs } from "./components/ReportTabs";
import { useReportTranslation } from "./components/useReportTranslation";
import { CheckinReportTab } from "./tabs/CheckinReportTab";
import { EventsReportTab } from "./tabs/EventsReportTab";
import { OrdersReportTab } from "./tabs/OrdersReportTab";
import { OverviewReportTab } from "./tabs/OverviewReportTab";
import { RevenueReportTab } from "./tabs/RevenueReportTab";
import { TicketsReportTab } from "./tabs/TicketsReportTab";
import "@/components/blog/management/blogManagement.css";
import "./adminReports.css";

/** Trang Báo cáo & thống kê dành cho Admin: 6 tab nghiệp vụ đồng bộ URL, chỉ tải dữ liệu của tab đang chọn. */
export default function AdminEventReports() {
  const { t } = useReportTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchString = searchParams.toString();

  const state = useMemo(() => parseReportStateFromSearch(searchString), [searchString]);

  const exportHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const refreshHandlerRef = useRef<(() => void) | null>(null);
  const [canExportReport, setCanExportReport] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);

  const registerExport = useCallback(
    (fn: (() => Promise<void>) | null, ready: boolean, refreshFn?: (() => void) | null) => {
      exportHandlerRef.current = fn;
      if (refreshFn !== undefined) {
        refreshHandlerRef.current = refreshFn;
      }
      setCanExportReport(ready);
    },
    [],
  );

  const handleGlobalRefresh = useCallback(() => {
    refreshHandlerRef.current?.();
  }, []);

  const updateState = useCallback(
    (next: SharedReportUrlState) => {
      const nextQuery = buildReportSearchQuery(next);
      setSearchParams(new URLSearchParams(nextQuery), { replace: true });
    },
    [setSearchParams],
  );

  const handlePatch = useCallback(
    (patch: Partial<SharedReportUrlState>) => {
      const next: SharedReportUrlState = { ...state, ...patch };
      updateState(next);
    },
    [state, updateState],
  );

  const handleSelectTab = useCallback(
    (tab: ReportTabKey) => {
      if (tab === state.tab) return;
      const sortDef = defaultSortForTab(tab);
      const next: SharedReportUrlState = {
        ...state,
        tab,
        // Giữ kỳ báo cáo & bộ lọc chung tương thích, xóa các bộ lọc đặc thù không dùng ở tab mới
        status: "",
        ticketTypeId: tab === "tickets" ? state.ticketTypeId : "",
        showtimeId: tab === "checkin" ? state.showtimeId : "",
        gate: tab === "checkin" ? state.gate : "",
        paymentMethod: tab === "revenue" || tab === "orders" ? state.paymentMethod : "",
        minAmount: tab === "orders" ? state.minAmount : "",
        maxAmount: tab === "orders" ? state.maxAmount : "",
        location: tab === "overview" || tab === "events" ? state.location : "",
        sort: sortDef.sort,
        dir: sortDef.dir,
        page: 1,
      };
      updateState(next);
    },
    [state, updateState],
  );

  const handleReset = useCallback(() => {
    const today = hcmToday();
    const sortDef = defaultSortForTab(state.tab);
    updateState({
      tab: state.tab,
      from: shiftDate(today, -29),
      to: today,
      preset: "30d",
      q: "",
      organizerId: "",
      categoryId: "",
      eventId: "",
      status: "",
      location: "",
      paymentMethod: "",
      ticketTypeId: "",
      showtimeId: "",
      gate: "",
      minAmount: "",
      maxAmount: "",
      includeUpcoming: false,
      sort: sortDef.sort,
      dir: sortDef.dir,
      page: 1,
      size: 10,
    });
  }, [state.tab, updateState]);

  const handleExportReport = useCallback(async () => {
    const handler = exportHandlerRef.current;
    if (!handler || exportingReport) return;
    setExportingReport(true);
    try {
      await handler();
      toast.success(t("Đã xuất báo cáo thành công."));
    } catch (err) {
      toast.error(t(reportRequestError(err, true)));
    } finally {
      setExportingReport(false);
    }
  }, [exportingReport, t]);

  return (
    <section className="blog-management-workspace admin-reports-workspace min-w-0 space-y-3.5">
      {/* Page Header chuẩn ngoài card, đồng bộ Quản lý bài viết */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-brand-primary">{t("Quản lý sự kiện")}</span>
          <span aria-hidden="true" className="app-text-muted">
            /
          </span>
          <span className="app-text-main">{t("Báo cáo & thống kê")}</span>
        </div>
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{t("Báo cáo & thống kê")}</h1>
          <p className="text-sm app-text-muted">
            {t("Theo dõi doanh thu, hiệu quả bán vé, đơn hàng và tình hình hoạt động của các sự kiện trên hệ thống.")}
          </p>
        </div>
      </div>

      {/* Thanh điều hướng 6 tab + nút Làm mới & Xuất báo cáo */}
      <ReportTabs
        activeTab={state.tab}
        onSelectTab={handleSelectTab}
        exportingReport={exportingReport}
        canExportReport={canExportReport}
        onExportReport={handleExportReport}
        onRefresh={handleGlobalRefresh}
      />

      {/* Chỉ mount và tải dữ liệu cho tab đang hoạt động */}
      <div key={state.tab} role="tabpanel" aria-labelledby={`report-tab-${state.tab}`}>
        {state.tab === "overview" && (
          <OverviewReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onSwitchToEventsTab={() => handleSelectTab("events")}
            onRegisterExport={registerExport}
          />
        )}
        {state.tab === "revenue" && (
          <RevenueReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onRegisterExport={registerExport}
          />
        )}
        {state.tab === "tickets" && (
          <TicketsReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onRegisterExport={registerExport}
          />
        )}
        {state.tab === "orders" && (
          <OrdersReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onRegisterExport={registerExport}
          />
        )}
        {state.tab === "events" && (
          <EventsReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onRegisterExport={registerExport}
          />
        )}
        {state.tab === "checkin" && (
          <CheckinReportTab
            state={state}
            onPatch={handlePatch}
            onReset={handleReset}
            onRegisterExport={registerExport}
          />
        )}
      </div>
    </section>
  );
}
