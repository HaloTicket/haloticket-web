import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface DashboardSectionProps {
  title: string;
  icon: ReactNode;
  rightSlot?: ReactNode;
  children: ReactNode;
}

/** Khối tiêu đề và nội dung chuẩn cho từng nhóm thẻ trên Dashboard Admin. */
export function DashboardSection({ title, icon, rightSlot, children }: DashboardSectionProps) {
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
          <span className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true">
            {icon}
          </span>
          <span>{title}</span>
        </h2>
        {rightSlot}
      </div>
      {children}
    </section>
  );
}

export interface DashboardMetricCardProps {
  id: string;
  title: string;
  value: string | null;
  loading?: boolean;
  to: string;
  icon: ReactNode;
  iconWrapClass: string;
  valueClass?: string;
}

/**
 * Thẻ KPI đồng nhất kích thước và cấu trúc cho cả hai nhóm:
 * Công việc chờ xử lý và Hoạt động hệ thống.
 * Giá trị `null` khi đã tải xong luôn hiển thị "Không có dữ liệu", không bao giờ tự suy diễn thành 0.
 */
export function DashboardMetricCard({
  id,
  title,
  value,
  loading = false,
  to,
  icon,
  iconWrapClass,
  valueClass = "app-text-main",
}: DashboardMetricCardProps) {
  const { t } = useTranslation();

  return (
    <Link
      to={to}
      data-testid={`kpi-${id}`}
      className="blog-management-panel admin-dashboard-metric-card group"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          aria-hidden="true"
          className={`grid size-10 shrink-0 place-items-center rounded-xl border ${iconWrapClass}`}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-xs font-semibold app-text-muted">{title}</span>
          {loading && value === null ? (
            <div
              aria-hidden="true"
              className="mt-1 h-7 w-20 animate-pulse rounded-md bg-slate-200 dark:bg-zinc-700"
            />
          ) : (
            <strong
              className={`block truncate tracking-tight tabular-nums ${
                value === null
                  ? "text-sm font-semibold text-slate-400 dark:text-zinc-500"
                  : `text-xl font-extrabold sm:text-2xl ${valueClass}`
              }`}
            >
              {value ?? t("ai.dash.noData")}
            </strong>
          )}
        </div>
      </div>
      <ArrowUpRight
        className="size-4 shrink-0 text-blue-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-blue-400"
        aria-hidden="true"
      />
    </Link>
  );
}
