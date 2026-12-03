import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { getLocale } from "@/i18n";
import type { DashboardAlertItem } from "./dashboardUtils";

export interface DashboardAlertSectionProps {
  latePaymentsCount: number | null;
  paidWithoutTicketsCount: number | null;
  stockDiscrepanciesCount: number | null;
  countsLoading?: boolean;
  alerts: DashboardAlertItem[];
  alertsLoading?: boolean;
  unavailableSources: string[];
  error: boolean;
  onRetry: () => void;
}

const SEVERITY_BADGE: Record<DashboardAlertItem["severity"], { labelKey: string; className: string }> = {
  CRITICAL: {
    labelKey: "Khẩn cấp",
    className:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300",
  },
  WARNING: {
    labelKey: "Cảnh báo",
    className:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300",
  },
  INFO: {
    labelKey: "Lưu ý",
    className:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300",
  },
};

function formatCount(value: number | null): string | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString(getLocale())
    : null;
}

/**
 * Khu vực "Cần chú ý" toàn chiều rộng:
 * - Hàng 3 chỉ số tách biệt (Thanh toán cần xử lý, Đơn hàng thiếu vé, Hạng vé lệch kho)
 * - Danh sách tối đa 3 cảnh báo ưu tiên theo quy tắc nghiệp vụ (có hỗ trợ xem tất cả nếu nhiều hơn 3)
 */
export function DashboardAlertSection({
  latePaymentsCount,
  paidWithoutTicketsCount,
  stockDiscrepanciesCount,
  countsLoading = false,
  alerts,
  alertsLoading = false,
  unavailableSources,
  error,
  onRetry,
}: DashboardAlertSectionProps) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);

  const statTiles = [
    {
      id: "late",
      label: t("Thanh toán cần xử lý"),
      value: latePaymentsCount,
      to: `${PATHS.ADMIN_RECONCILIATION}?tab=exceptions`,
      toneClass:
        typeof latePaymentsCount === "number" && latePaymentsCount > 0
          ? "text-rose-600 dark:text-rose-400"
          : "app-text-main",
    },
    {
      id: "paid-no-tickets",
      label: t("Đơn hàng thiếu vé"),
      value: paidWithoutTicketsCount,
      to: `${PATHS.ADMIN_RECONCILIATION}?tab=paid`,
      toneClass:
        typeof paidWithoutTicketsCount === "number" && paidWithoutTicketsCount > 0
          ? "text-rose-600 dark:text-rose-400"
          : "app-text-main",
    },
    {
      id: "stock",
      label: t("Hạng vé lệch kho"),
      value: stockDiscrepanciesCount,
      to: `${PATHS.ADMIN_RECONCILIATION}?tab=stock`,
      toneClass:
        typeof stockDiscrepanciesCount === "number" && stockDiscrepanciesCount > 0
          ? "text-amber-600 dark:text-amber-400"
          : "app-text-main",
    },
  ];

  const visibleAlerts = showAll ? alerts : alerts.slice(0, 3);

  return (
    <section aria-label={t("Cần chú ý")} className="blog-management-panel space-y-3.5 p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
          <AlertTriangle className="size-4 text-amber-500" aria-hidden="true" />
          <span>{t("Cần chú ý")}</span>
        </h2>
        <Link
          to={PATHS.ADMIN_RECONCILIATION}
          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
        >
          <span>{t("Đối soát đơn hàng")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* 3 chỉ số nhỏ nội bộ (không cộng gộp thành một bộ đếm duy nhất) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {statTiles.map((tile) => {
          const formatted = formatCount(tile.value);
          return (
            <Link
              key={tile.id}
              to={tile.to}
              data-testid={`kpi-${tile.id}`}
              className="admin-dashboard-attention-tile"
            >
              <span className="text-xs font-semibold app-text-muted">{tile.label}</span>
              {countsLoading && formatted === null ? (
                <div
                  aria-hidden="true"
                  className="h-7 w-14 animate-pulse rounded bg-slate-200 dark:bg-zinc-700"
                />
              ) : (
                <strong
                  className={`tabular-nums tracking-tight ${
                    formatted === null
                      ? "text-sm font-semibold text-slate-400 dark:text-zinc-500"
                      : `text-xl font-extrabold sm:text-2xl ${tile.toneClass}`
                  }`}
                >
                  {formatted ?? t("ai.dash.noData")}
                </strong>
              )}
            </Link>
          );
        })}
      </div>

      {/* Danh sách cảnh báo ưu tiên */}
      {alertsLoading && alerts.length === 0 ? (
        <div role="status" aria-busy="true" className="space-y-2">
          <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
          <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
        </div>
      ) : error && alerts.length === 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs dark:border-rose-800/70 dark:bg-rose-950/40"
        >
          <span className="font-semibold text-rose-700 dark:text-rose-300">
            {t("ai.attn.error")}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-900/40"
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            <span>{t("ai.action.retry")}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {alerts.length === 0 && unavailableSources.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed app-border py-4 text-xs font-semibold app-text-muted">
              <CheckCircle2 className="size-4 text-emerald-500" aria-hidden="true" />
              <span>{t("Không có vấn đề cần xử lý")}</span>
            </div>
          ) : (
            <>
              <ul className="space-y-2">
                {visibleAlerts.map((item) => {
                  const badge = SEVERITY_BADGE[item.severity];
                  return (
                    <li
                      key={item.id}
                      data-testid="dashboard-alert-item"
                      className="admin-dashboard-alert-row"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                        <span
                          data-priority={item.severity}
                          className={`mt-0.5 shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:mt-0 ${badge.className}`}
                        >
                          {t(badge.labelKey)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="truncate text-xs font-extrabold app-text-main sm:text-[13px]">
                            {item.title}
                          </p>
                          <p className="text-xs leading-snug app-text-muted [overflow-wrap:anywhere]">
                            {item.detail}
                          </p>
                        </div>
                      </div>

                      <Link
                        to={item.link}
                        className="blog-management-control blog-management-button shrink-0 self-start text-xs font-bold text-blue-600 hover:border-blue-500 sm:self-center dark:text-blue-400"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {alerts.length > 3 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="cursor-pointer font-bold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {showAll
                      ? t("Thu gọn cảnh báo")
                      : t("Xem tất cả cảnh báo ({{count}})", { count: alerts.length })}
                  </button>
                  <Link
                    to={PATHS.ADMIN_RECONCILIATION}
                    className="font-semibold app-text-muted hover:text-blue-600 hover:underline dark:hover:text-blue-400"
                  >
                    {t("Mở trang Đối soát đơn hàng →")}
                  </Link>
                </div>
              )}
            </>
          )}

          {unavailableSources.length > 0 && (
            <div
              role="note"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300"
            >
              <span>
                {t("ai.attn.sourcesDown", { names: unavailableSources.join(", ") })}
              </span>
              <button
                type="button"
                onClick={onRetry}
                className="cursor-pointer underline hover:opacity-80"
              >
                {t("ai.action.retry")}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
