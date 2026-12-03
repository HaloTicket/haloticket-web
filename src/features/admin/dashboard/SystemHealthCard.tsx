import { Link } from "react-router-dom";
import { Activity, ArrowRight, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import type { SystemServiceStatus } from "@/types/ai";

export interface SystemHealthCardProps {
  services: SystemServiceStatus[] | null;
  state: "loading" | "ready" | "error";
  onRetry: () => void;
}

/**
 * Thẻ giám sát tóm tắt Sức khỏe hệ thống: đồng bộ dữ liệu thực tế từ `/admin/system-health`
 * (cùng nguồn với trạng thái Microservices trên Sidebar), đổi màu theo mức độ lỗi và không bao giờ
 * mặc định toàn bộ dịch vụ đang hoạt động khi mất kết nối.
 */
export function SystemHealthCard({ services, state, onRetry }: SystemHealthCardProps) {
  const { t } = useTranslation();

  const total = services?.length ?? 0;
  const up = services?.filter((s) => s.status === "UP").length ?? 0;
  const downList = services?.filter((s) => s.status !== "UP") ?? [];
  const down = downList.length;
  const hasData = state === "ready" && total > 0;
  const percent = hasData ? Math.round((up / total) * 100) : 0;

  const isAllUp = hasData && down === 0;
  const isCritical = hasData && up === 0;

  const ratioTone = !hasData
    ? "app-text-muted"
    : isAllUp
      ? "text-emerald-600 dark:text-emerald-400"
      : isCritical
        ? "text-rose-600 dark:text-rose-400"
        : "text-amber-600 dark:text-amber-400";

  const barTone = !hasData
    ? "bg-slate-300 dark:bg-zinc-600"
    : isAllUp
      ? "bg-emerald-500"
      : isCritical
        ? "bg-rose-500"
        : "bg-amber-500";

  return (
    <section
      aria-label={t("Sức khỏe hệ thống")}
      data-testid="kpi-services"
      className="blog-management-panel flex h-full flex-col justify-between space-y-4 p-4 sm:p-5"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
            <Activity className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t("Sức khỏe hệ thống")}</span>
          </h2>
        </div>

        {state === "loading" && !services ? (
          <div role="status" aria-busy="true" className="space-y-3 py-2">
            <div className="h-9 w-36 animate-pulse rounded-md bg-slate-100 dark:bg-zinc-800/60" />
            <div className="h-2.5 w-full animate-pulse rounded-full bg-slate-100 dark:bg-zinc-800/60" />
            <div className="h-14 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
          </div>
        ) : state === "error" || !hasData ? (
          <div
            role="alert"
            className="space-y-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs dark:border-amber-800/60 dark:bg-amber-950/30"
          >
            <p className="font-bold text-amber-800 dark:text-amber-300">
              {t("Chưa xác định · Không thể kết nối giám sát hệ thống")}
            </p>
            <p className="app-text-muted">
              {t("Dữ liệu giám sát hiện không khả dụng. Vui lòng thử lại hoặc mở trang Giám sát hệ thống.")}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-300 px-3 py-1 font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-900/40"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>{t("ai.action.retry")}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Tỷ lệ dịch vụ hoạt động */}
            <div className="flex flex-wrap items-baseline gap-2">
              <span className={`text-3xl font-extrabold tracking-tight tabular-nums ${ratioTone}`}>
                {up}/{total}
              </span>
              <span className="text-xs font-medium app-text-muted">
                {t("Dịch vụ hoạt động")}
              </span>
            </div>

            {/* Thanh tiến trình */}
            <div
              role="progressbar"
              aria-label={t("Tỷ lệ dịch vụ đang hoạt động")}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={up}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                style={{ width: `${Math.max(up > 0 ? 4 : 0, percent)}%` }}
              />
            </div>

            {/* Chi tiết đang hoạt động / không hoạt động */}
            <div className="space-y-2 border-t app-border pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium app-text-main">
                  <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span>{t("Đang hoạt động")}</span>
                </span>
                <span className="font-extrabold tabular-nums app-text-main">{up}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium app-text-muted">
                  <span
                    className={`size-2 rounded-full ${down > 0 ? "bg-rose-500" : "bg-slate-400 dark:bg-zinc-500"}`}
                    aria-hidden="true"
                  />
                  <span>{t("Không hoạt động")}</span>
                </span>
                <span
                  className={`font-extrabold tabular-nums ${
                    down > 0 ? "text-rose-600 dark:text-rose-400" : "app-text-main"
                  }`}
                >
                  {down}
                </span>
              </div>
            </div>

            {down > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300">
                {t("ai.dash.kpi.servicesDown", {
                  names: downList.map((s) => s.name).join(", "),
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t app-border pt-3">
        <Link
          to={PATHS.ADMIN_SYSTEM_MONITORING}
          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
        >
          <span>{t("Giám sát hệ thống")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
