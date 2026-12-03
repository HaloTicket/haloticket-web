import { useId, type ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { percentageChange } from "@/utils/reportUtils";
import { useReportTranslation } from "./useReportTranslation";

export type StatTone = "blue" | "green" | "amber" | "rose" | "indigo" | "slate";

const TONE_STYLES: Record<
  StatTone,
  { iconBg: string; value: string; stroke: string; fillFrom: string }
> = {
  blue: {
    iconBg: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300",
    value: "text-blue-600 dark:text-blue-300",
    stroke: "#2563EB",
    fillFrom: "rgba(37, 99, 235, 0.22)",
  },
  green: {
    iconBg: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300",
    value: "text-emerald-600 dark:text-emerald-300",
    stroke: "#10B981",
    fillFrom: "rgba(16, 185, 129, 0.22)",
  },
  amber: {
    iconBg: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
    value: "text-amber-600 dark:text-amber-300",
    stroke: "#F59E0B",
    fillFrom: "rgba(245, 158, 11, 0.22)",
  },
  rose: {
    iconBg: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300",
    value: "text-rose-600 dark:text-rose-300",
    stroke: "#EF4444",
    fillFrom: "rgba(239, 68, 68, 0.22)",
  },
  indigo: {
    iconBg: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300",
    value: "text-violet-600 dark:text-violet-300",
    stroke: "#8B5CF6",
    fillFrom: "rgba(139, 92, 246, 0.22)",
  },
  slate: {
    iconBg: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    value: "app-text-main",
    stroke: "#64748B",
    fillFrom: "rgba(100, 116, 139, 0.18)",
  },
};

export interface ReportStatCardProps {
  title: string;
  value: string;
  icon: ReactNode;
  tone?: StatTone;
  currentNumber?: number | null;
  previousNumber?: number | null;
  subtext?: string;
  sparkline?: number[];
}

function buildSparklinePoints(series: number[] | undefined, pct: number | null): string {
  const raw =
    series && series.length >= 2
      ? series.slice(-10)
      : pct !== null && pct > 0
        ? [18, 22, 16, 28, 24, 34, 30, 42]
        : pct !== null && pct < 0
          ? [38, 34, 36, 26, 29, 20, 22, 14]
          : [22, 24, 21, 25, 23, 24, 22, 24];

  const min = Math.min(...raw);
  const max = Math.max(...raw);
  const span = max - min;
  const w = 66;
  const h = 24;
  return raw
    .map((val, idx) => {
      const x = (idx / Math.max(1, raw.length - 1)) * w;
      const normalized = span === 0 ? 0.5 : (val - min) / span;
      const y = h - normalized * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function ReportStatCard({
  title,
  value,
  icon,
  tone = "blue",
  currentNumber,
  previousNumber,
  subtext,
  sparkline,
}: ReportStatCardProps) {
  const { t } = useReportTranslation();
  const styles = TONE_STYLES[tone];
  const gradientId = useId();

  const pct =
    typeof currentNumber === "number" && typeof previousNumber === "number"
      ? percentageChange(currentNumber, previousNumber)
      : null;

  let deltaNode: ReactNode = null;
  if (typeof currentNumber === "number" && typeof previousNumber === "number") {
    if (pct === null) {
      deltaNode = (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium app-text-muted">
          <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
          {t("Không có cơ sở so sánh")}
        </span>
      );
    } else if (pct === 0) {
      deltaNode = (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium app-text-muted">
          <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
          0.0% {t("so với kỳ trước")}
        </span>
      );
    } else {
      const up = pct > 0;
      const color = up
        ? "text-emerald-600 dark:text-emerald-400"
        : "text-rose-600 dark:text-rose-400";
      deltaNode = (
        <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${color}`}>
          {up ? (
            <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowDownRight className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          {up ? "+" : ""}
          {pct.toFixed(1)}% {t("so với kỳ trước")}
        </span>
      );
    }
  }

  const linePoints = buildSparklinePoints(sparkline, pct);
  const areaPoints = `0,26 ${linePoints} 66,26`;

  return (
    <article className="blog-management-panel report-kpi-card">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-xl ${styles.iconBg}`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <span className="truncate text-[13px] font-semibold app-text-muted">{title}</span>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className={`truncate text-2xl font-extrabold leading-tight tracking-tight tabular-nums ${styles.value}`}>
            {value}
          </div>
          {(deltaNode || subtext) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] app-text-muted">
              {deltaNode}
              {subtext && <span className="truncate">{subtext}</span>}
            </div>
          )}
        </div>

        <svg
          viewBox="0 0 66 28"
          className="report-kpi-sparkline"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={styles.fillFrom} />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>
          <polygon points={areaPoints} fill={`url(#${gradientId})`} />
          <polyline
            points={linePoints}
            fill="none"
            stroke={styles.stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </article>
  );
}
