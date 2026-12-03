import { X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useReportTranslation } from "./useReportTranslation";

interface ReportEventCellProps {
  title?: string | null;
  category?: string | null;
  to?: string;
}

export function ReportEventCell({ title, category, to }: ReportEventCellProps) {
  const { t } = useReportTranslation();
  const displayTitle = title || t("Sự kiện không có tên");

  const titleNode = to ? (
    <Link
      to={to}
      title={displayTitle}
      className="block truncate font-bold app-text-main hover:text-brand-primary transition-colors"
    >
      {displayTitle}
    </Link>
  ) : (
    <span title={displayTitle} className="block truncate font-bold app-text-main">
      {displayTitle}
    </span>
  );

  return (
    <div>
      {titleNode}
      {category && (
        <span className="mt-0.5 block truncate text-[11px] font-medium app-text-muted" title={category}>
          {category}
        </span>
      )}
    </div>
  );
}

export function ReportProgressBar({ percent, tone = "blue" }: { percent: number | null; tone?: "blue" | "green" }) {
  const { locale } = useReportTranslation();
  const safe = percent !== null && Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null;
  const fillColor = tone === "green" ? "bg-emerald-500" : "bg-blue-600";

  return (
    <div className="flex flex-col gap-1 min-w-[92px]">
      <div className="flex items-center justify-end text-xs font-bold tabular-nums app-text-main">
        {safe === null ? "—" : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(safe)}%`}
      </div>
      <div className="report-progress-track" aria-hidden="true">
        <div
          className={`report-progress-fill ${fillColor}`}
          style={{ width: `${safe ?? 0}%` }}
        />
      </div>
    </div>
  );
}

export function ReportWarningsBanner({
  warnings,
  scopeKey,
}: {
  warnings: string[];
  scopeKey: string;
}) {
  const { t } = useReportTranslation();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  if (!warnings.length || dismissedKey === scopeKey) return null;

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs app-text-main"
    >
      <div className="space-y-0.5">
        <p className="font-bold">{t("Dữ liệu chưa đầy đủ")}</p>
        <p className="app-text-muted">
          {warnings.map((w) => t(w)).join(" · ")}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setDismissedKey(scopeKey)}
        aria-label={t("Ẩn cảnh báo")}
        className="shrink-0 rounded p-1 app-text-muted hover:app-text-main cursor-pointer"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
