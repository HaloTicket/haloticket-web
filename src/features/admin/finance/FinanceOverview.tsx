import { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AdminFinanceSummary, AdminPayoutRow } from "@/types";
import { FinanceCharts } from "@/features/organizer/finance/FinanceInsights";
import { payoutSlices } from "@/features/organizer/finance/financeChartData";
import { money, type PayoutFilter } from "./adminPayoutPresentation";

export function FinanceOverview({ summary, payouts, filter, loading, summaryError, onSelect, onRefresh }: {
  summary: AdminFinanceSummary | null;
  payouts: AdminPayoutRow[] | null;
  filter: PayoutFilter;
  loading: boolean;
  summaryError: boolean;
  onSelect: (filter: PayoutFilter) => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const chartsId = useId();
  const transferBars = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const payout of payouts ?? []) {
      if (payout.status !== "COMPLETED" || !payout.transferredAt) continue;
      const amount = Number(payout.netAmount);
      const key = payout.transferredAt.slice(0, 10);
      if (!Number.isFinite(amount) || !Number.isFinite(Date.parse(key))) continue;
      byDate.set(key, (byDate.get(key) ?? 0) + amount);
    }
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([day, first]) => ({
      label: new Date(`${day}T00:00:00`).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }),
      first,
    }));
  }, [payouts]);
  const slices = useMemo(() => payoutSlices(payouts ?? []), [payouts]);
  const metrics = [
    { label: "Đang giữ / xử lý", value: money(summary?.processingAmount), tone: "text-amber-700 dark:text-amber-300", group: "HELD" },
    { label: "Đã chi trả", value: money(summary?.paidAmount), tone: "text-emerald-700 dark:text-emerald-400", group: "COMPLETED" },
    { label: "Chờ xử lý", value: summary ? (summary.countsByStatus?.PENDING ?? 0).toLocaleString("vi-VN") : "—", tone: "text-rose-700 dark:text-rose-300", group: "PENDING" },
  ] as const;

  return <>
    <div className="grid gap-3 sm:grid-cols-3" aria-busy={loading} role="group" aria-label={t("Tổng quan tài chính")}>
      {metrics.map(metric => (
        <button key={metric.group} type="button" aria-pressed={filter === metric.group} disabled={!payouts}
          onClick={() => onSelect(filter === metric.group ? "ALL" : metric.group)}
          className="blog-management-panel min-w-0 cursor-pointer p-4 text-left hover:border-brand-primary aria-pressed:border-brand-primary disabled:cursor-default sm:p-5">
          <span className="block text-sm font-semibold app-text-main">{t(metric.label)}</span>
          <strong className={`mt-2 block text-xl font-extrabold tabular-nums sm:text-2xl ${metric.tone}`}>{metric.value}</strong>
        </button>
      ))}
    </div>
    {summaryError && <div role="alert" className="blog-management-panel flex flex-wrap items-center gap-2 p-3 text-sm">
      <span>{t("Không tải được số liệu tổng hợp.")}</span>
      <button type="button" onClick={onRefresh} className="app-text-brand underline">{t("Thử lại")}</button>
    </div>}
    <section className="blog-management-panel p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold tracking-tight sm:text-lg">{t("Thống kê giải ngân")}</h2>
        <button type="button" className="blog-management-control blog-management-button"
          aria-expanded={expanded} aria-controls={chartsId} onClick={() => setExpanded(open => !open)}>
          {t(expanded ? "Thu gọn" : "Mở rộng")}
          <ChevronDown size={15} aria-hidden="true" className={expanded ? "rotate-180" : undefined} />
        </button>
      </div>
      <div id={chartsId} hidden={!expanded}>
        {expanded && <div className="mt-2 border-t app-border">
          {payouts ? <FinanceCharts embedded bars={transferBars} slices={slices.map(slice => ({ ...slice, name: t(slice.name) }))}
            title={t("Giải ngân theo ngày")} subtitle={t("Các ngày có giao dịch chuyển tiền đã được xác nhận")} series={[t("Đã chi trả")]} />
            : <p className="p-3 text-sm app-text-muted">{t(loading ? "Đang tải dữ liệu…" : "Chưa tải được dữ liệu giải ngân.")}</p>}
        </div>}
      </div>
    </section>
  </>;
}
