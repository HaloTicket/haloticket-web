import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, CalendarCheck, DollarSign, Eye, ShoppingCart, Tag } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import {
  exportOverviewReport,
  getOverviewReport,
  type OverviewEventRow,
  type OverviewReportResponse,
} from "@/services/adminReportsApi";
import {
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
import { ReportEventCell, ReportWarningsBanner } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

const REVENUE_PIE_COLORS = [
  REPORT_CHART_COLORS.blue,
  REPORT_CHART_COLORS.green,
  REPORT_CHART_COLORS.purple,
  REPORT_CHART_COLORS.amber,
  REPORT_CHART_COLORS.cyan,
];

interface OverviewReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onSwitchToEventsTab: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function OverviewReportTab({
  state,
  onPatch,
  onReset,
  onSwitchToEventsTab,
  onRegisterExport,
}: OverviewReportTabProps) {
  const { t, locale, statusText } = useReportTranslation();
  const [metric, setMetric] = useState<"revenue" | "orders" | "tickets">("revenue");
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
      location: state.location || undefined,
      eventId: state.eventId || undefined,
      sort: state.sort || "revenue",
      dir: state.dir,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<OverviewReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getOverviewReport(queryParams, signal),
  );

  const buildRowsForExport = useCallback(
    (rows: OverviewEventRow[]) =>
      rows.map((row, index) => [
        index + 1,
        row.eventId,
        row.title || t("Sự kiện không có tên"),
        row.organizer || "—",
        row.category || "—",
        statusText(row.status),
        row.orders,
        row.tickets,
        row.revenue,
      ]),
    [statusText, t],
  );

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportOverviewReport(queryParams);
    await exportSummaryReportExcel({
      tab: "overview",
      title: t("Tổng quan") + " - " + t("Báo cáo & thống kê"),
      from: full.from,
      to: full.to,
      filterSummary: [
        state.q ? `${t("Tìm sự kiện")}: ${state.q}` : "",
        state.organizerId ? `${t("Ban tổ chức")}: ${state.organizerId}` : "",
        state.categoryId ? `${t("Thể loại")}: ${state.categoryId}` : "",
        state.status ? `${t("Trạng thái")}: ${statusText(state.status)}` : "",
        state.location ? `${t("Địa điểm")}: ${state.location}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      summaryPairs: [
        [t("Doanh thu vé"), full.summary.revenue],
        [t("Đơn đã thanh toán"), full.summary.orders],
        [t("Vé đã bán"), full.summary.tickets],
        [t("Sự kiện phát sinh bán vé"), full.summary.eventsWithSales],
      ],
      headers: [
        t("STT"),
        t("Mã sự kiện"),
        t("Sự kiện"),
        t("Ban tổ chức"),
        t("Thể loại"),
        t("Trạng thái"),
        t("Đơn đã thanh toán"),
        t("Vé đã bán"),
        t("Doanh thu vé"),
      ],
      rows: buildRowsForExport(full.rows),
    });
  }, [buildRowsForExport, data, queryParams, state, statusText, t]);

  useEffect(() => {
    onRegisterExport(data ? handleExportSummary : null, Boolean(data && !loading), retry);
  }, [data, loading, handleExportSummary, onRegisterExport, retry]);

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const full = await exportOverviewReport(queryParams);
      await exportDataTableExcel({
        tab: "overview",
        from: full.from,
        to: full.to,
        headers: [
          t("STT"),
          t("Mã sự kiện"),
          t("Sự kiện"),
          t("Ban tổ chức"),
          t("Thể loại"),
          t("Trạng thái"),
          t("Đơn đã thanh toán"),
          t("Vé đã bán"),
          t("Doanh thu vé"),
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

  const chartSeries = useMemo(() => {
    if (!data?.timeline) return [];
    return groupTimelineSeries(data.timeline, granularity, (p) => ({
      revenue: p.revenue,
      orders: p.orders,
      tickets: p.tickets,
    }));
  }, [data, granularity]);

  const chartYAxisWidth = useMemo(() => {
    const maximum = chartSeries.reduce((value, point) => Math.max(value, point[metric]), 0);
    return Math.max(60, number(maximum * 1.2, locale).length * 7 + 12);
  }, [chartSeries, metric, locale]);

  const revenueSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.revenue), [data]);
  const ordersSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.orders), [data]);
  const ticketsSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.tickets), [data]);

  // Cơ cấu doanh thu theo sự kiện
  const revenuePieSlices = useMemo(() => {
    if (!data) return [];
    const total = data.summary.revenue;
    if (total <= 0) return [];
    const positive = (data.topEvents ?? []).filter((e) => e.revenue > 0).slice(0, 4);
    const topSum = positive.reduce((acc, e) => acc + e.revenue, 0);
    const slices = positive.map((e) => ({
      id: e.eventId,
      name: e.title,
      revenue: e.revenue,
      share: Math.round((e.revenue / total) * 1000) / 10,
    }));
    const rest = Math.max(0, total - topSum);
    if (rest > 0) {
      slices.push({
        id: "__other__",
        name: t("Khác"),
        revenue: rest,
        share: Math.round((rest / total) * 1000) / 10,
      });
    }
    return slices;
  }, [data, t]);

  // Số vé bán theo sự kiện (Horizontal Bar giống mockup 1)
  const ticketsByEventData = useMemo(
    () =>
      (data?.topEvents ?? [])
        .filter((e) => e.tickets > 0)
        .slice(0, 5)
        .sort((a, b) => b.tickets - a.tickets),
    [data],
  );

  const detailQuery = useMemo(() => {
    const p = new URLSearchParams({ from: state.from, to: state.to, tab: "overview" });
    return p.toString();
  }, [state.from, state.to]);

  const columns: ReportTableColumn<OverviewEventRow>[] = useMemo(
    () => [
      {
        key: "title",
        label: t("Sự kiện"),
        minWidth: 165,
        sortKey: "title",
        render: (row) => (
          <ReportEventCell
            title={row.title}
            category={row.category}
            to={`/admin/events/reports/${encodeURIComponent(row.eventId)}?${detailQuery}`}
          />
        ),
      },
      {
        key: "organizer",
        label: t("Ban tổ chức"),
        minWidth: 105,
        render: (row) => (
          <span className="block truncate font-medium app-text-main" title={row.organizer}>
            {row.organizer || "—"}
          </span>
        ),
      },
      {
        key: "revenue",
        label: t("Doanh thu"),
        minWidth: 96,
        align: "right",
        sortKey: "revenue",
        render: (row) => (
          <span className="font-bold tabular-nums text-blue-600 dark:text-blue-300">
            {money(row.revenue, locale)}
          </span>
        ),
      },
      {
        key: "tickets",
        label: t("Vé đã bán"),
        minWidth: 66,
        align: "right",
        sortKey: "tickets",
        render: (row) => <span className="font-semibold tabular-nums">{number(row.tickets, locale)}</span>,
      },
      {
        key: "orders",
        label: t("Đơn hàng"),
        minWidth: 66,
        align: "right",
        sortKey: "orders",
        render: (row) => <span className="font-semibold tabular-nums">{number(row.orders, locale)}</span>,
      },
      {
        key: "actions",
        label: t("Thao tác"),
        minWidth: 68,
        align: "center",
        render: (row) => (
          <Link
            to={`/admin/events/reports/${encodeURIComponent(row.eventId)}?${detailQuery}`}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 transition-colors"
            title={t("Xem chi tiết")}
          >
            <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("Xem")}</span>
          </Link>
        ),
      },
    ],
    [detailQuery, locale, t],
  );

  const metricLabel =
    metric === "revenue" ? t("Doanh thu vé") : metric === "orders" ? t("Đơn đã thanh toán") : t("Vé đã bán");
  const metricColor =
    metric === "revenue"
      ? REPORT_CHART_COLORS.blue
      : metric === "orders"
        ? REPORT_CHART_COLORS.green
        : REPORT_CHART_COLORS.amber;

  const handleSort = (key: string) => {
    const nextDir = state.sort === key && state.dir === "desc" ? "asc" : "desc";
    onPatch({ sort: key, dir: nextDir, page: 1 });
  };

  return (
    <div className="space-y-4">
      <ReportFilterBar
        state={state}
        searchPlaceholder={t("Tìm tên hoặc mã sự kiện")}
        periodBasisLabel={t("Kỳ thanh toán · Múi giờ Asia/Ho_Chi_Minh")}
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
            id: "categoryId",
            label: t("Thể loại"),
            value: state.categoryId,
            options: [
              { value: "", label: t("Tất cả thể loại") },
              ...(data?.options?.categories ?? []).map((c) => ({ value: c.id, label: c.name })),
            ],
            onChange: (value) => onPatch({ categoryId: value, page: 1 }),
          },
        ]}
        hasActiveAdvanced={Boolean(state.status || state.location)}
        advancedFilters={
          <>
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
            {(data?.options?.locations?.length ?? 0) > 0 && (
              <BlogFilterSelect
                label={t("Địa điểm")}
                value={state.location}
                onChange={(e) => onPatch({ location: e.target.value, page: 1 })}
              >
                <option value="">{t("Tất cả địa điểm")}</option>
                {(data?.options?.locations ?? []).map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </BlogFilterSelect>
            )}
          </>
        }
        onPatch={onPatch}
        onReset={onReset}
      />

      {data && data.completeness === "PARTIAL" && (
        <ReportWarningsBanner warnings={data.warnings} scopeKey={requestKey} />
      )}

      {/* 4 KPI cards (giống mockup 1: icon top-left + sparkline bottom-right) */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Doanh thu vé")}
          value={data ? money(data.summary.revenue, locale) : "—"}
          icon={<DollarSign className="size-4" />}
          tone="blue"
          currentNumber={data?.summary.revenue}
          previousNumber={data?.previous.revenue}
          sparkline={revenueSpark}
        />
        <ReportStatCard
          title={t("Vé đã bán")}
          value={data ? number(data.summary.tickets, locale) : "—"}
          icon={<Tag className="size-4" />}
          tone="green"
          currentNumber={data?.summary.tickets}
          previousNumber={data?.previous.tickets}
          sparkline={ticketsSpark}
        />
        <ReportStatCard
          title={t("Đơn đã thanh toán")}
          value={data ? number(data.summary.orders, locale) : "—"}
          icon={<ShoppingCart className="size-4" />}
          tone="amber"
          currentNumber={data?.summary.orders}
          previousNumber={data?.previous.orders}
          sparkline={ordersSpark}
        />
        <ReportStatCard
          title={t("Sự kiện phát sinh bán vé")}
          value={data ? number(data.summary.eventsWithSales, locale) : "—"}
          icon={<CalendarCheck className="size-4" />}
          tone="indigo"
          currentNumber={data?.summary.eventsWithSales}
          previousNumber={data?.previous.eventsWithSales}
        />
      </section>

      <div className="report-overview-charts">
        <ReportChartCard
          title={t("Xu hướng doanh thu theo thời gian")}
          subtitle={`${t("Doanh thu vé")} · ${formatReportPeriod(state.from, state.to)}`}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && chartSeries.length === 0}
          onRetry={retry}
          controls={
            <>
              <select
                aria-label={t("Doanh thu vé")}
                value={metric}
                onChange={(e) => setMetric(e.target.value as "revenue" | "orders" | "tickets")}
                className="blog-management-control !min-h-7 !py-0.5 text-xs"
              >
                <option value="revenue">{t("Doanh thu vé")}</option>
                <option value="orders">{t("Đơn hàng")}</option>
                <option value="tickets">{t("Vé đã bán")}</option>
              </select>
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
            </>
          }
          footer={t(
            "Doanh thu tính từ thanh toán vé gốc thành công trước hoàn tiền, không gồm phí nền tảng hoặc giao dịch bán lại.",
          )}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="overviewTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={metricColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={metricColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="bucket"
                minTickGap={14}
                tickFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={chartYAxisWidth}
                allowDecimals={false}
                tickFormatter={(v) => number(Number(v), locale)}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                formatter={(val) => [
                  metric === "revenue" ? money(Number(val), locale) : number(Number(val), locale),
                  metricLabel,
                ]}
              />
              <Area
                type="monotone"
                dataKey={metric}
                isAnimationActive={false}
                stroke={metricColor}
                strokeWidth={2.5}
                fill="url(#overviewTrendFill)"
                activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("Cơ cấu doanh thu theo sự kiện")}
          subtitle={data ? `${t("Tổng")}: ${money(data.summary.revenue, locale)}` : undefined}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && revenuePieSlices.length === 0}
          onRetry={retry}
        >
          <div className="flex h-full flex-col gap-2">
            <div className="h-36 w-full shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={revenuePieSlices}
                    dataKey="revenue"
                    nameKey="name"
                    outerRadius="86%"
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {revenuePieSlices.map((entry, idx) => (
                      <Cell key={entry.id} fill={REVENUE_PIE_COLORS[idx % REVENUE_PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={REPORT_TOOLTIP_STYLE}
                    formatter={(val, name) => [money(Number(val), locale), String(name)]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <ul className="min-h-0 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {revenuePieSlices.map((slice, idx) => (
                <li key={slice.id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: REVENUE_PIE_COLORS[idx % REVENUE_PIE_COLORS.length] }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium app-text-main" title={slice.name}>
                      {slice.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums app-text-main">
                    {formatPercent(slice.share, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </ReportChartCard>
        <ReportChartCard
          title={t("Số vé bán theo sự kiện")}
          subtitle={`${t("Top 5")} · ${formatReportPeriod(state.from, state.to)}`}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && ticketsByEventData.length === 0}
          onRetry={retry}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={ticketsByEventData}
              margin={{ top: 6, right: 28, left: 0, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border-color)" />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="title"
                width={115}
                tickFormatter={(v) => (String(v).length > 16 ? `${String(v).slice(0, 15)}…` : String(v))}
                tick={{ fontSize: 11, fill: "var(--text-main)", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                formatter={(val) => [number(Number(val), locale), t("Vé đã bán")]}
              />
              <Bar
                dataKey="tickets"
                fill={REPORT_CHART_COLORS.blue}
                radius={[0, 6, 6, 0]}
                barSize={20}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="tickets"
                  position="right"
                  formatter={(v) => number(Number(v), locale)}
                  style={{ fontSize: 12, fontWeight: 700, fill: "var(--text-main)" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>
      </div>

      <ReportDataTable
          title={t("Tóm tắt hiệu quả sự kiện")}
          icon={<BarChart3 className="size-4" />}
          itemLabel={t("sự kiện")}
          rows={data?.rows ?? []}
          rowKey={(r) => r.eventId}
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
          headerRightExtra={
            <button
              type="button"
              onClick={onSwitchToEventsTab}
              className="inline-flex items-center gap-1 px-1.5 text-xs font-bold text-brand-primary hover:underline cursor-pointer"
            >
              <span>{t("Xem tất cả")}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          }
      />
    </div>
  );
}
