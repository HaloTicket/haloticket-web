import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Layers, Percent, Ticket } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { PATHS } from "@/routes/paths";
import {
  exportTicketsReport,
  getTicketsReport,
  type TicketSalesRow,
  type TicketsReportResponse,
} from "@/services/adminReportsApi";
import {
  formatHcmInstant,
  formatPercent,
  formatTimelineBucket,
  groupTimelineSeries,
  hcmToday,
  formatReportPeriod,
  isValidReportPeriod,
  money,
  number,
  reportRequestError,
  type SharedReportUrlState,
  type TimelineGranularity,
} from "@/utils/reportUtils";
import { ReportChartCard } from "../components/ReportChartCard";
import { REPORT_CHART_COLORS, REPORT_TOOLTIP_STYLE } from "../components/reportChartTheme";
import { ReportDataTable, type ReportTableColumn } from "../components/ReportDataTable";
import { ReportEventCell, ReportProgressBar } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

const TIER_COLORS = [
  REPORT_CHART_COLORS.blue,
  REPORT_CHART_COLORS.green,
  REPORT_CHART_COLORS.amber,
  REPORT_CHART_COLORS.purple,
  REPORT_CHART_COLORS.cyan,
  REPORT_CHART_COLORS.indigo,
];

function tierBadgeClass(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("vip")) {
    return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
  }
  if (lower.includes("early")) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  if (lower.includes("sinh viên") || lower.includes("student")) {
    return "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300";
  }
  if (lower.includes("standard") || lower.includes("tiêu chuẩn")) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  return "app-border app-text-main bg-slate-500/5";
}

