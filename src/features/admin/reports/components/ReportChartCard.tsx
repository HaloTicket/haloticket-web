import type { ReactNode } from "react";
import { AlertCircle, BarChart2, RotateCcw } from "lucide-react";
import { useReportTranslation } from "./useReportTranslation";

export interface ReportChartCardProps {
  title: string;
  subtitle?: string;
  unitLabel?: string;
  controls?: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  bodyHeightClass?: string;
  children: ReactNode;
}

export function ReportChartCard({
  title,
  subtitle,
  unitLabel,
  controls,
  footer,
  loading = false,
  error = null,
  empty = false,
  emptyMessage,
  onRetry,
  bodyHeightClass = "report-chart-body",
  children,
}: ReportChartCardProps) {
  const { t } = useReportTranslation();

  return (
    <section className="blog-management-panel report-chart-card">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold app-text-main">{title}</h2>
            {unitLabel && (
              <span className="rounded border app-border px-1.5 py-0.5 text-[10px] font-semibold app-text-muted">
                {unitLabel}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-0.5 text-xs app-text-muted">{subtitle}</p>}
        </div>
        {controls && <div className="flex flex-wrap items-center gap-1.5">{controls}</div>}
      </div>

      {loading ? (
        <div className={`${bodyHeightClass} flex flex-col justify-end gap-2 rounded-lg border border-dashed app-border p-4`} role="status">
          <div className="flex h-full items-end gap-2">
            {[45, 72, 55, 88, 64, 92, 48].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t bg-slate-200/80 dark:bg-slate-800 motion-safe:animate-pulse"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className={`${bodyHeightClass} grid place-content-center justify-items-center gap-2 rounded-lg border border-dashed app-border p-4 text-center`} role="alert">
          <AlertCircle className="size-6 text-rose-500" aria-hidden="true" />
          <p className="text-xs font-semibold app-text-main">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="blog-management-control blog-management-button text-xs">
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {t("Thử lại")}
            </button>
          )}
        </div>
      ) : empty ? (
        <div className={`${bodyHeightClass} grid place-content-center justify-items-center gap-2 rounded-lg border border-dashed app-border p-4 text-center`} role="status">
          <BarChart2 className="size-6 app-text-muted" aria-hidden="true" />
          <p className="text-xs font-medium app-text-muted">
            {emptyMessage || t("Chưa có dữ liệu biểu đồ trong kỳ này.")}
          </p>
        </div>
      ) : (
        <div className={bodyHeightClass}>{children}</div>
      )}

      {footer && <div className="mt-3 border-t app-border pt-2.5 text-xs app-text-muted">{footer}</div>}
    </section>
  );
}
