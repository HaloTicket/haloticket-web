import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { aiApi } from "@/services/aiApi";
import type { RiskAgreementResponse } from "@/types/ai";

export interface SesiScanAgreementCardProps {
  refreshNonce?: number;
}

const PERIOD_OPTIONS = [7, 30, 90] as const;

/**
 * Thẻ thống kê mức độ đồng thuận giữa đánh giá rủi ro SesiScan và quyết định kiểm duyệt của Admin.
 * Tái sử dụng công thức hiện có (`agree / (agree + disagree)`), loại trừ mức trung bình và hồ sơ chưa quyết định.
 * Khi không có đủ dữ liệu hiển thị "Chưa có dữ liệu" thay vì 100%.
 */
export function SesiScanAgreementCard({ refreshNonce = 0 }: SesiScanAgreementCardProps) {
  const { t } = useTranslation();
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<RiskAgreementResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async (selectedDays: number) => {
    setState("loading");
    try {
      const res = await aiApi.getRiskAgreement(selectedDays);
      setData(res);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setState("loading");
      void aiApi
        .getRiskAgreement(days)
        .then((res) => {
          if (!active) return;
          setData(res);
          setState("ready");
        })
        .catch(() => {
          if (!active) return;
          setState("error");
        });
    });
    return () => {
      active = false;
    };
  }, [days, refreshNonce]);

  const agree = data?.agree ?? 0;
  const disagree = data?.disagree ?? 0;
  const neutral = data?.neutral ?? 0;
  const pending = data?.pending ?? 0;
  const counted = agree + disagree;
  const hasEnoughData = state === "ready" && data !== null && counted > 0;
  const rate = hasEnoughData ? Math.round((agree / counted) * 100) : null;

  // Tham số SVG Donut
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const agreeArc = hasEnoughData ? (agree / counted) * circumference : 0;
  const disagreeArc = hasEnoughData ? (disagree / counted) * circumference : 0;

  return (
    <section
      aria-label={t("Đồng thuận SesiScan và Admin")}
      data-testid="agreement-card"
      className="blog-management-panel flex h-full flex-col justify-between space-y-4 p-4 sm:p-5"
    >
      <div className="space-y-4">
        {/* Header + bộ lọc khoảng thời gian */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
            <ShieldCheck className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t("Đồng thuận SesiScan và Admin")}</span>
          </h2>

          <label htmlFor="sesiscan-agreement-period" className="inline-flex items-center gap-1.5">
            <span className="sr-only">{t("Khoảng thời gian")}</span>
            <select
              id="sesiscan-agreement-period"
              name="period"
              aria-label={t("Khoảng thời gian đồng thuận")}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="blog-management-control cursor-pointer text-xs font-semibold app-text-main"
            >
              {PERIOD_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {t("{{days}} ngày qua", { days: option })}
                </option>
              ))}
            </select>
          </label>
        </div>

        {state === "loading" && !data ? (
          <div role="status" aria-busy="true" className="flex items-center gap-6 py-4">
            <div className="size-28 shrink-0 animate-pulse rounded-full bg-slate-100 dark:bg-zinc-800/60" />
            <div className="flex-1 space-y-2.5">
              <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/60" />
              <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/60" />
              <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/60" />
            </div>
          </div>
        ) : state === "error" && !data ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs dark:border-rose-800/70 dark:bg-rose-950/40"
          >
            <span className="font-semibold text-rose-700 dark:text-rose-300">
              {t("Không tải được dữ liệu đồng thuận SesiScan.")}
            </span>
            <button
              type="button"
              onClick={() => void load(days)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:text-rose-300"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>{t("Thử lại")}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            {/* Biểu đồ Donut */}
            <div className="relative flex size-32 shrink-0 items-center justify-center">
              <svg viewBox="0 0 112 112" className="size-full -rotate-90" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-slate-100 dark:text-zinc-800"
                />
                {hasEnoughData && agreeArc > 0 && (
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="12"
                    strokeLinecap={disagreeArc > 0 ? "butt" : "round"}
                    strokeDasharray={`${agreeArc} ${circumference}`}
                  />
                )}
                {hasEnoughData && disagreeArc > 0 && (
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="12"
                    strokeDasharray={`${disagreeArc} ${circumference}`}
                    strokeDashoffset={-agreeArc}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
                {rate !== null ? (
                  <>
                    <span className="text-2xl font-extrabold leading-none tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                      {rate}%
                    </span>
                    <span className="mt-1 text-[11px] font-semibold app-text-muted">
                      {t("Đồng thuận")}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] font-bold leading-tight app-text-muted">
                    {t("Chưa có dữ liệu")}
                  </span>
                )}
              </div>
            </div>

            {/* Bảng thống kê 4 dòng */}
            <dl className="w-full min-w-0 flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="app-text-muted">{t("Hồ sơ đồng thuận")}</dt>
                <dd className="font-extrabold tabular-nums app-text-main">
                  {agree}/{counted}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="app-text-muted">{t("Không đồng thuận")}</dt>
                <dd className="font-extrabold tabular-nums app-text-main">{disagree}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="app-text-muted">{t("Mức trung bình không tính")}</dt>
                <dd className="font-extrabold tabular-nums app-text-main">{neutral}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="app-text-muted">{t("Chưa có quyết định")}</dt>
                <dd className="font-extrabold tabular-nums app-text-main">{pending}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>

      {/* Chú thích & Liên kết */}
      <div className="space-y-2.5 border-t app-border pt-3">
        <p className="flex items-start gap-1.5 text-[11px] leading-snug app-text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("SesiScan hỗ trợ đánh giá rủi ro. Quyết định kiểm duyệt cuối cùng thuộc về Admin.")}</span>
        </p>
        <Link
          to={PATHS.ADMIN_AI_ANALYTICS}
          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
        >
          <span>{t("Xem phân tích chi tiết")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
