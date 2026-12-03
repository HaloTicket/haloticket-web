import { useState } from "react";
import { ChevronDown, ChevronUp, ChevronsRight, RefreshCw, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getLocale } from "@/i18n";
import type { DashboardSummaryResponse, SystemServiceStatus } from "@/types/ai";

export interface DashboardWelcomeBannerProps {
  adminName: string;
  services: SystemServiceStatus[] | null;
  servicesState: "loading" | "ready" | "error";
  summary: DashboardSummaryResponse | null;
  summaryState: "idle" | "loading" | "ready" | "error";
  summaryError: string | null;
  onGenerateSummary: (refresh: boolean) => void;
}

/**
 * Banner chào mừng ngang đầu trang tổng quan với nền xanh Halo và đường cong nhận diện HaloTicket.
 * Chỉ gọi AI tạo tóm tắt khi Admin bấm nút, hỗ trợ thu gọn / mở rộng kết quả, loading và thử lại.
 */
export function DashboardWelcomeBanner({
  adminName,
  services,
  servicesState,
  summary,
  summaryState,
  summaryError,
  onGenerateSummary,
}: DashboardWelcomeBannerProps) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);

  const totalServices = services?.length ?? 0;
  const upServices = services?.filter((s) => s.status === "UP").length ?? 0;
  const hasRealHealth = servicesState === "ready" && totalServices > 0;
  const allUp = hasRealHealth && upServices === totalServices;
  const someDown = hasRealHealth && upServices > 0 && upServices < totalServices;

  const statusDotClass =
    servicesState === "loading" && !services
      ? "bg-blue-300 animate-pulse"
      : !hasRealHealth
        ? "bg-amber-300"
        : allUp
          ? "bg-emerald-400"
          : someDown
            ? "bg-amber-400"
            : "bg-rose-400";

  const statusText =
    servicesState === "loading" && !services
      ? t("Đang kiểm tra trạng thái dịch vụ...")
      : !hasRealHealth
        ? t("Chưa xác định trạng thái dịch vụ")
        : t("{{up}}/{{total}} dịch vụ hoạt động", { up: upServices, total: totalServices });

  const summaryTime =
    summary?.created_at && Number.isFinite(new Date(summary.created_at).getTime())
      ? new Date(summary.created_at).toLocaleString(getLocale(), {
          dateStyle: "short",
          timeStyle: "short",
        })
      : "";

  const showSummaryPanel = summaryState !== "idle";

  return (
    <section
      aria-label={t("Chào mừng quản trị viên")}
      className="admin-dashboard-banner"
    >
      {/* Đường cong Halo nhẹ nhàng theo nhận diện thương hiệu */}
      <svg
        className="admin-dashboard-banner-curves"
        viewBox="0 0 1200 180"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M 620 180 C 760 95, 930 45, 1200 20 L 1200 180 Z"
          fill="rgba(255, 255, 255, 0.06)"
        />
        <path
          d="M 760 180 C 890 110, 1030 70, 1200 58"
          fill="none"
          stroke="rgba(125, 211, 252, 0.18)"
          strokeWidth="1.5"
        />
        <circle
          cx="1090"
          cy="145"
          r="130"
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth="1"
        />
      </svg>

      <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-blue-100 uppercase">
            <ChevronsRight className="size-3 text-sky-300" aria-hidden="true" />
            <span>HALOTICKET ADMIN</span>
          </div>
          <h2 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-2xl">
            {t("Chào mừng trở lại, {{name}}!", { name: adminName })}
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100/90">
            <span>{t("Theo dõi và quản lý hoạt động hệ thống tại một nơi.")}</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <span className={`size-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
              <span>{statusText}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              onGenerateSummary(summaryState === "ready");
            }}
            disabled={summaryState === "loading"}
            className="inline-flex min-h-9.5 cursor-pointer items-center gap-2 rounded-lg border border-white/30 bg-white/12 px-3.5 text-xs font-bold text-white transition-colors hover:bg-white/20 disabled:cursor-default disabled:opacity-60"
          >
            {summaryState === "loading" ? (
              <RefreshCw className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="size-3.5 text-sky-200" aria-hidden="true" />
            )}
            <span>
              {summaryState === "ready"
                ? t("ai.dash.summary.recreate")
                : t("ai.dash.summary.create")}
            </span>
          </button>

          {summaryState === "ready" && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? t("Mở rộng tóm tắt") : t("Thu gọn tóm tắt")}
              className="inline-flex min-h-9.5 cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-white/8 px-2.5 text-xs font-semibold text-blue-100 transition-colors hover:bg-white/16 hover:text-white"
            >
              {collapsed ? (
                <>
                  <span>{t("Mở rộng")}</span>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>{t("Thu gọn")}</span>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {showSummaryPanel && (!collapsed || summaryState !== "ready") && (
        <div
          aria-live="polite"
          className="admin-dashboard-banner-summary relative z-10 max-w-4xl space-y-2 text-xs leading-relaxed text-blue-50 sm:text-sm"
        >
          <p className="text-[11px] font-bold tracking-wider text-sky-200 uppercase">
            {t("ai.dash.summary.title")}
          </p>

          {summaryState === "loading" ? (
            <p role="status" className="flex items-center gap-2 text-blue-100">
              <RefreshCw className="size-4 motion-safe:animate-spin" aria-hidden="true" />
              <span>{t("ai.dash.summary.loading")}</span>
            </p>
          ) : summaryState === "error" ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <p className="font-semibold text-rose-200">
                {t("ai.dash.summary.failed")} {summaryError}
              </p>
              <button
                type="button"
                onClick={() => onGenerateSummary(false)}
                className="cursor-pointer rounded-md border border-white/35 px-3 py-1 text-xs font-bold text-white hover:bg-white/15"
              >
                {t("ai.action.retry")}
              </button>
            </div>
          ) : summary?.summary ? (
            <div className="space-y-1.5">
              {summary.summary.split("\n\n").map((paragraph, index) => (
                <p key={index} data-testid="summary-text">
                  {paragraph}
                </p>
              ))}
              {summaryTime && (
                <p className="text-[11px] text-blue-200/90">
                  {summary.cached
                    ? t("ai.dash.summary.cached", { time: summaryTime })
                    : t("ai.dash.summary.fresh", { time: summaryTime })}
                </p>
              )}
            </div>
          ) : (
            <p role="note" className="text-amber-200">
              {t("ai.dash.summary.unverified")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
