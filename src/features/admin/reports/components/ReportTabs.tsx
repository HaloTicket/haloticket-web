import {
  BarChart3,
  CalendarDays,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  ShoppingCart,
  Ticket,
  Wallet,
} from "lucide-react";
import type { ReportTabKey } from "@/services/adminReportsApi";
import { useReportTranslation } from "./useReportTranslation";

interface ReportTabItem {
  key: ReportTabKey;
  label: string;
  icon: typeof BarChart3;
}

const REPORT_TABS: readonly ReportTabItem[] = [
  { key: "overview", label: "Tổng quan", icon: BarChart3 },
  { key: "revenue", label: "Doanh thu", icon: Wallet },
  { key: "tickets", label: "Bán vé", icon: Ticket },
  { key: "orders", label: "Đơn hàng", icon: ShoppingCart },
  { key: "events", label: "Sự kiện", icon: CalendarDays },
  { key: "checkin", label: "Check-in", icon: QrCode },
];

export interface ReportTabsProps {
  activeTab: ReportTabKey;
  onSelectTab: (tab: ReportTabKey) => void;
  exportingReport: boolean;
  canExportReport: boolean;
  onExportReport: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function ReportTabs({
  activeTab,
  onSelectTab,
  exportingReport,
  canExportReport,
  onExportReport,
  onRefresh,
  refreshing = false,
}: ReportTabsProps) {
  const { t } = useReportTranslation();

  return (
    <div className="report-tabs-bar">
      <nav role="tablist" aria-label={t("Báo cáo & thống kê")} className="report-tabs-nav">
        {REPORT_TABS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              id={`report-tab-${key}`}
              aria-selected={active}
              data-blog-page-tab=""
              onClick={() => onSelectTab(key)}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(label)}</span>
            </button>
          );
        })}
      </nav>

      <div className="mb-1.5 ml-auto flex items-center gap-2">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="blog-management-control blog-management-button transition-colors"
          >
            <RefreshCw
              className={`size-4 ${refreshing ? "motion-safe:animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{t("Làm mới")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onExportReport}
          disabled={exportingReport || !canExportReport}
          className="blog-management-control blog-management-button blog-management-create transition-colors"
        >
          {exportingReport ? (
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          <span>{exportingReport ? t("Đang xuất…") : t("Xuất báo cáo")}</span>
        </button>
      </div>
    </div>
  );
}