interface TicketsReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function TicketsReportTab({
  state,
  onPatch,
  onReset,
  onRegisterExport,
}: TicketsReportTabProps) {
  const { t, locale, statusText } = useReportTranslation();
  const [granularity, setGranularity] = useState<TimelineGranularity>("day");
  const [exportingExcel, setExportingExcel] = useState(false);

  const today = hcmToday();
  const validPeriod = isValidReportPeriod(state.from, state.to) && state.to <= today;

  const queryParams = useMemo(
    () => ({
      from: state.from,
      to: state.to,
      q: state.q || undefined,
      organizerId: state.organizerId || undefined,
      categoryId: state.categoryId || undefined,
      status: state.status || undefined,
      eventId: state.eventId || undefined,
      ticketTypeId: state.ticketTypeId || undefined,
      sort: state.sort || "soldQuantity",
      dir: state.dir,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<TicketsReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getTicketsReport(queryParams, signal),
  );

  const buildRowsForExport = useCallback(
    (rows: TicketSalesRow[]) =>
      rows.map((r, idx) => [
        idx + 1,
        r.eventTitle || r.eventId,
        r.tierName,
        r.price,
        r.openedQuantity,
        r.soldQuantity,
        r.heldQuantity,
        r.availableQuantity,
        r.salesRate !== null ? `${r.salesRate}%` : "—",
      ]),
    [],
  );

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportTicketsReport(queryParams);
    await exportSummaryReportExcel({
      tab: "tickets",
      title: t("Bán vé") + " - " + t("Báo cáo & thống kê"),
      from: full.from,
      to: full.to,
      filterSummary: [
        state.q ? `${t("Tìm sự kiện")}: ${state.q}` : "",
        state.organizerId ? `${t("Ban tổ chức")}: ${state.organizerId}` : "",
        state.eventId ? `${t("Sự kiện")}: ${state.eventId}` : "",
        state.ticketTypeId ? `${t("Hạng vé")}: ${state.ticketTypeId}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      summaryPairs: [
        [t("Tổng số vé mở bán"), full.summary.openedTickets],
        [t("Vé đã bán"), full.summary.soldTickets],
        [t("Đang giữ"), full.summary.heldTickets],
        [t("Vé còn khả dụng"), full.summary.availableTickets],
        [t("Tỷ lệ bán vé"), full.summary.salesRate !== null ? `${full.summary.salesRate}%` : "—"],
      ],
      headers: [
        t("STT"),
        t("Sự kiện"),
        t("Hạng vé"),
        t("Giá vé"),
        t("Số lượng mở bán"),
        t("Đã bán"),
        t("Đang giữ"),
        t("Còn khả dụng"),
        t("Tỷ lệ bán"),
      ],
      rows: buildRowsForExport(full.rows),
    });
  }, [buildRowsForExport, data, queryParams, state, t]);

  useEffect(() => {
    onRegisterExport(data ? handleExportSummary : null, Boolean(data && !loading), retry);
  }, [data, loading, handleExportSummary, onRegisterExport, retry]);

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const full = await exportTicketsReport(queryParams);
      await exportDataTableExcel({
        tab: "tickets",
        from: full.from,
        to: full.to,
        headers: [
          t("STT"),
          t("Sự kiện"),
          t("Hạng vé"),
          t("Giá vé"),
          t("Số lượng mở bán"),
          t("Đã bán"),
          t("Đang giữ"),
          t("Còn khả dụng"),
          t("Tỷ lệ bán"),
        ],
        rows: buildRowsForExport(full.rows),
      });
      toast.success(t("Đã xuất tệp Excel thành công."));
    } catch (err) {
      toast.error(t(reportRequestError(err, true)));
    } finally {
      setExportingExcel(false);
    }
  };

  const singleEventLegend = useMemo(() => {
    if (!state.eventId || !data?.ticketTypeLegend) return [];
    return data.ticketTypeLegend.slice(0, 8);
  }, [data, state.eventId]);

  const isStackedByTier = Boolean(state.eventId && singleEventLegend.length > 1);

  const chartTimeline = useMemo(() => {
    if (!data?.timeline) return [];
    return groupTimelineSeries(data.timeline, granularity, (p) => {
      const out: Record<string, number> = { ticketsSold: p.ticketsSold };
      for (const tier of singleEventLegend) {
        out[tier.ticketTypeId] = p.byTicketType?.[tier.ticketTypeId] ?? 0;
      }
      return out;
    });
  }, [data, granularity, singleEventLegend]);

  const ticketsSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.ticketsSold), [data]);

  // Donut: Tỷ trọng vé theo hạng vé (từ dữ liệu thật)
  const tierDonutSlices = useMemo(() => {
    const rows = data?.rows ?? [];
    const map = new Map<string, number>();
    for (const row of rows) {
      if (row.soldQuantity > 0) {
        map.set(row.tierName, (map.get(row.tierName) ?? 0) + row.soldQuantity);
      }
    }
    const entries = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((acc, [, v]) => acc + v, 0);
    if (total <= 0) return { total: 0, slices: [] as Array<{ name: string; sold: number; share: number }> };
    const top = entries.slice(0, 4);
    const rest = entries.slice(4).reduce((acc, [, v]) => acc + v, 0);
    const slices = top.map(([name, sold]) => ({
      name,
      sold,
      share: Math.round((sold / total) * 1000) / 10,
    }));
    if (rest > 0) {
      slices.push({ name: t("Khác"), sold: rest, share: Math.round((rest / total) * 1000) / 10 });
    }
    return { total, slices };
  }, [data, t]);

  // Cột 3: Hiệu suất bán vé theo sự kiện (Top 5 sự kiện có vé bán cao nhất)
  const eventPerformanceBars = useMemo(
    () =>
      (data?.byEvent ?? [])
        .filter((e) => e.soldTickets > 0)
        .slice(0, 5),
    [data],
  );

  const columns: ReportTableColumn<TicketSalesRow>[] = useMemo(
    () => [
      {
        key: "eventTitle",
        label: t("Sự kiện"),
        minWidth: 185,
        sortKey: "eventTitle",
        render: (row) => (
          <ReportEventCell
            title={row.eventTitle}
            category={row.category}
            to={`/admin/events/reports/${encodeURIComponent(row.eventId)}?from=${state.from}&to=${state.to}&tab=tickets`}
          />
        ),
      },
      {
        key: "tierName",
        label: t("Hạng vé"),
        minWidth: 96,
        sortKey: "tierName",
        render: (row) => (
          <span
            className={`inline-flex max-w-full items-center rounded-md border px-2 py-0.5 text-xs font-semibold truncate ${tierBadgeClass(row.tierName)}`}
            title={row.tierName}
          >
            {row.tierName}
          </span>
        ),
      },
      {
        key: "price",
        label: t("Giá vé"),
        minWidth: 92,
        align: "right",
        sortKey: "price",
        render: (row) =>
          row.price === 0 ? (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{t("Miễn phí")}</span>
          ) : (
            <span className="tabular-nums font-medium">{money(row.price, locale)}</span>
          ),
      },
      {
        key: "openedQuantity",
        label: t("Số lượng mở bán"),
        minWidth: 84,
        align: "right",
        sortKey: "openedQuantity",
        render: (row) => <span className="tabular-nums font-semibold">{number(row.openedQuantity, locale)}</span>,
      },
      {
        key: "soldQuantity",
        label: t("Đã bán"),
        minWidth: 70,
        align: "right",
        sortKey: "soldQuantity",
        render: (row) => (
          <span className="tabular-nums font-bold text-blue-600 dark:text-blue-300">
            {number(row.soldQuantity, locale)}
          </span>
        ),
      },
      {
        key: "heldQuantity",
        label: t("Đang giữ"),
        minWidth: 70,
        align: "right",
        sortKey: "heldQuantity",
        render: (row) => (
          <span
            className={`tabular-nums font-semibold ${row.heldQuantity > 0 ? "text-amber-600 dark:text-amber-300" : "app-text-muted"}`}
          >
            {number(row.heldQuantity, locale)}
          </span>
        ),
      },
      {
        key: "availableQuantity",
        label: t("Còn lại"),
        minWidth: 74,
        align: "right",
        sortKey: "availableQuantity",
        render: (row) => <span className="tabular-nums font-semibold">{number(row.availableQuantity, locale)}</span>,
      },
      {
        key: "salesRate",
        label: t("Tỷ lệ bán"),
        minWidth: 112,
        align: "right",
        sortKey: "salesRate",
        render: (row) => <ReportProgressBar percent={row.salesRate} tone="green" />,
      },
      {
        key: "actions",
        label: t("Thao tác"),
        minWidth: 88,
        align: "center",
        render: (row) =>
          row.hasStockDiscrepancy ? (
            <Link
              to={PATHS.ADMIN_RECONCILIATION}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t("Đối soát")}</span>
            </Link>
          ) : (
            <Link
              to={`/admin/events/reports/${encodeURIComponent(row.eventId)}?from=${state.from}&to=${state.to}&tab=tickets`}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
            >
              <span>{t("Xem")}</span>
            </Link>
          ),
      },
    ],
    [locale, state.from, state.to, t],
  );

  const handleSort = (key: string) => {
    const nextDir = state.sort === key && state.dir === "desc" ? "asc" : "desc";
    onPatch({ sort: key, dir: nextDir, page: 1 });
  };

  return (
    <div className="space-y-4">
      <ReportFilterBar
        state={state}
        searchPlaceholder={t("Tìm tên sự kiện hoặc hạng vé")}
        periodBasisLabel={
          data?.snapshotAt
            ? `${t("Tồn kho hiện tại")}: ${formatHcmInstant(data.snapshotAt)}`
            : t("Tồn kho hiện tại")
        }
        primarySelects={[
          {
            id: "organizerId",
            label: t("Ban tổ chức"),
            value: state.organizerId,
            options: [
              { value: "", label: t("Tất cả ban tổ chức") },
              ...(data?.options?.organizers ?? []).map((o) => ({ value: o.id, label: o.name })),
            ],
            onChange: (value) => onPatch({ organizerId: value, page: 1 }),
          },
          {
            id: "eventId",
            label: t("Sự kiện"),
            value: state.eventId,
            options: [
              { value: "", label: t("Tất cả sự kiện") },
              ...(data?.options?.events ?? []).map((e) => ({ value: e.id, label: e.name })),
            ],
            onChange: (value) => onPatch({ eventId: value, ticketTypeId: "", page: 1 }),
          },
          {
            id: "ticketTypeId",
            label: t("Hạng vé"),
            value: state.ticketTypeId,
            options: [
              { value: "", label: t("Tất cả hạng vé") },
              ...(data?.options?.ticketTypes ?? []).map((tt) => ({ value: tt.id, label: tt.name })),
            ],
            onChange: (value) => onPatch({ ticketTypeId: value, page: 1 }),
          },
        ]}
        hasActiveAdvanced={Boolean(state.categoryId || state.status)}
        advancedFilters={
          <>
            <BlogFilterSelect
              label={t("Thể loại")}
              value={state.categoryId}
              onChange={(e) => onPatch({ categoryId: e.target.value, page: 1 })}
            >
              <option value="">{t("Tất cả thể loại")}</option>
              {(data?.options?.categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </BlogFilterSelect>
            <BlogFilterSelect
              label={t("Trạng thái")}
              value={state.status}
              onChange={(e) => onPatch({ status: e.target.value, page: 1 })}
            >
              <option value="">{t("Tất cả trạng thái")}</option>
              {(data?.options?.statuses ?? ["APPROVED", "LIVE", "COMPLETED"]).map((st) => (
                <option key={st} value={st}>
                  {statusText(st)}
                </option>
              ))}
            </BlogFilterSelect>
          </>
        }
        onPatch={onPatch}
        onReset={onReset}
      />

      {/* 4 KPI tách bạch mở bán / đã bán / khả dụng / tỷ lệ bán */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Tổng số vé mở bán")}
          value={data ? number(data.summary.openedTickets, locale) : "—"}
          icon={<Layers className="size-4" />}
          tone="blue"
          subtext={t("Tồn kho hiện tại")}
        />
        <ReportStatCard
          title={t("Vé đã bán")}
          value={data ? number(data.summary.periodSoldTickets, locale) : "—"}
          icon={<CheckCircle2 className="size-4" />}
          tone="green"
          currentNumber={data?.summary.periodSoldTickets}
          previousNumber={data?.summary.previousPeriodSoldTickets}
          subtext={
            data
              ? `${t("Lũy kế phát hành")}: ${number(data.summary.issuedTickets, locale)}`
              : undefined
          }
          sparkline={ticketsSpark}
        />
        <ReportStatCard
          title={t("Vé còn khả dụng")}
          value={data ? number(data.summary.availableTickets, locale) : "—"}
          icon={<Ticket className="size-4" />}
          tone="amber"
          subtext={
            data
              ? `${t("Đang giữ")}: ${number(data.summary.heldTickets, locale)} · ${t("Đã hủy")}: ${number(data.summary.revokedTickets, locale)}`
              : undefined
          }
        />
        <ReportStatCard
          title={t("Tỷ lệ bán vé")}
          value={data ? formatPercent(data.summary.salesRate, locale) : "—"}
          icon={<Percent className="size-4" />}
          tone="indigo"
          subtext={
            data
              ? `${number(data.summary.soldTickets, locale)} / ${number(data.summary.openedTickets, locale)}`
              : undefined
          }
        />
      </section>

      {/* Hàng 2 (3 cột 40:30:30 giống Mockup 3): Vé theo ngày + Donut theo hạng vé + Hiệu suất theo sự kiện */}
      <div className="report-charts-grid-3-tickets">
        <ReportChartCard
          title={t("Số vé bán theo ngày")}
          subtitle={formatReportPeriod(state.from, state.to)}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && chartTimeline.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
          controls={
            <select
              aria-label={t("Gom theo")}
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as TimelineGranularity)}
              className="blog-management-control !min-h-7 !py-0.5 text-xs"
            >
              <option value="day">{t("Ngày")}</option>
              <option value="week">{t("Tuần")}</option>
              <option value="month">{t("Tháng")}</option>
            </select>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartTimeline} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={38}
                allowDecimals={false}
                tickFormatter={(v) => number(Number(v), locale)}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                formatter={(val, name) => [number(Number(val), locale), String(name)]}
              />
              {isStackedByTier ? (
                <>
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {singleEventLegend.map((tier, idx) => (
                    <Bar
                      key={tier.ticketTypeId}
                      dataKey={tier.ticketTypeId}
                      name={tier.name}
                      stackId="tiers"
                      fill={TIER_COLORS[idx % TIER_COLORS.length]}
                      isAnimationActive={false}
                    />
                  ))}
                </>
              ) : (
                <Bar
                  dataKey="ticketsSold"
                  name={t("Vé đã bán")}
                  fill={REPORT_CHART_COLORS.blue}
                  radius={[5, 5, 0, 0]}
                  barSize={14}
                  isAnimationActive={false}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("Tỷ trọng vé theo hạng vé")}
          subtitle={`${t("Tổng")}: ${number(tierDonutSlices.total, locale)} ${t("vé")}`}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && tierDonutSlices.slices.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
            <div className="relative h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={tierDonutSlices.slices}
                    dataKey="sold"
                    nameKey="name"
                    innerRadius="58%"
                    outerRadius="86%"
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {tierDonutSlices.slices.map((s, idx) => (
                      <Cell key={s.name} fill={TIER_COLORS[idx % TIER_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={REPORT_TOOLTIP_STYLE}
                    formatter={(val) => [number(Number(val), locale), t("Vé đã bán")]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold tabular-nums app-text-main">
                  {number(tierDonutSlices.total, locale)}
                </span>
                <span className="text-[10px] font-semibold app-text-muted">{t("vé")}</span>
              </div>
            </div>

            <ul className="space-y-2 text-xs">
              {tierDonutSlices.slices.map((s, idx) => (
                <li key={s.name} className="flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: TIER_COLORS[idx % TIER_COLORS.length] }}
                    />
                    <span className="truncate font-medium app-text-main" title={s.name}>
                      {s.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums app-text-main">
                    {formatPercent(s.share, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </ReportChartCard>

        <ReportChartCard
          title={t("Hiệu suất bán vé theo sự kiện")}
          subtitle={t("Tỷ lệ bán vé")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && eventPerformanceBars.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <div className="flex h-full flex-col justify-center gap-3.5 pr-1">
            {eventPerformanceBars.map((ev, idx) => {
              const pct = ev.salesRate ?? 0;
              const barColor = TIER_COLORS[idx % TIER_COLORS.length];
              return (
                <div key={ev.eventId} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold app-text-main" title={ev.title}>
                      {ev.title}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums app-text-main">
                      {formatPercent(pct, locale)}
                    </span>
                  </div>
                  <div className="report-progress-track !h-2">
                    <div
                      className="report-progress-fill"
                      style={{ width: `${Math.max(pct > 0 ? 4 : 0, Math.min(100, pct))}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </ReportChartCard>
      </div>

      {/* Bảng Chi tiết bán vé theo sự kiện và hạng vé */}
      <ReportDataTable
        title={t("Chi tiết bán vé theo sự kiện và hạng vé")}
        icon={<Ticket className="size-4" />}
        itemLabel={t("hạng vé")}
        rows={data?.rows ?? []}
        rowKey={(r) => `${r.eventId}:${r.ticketTypeId}`}
        columns={columns}
        page={data?.page ?? state.page}
        size={data?.size ?? state.size}
        totalElements={data?.totalElements ?? 0}
        loading={loading}
        refreshing={refreshing}
        exportingExcel={exportingExcel}
        error={errorMessage}
        sortKey={state.sort}
        sortDir={state.dir}
        onSort={handleSort}
        onPageChange={(page) => onPatch({ page })}
        onPageSizeChange={(size) => onPatch({ size, page: 1 })}
        onRefresh={retry}
        onExportExcel={handleExportExcel}
        onRetry={retry}
      />
    </div>
  );
}
