import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Eye, Sparkles, Tag, Ticket } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import {
  exportEventsReport,
  getEventsReport,
  type EventComparisonRow,
  type EventsReportResponse,
} from "@/services/adminReportsApi";
import {
  formatEventSchedule,
  formatPercent,
  hcmToday,
  formatReportPeriod,
  isValidReportPeriod,
  money,
  number,
  reportRequestError,
  type SharedReportUrlState,
} from "@/utils/reportUtils";
import { ReportChartCard } from "../components/ReportChartCard";
import { REPORT_CHART_COLORS, REPORT_TOOLTIP_STYLE } from "../components/reportChartTheme";
import { ReportDataTable, type ReportTableColumn } from "../components/ReportDataTable";
import { ReportEventCell, ReportProgressBar, ReportWarningsBanner } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { ReportStatusBadge } from "../components/ReportStatusBadge";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

interface EventsReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function EventsReportTab({
  state,
  onPatch,
  onReset,
  onRegisterExport,
}: EventsReportTabProps) {
  const { t, locale, statusText } = useReportTranslation();
  const [rankMetric, setRankMetric] = useState<"revenue" | "tickets" | "orders" | "salesRate">("revenue");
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
      sort: state.sort || "revenue",
      dir: state.dir,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<EventsReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getEventsReport(queryParams, signal),
  );

  const buildRowsForExport = useCallback(
    (rows: EventComparisonRow[]) =>
      rows.map((r, idx) => [
        idx + 1,
        r.eventId,
        r.title || t("Sự kiện không có tên"),
        r.organizer || "—",
        formatEventSchedule(r.startTime, r.endTime),
        statusText(r.status),
        r.orders,
        r.tickets,
        r.revenue,
        r.salesRate !== null ? `${r.salesRate}%` : "—",
      ]),
    [statusText, t],
  );

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportEventsReport(queryParams);
    await exportSummaryReportExcel({
      tab: "events",
      title: t("Sự kiện") + " - " + t("Báo cáo & thống kê"),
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
        [t("Tổng số sự kiện"), full.summary.totalEvents],
        [t("Sự kiện đang mở bán"), full.summary.onSaleEvents],
        [t("Sự kiện đã kết thúc"), full.summary.completedEvents],
        [t("Sự kiện phát sinh bán vé"), full.summary.eventsWithSales],
      ],
      headers: [
        t("STT"),
        t("Mã sự kiện"),
        t("Sự kiện"),
        t("Ban tổ chức"),
        t("Thời gian diễn ra"),
        t("Trạng thái"),
        t("Đơn đã thanh toán"),
        t("Vé đã bán"),
        t("Doanh thu vé"),
        t("Tỷ lệ bán"),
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
      const full = await exportEventsReport(queryParams);
      await exportDataTableExcel({
        tab: "events",
        from: full.from,
        to: full.to,
        headers: [
          t("STT"),
          t("Mã sự kiện"),
          t("Sự kiện"),
          t("Ban tổ chức"),
          t("Thời gian diễn ra"),
          t("Trạng thái"),
          t("Đơn đã thanh toán"),
          t("Vé đã bán"),
          t("Doanh thu vé"),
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

  const rankingData = useMemo(() => {
    if (!data?.ranking) return [];
    return [...data.ranking]
      .sort((a, b) => Number(b[rankMetric] ?? -1) - Number(a[rankMetric] ?? -1))
      .slice(0, 5);
  }, [data, rankMetric]);

  // Biểu đồ phải giống Mockup 5: So sánh số vé bán & doanh thu (triệu đ) theo sự kiện
  const comparisonBars = useMemo(() => {
    if (!data?.ranking) return [];
    return [...data.ranking]
      .filter((r) => r.revenue > 0 || r.tickets > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
      .map((r) => ({
        eventId: r.eventId,
        shortTitle: r.title.length > 15 ? `${r.title.slice(0, 14)}…` : r.title,
        fullTitle: r.title,
        tickets: r.tickets,
        revenueMillions: Math.round((r.revenue / 1_000_000) * 100) / 100,
        revenueRaw: r.revenue,
      }));
  }, [data]);

  const statusChips = useMemo(
    () => [
      { value: "", label: t("Tất cả"), showDot: false },
      { value: "APPROVED", label: statusText("APPROVED"), semanticColor: "success" as const },
      { value: "LIVE", label: statusText("LIVE"), semanticColor: "processing" as const },
      { value: "COMPLETED", label: statusText("COMPLETED"), semanticColor: "inactive" as const },
    ],
    [statusText, t],
  );

  const detailQuery = `from=${state.from}&to=${state.to}&tab=events`;

  const columns: ReportTableColumn<EventComparisonRow>[] = useMemo(
    () => [
      {
        key: "title",
        label: t("Sự kiện"),
        minWidth: 185,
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
        minWidth: 118,
        render: (row) => (
          <span className="block truncate font-medium app-text-main" title={row.organizer}>
            {row.organizer || "—"}
          </span>
        ),
      },
      {
        key: "startTime",
        label: t("Thời gian diễn ra"),
        minWidth: 108,
        sortKey: "startTime",
        render: (row) => (
          <span className="text-xs tabular-nums app-text-muted">
            {formatEventSchedule(row.startTime, row.endTime)}
          </span>
        ),
      },
      {
        key: "tickets",
        label: t("Vé đã bán"),
        minWidth: 72,
        align: "right",
        sortKey: "tickets",
        render: (row) => <span className="tabular-nums font-semibold">{number(row.tickets, locale)}</span>,
      },
      {
        key: "revenue",
        label: t("Doanh thu"),
        minWidth: 102,
        align: "right",
        sortKey: "revenue",
        render: (row) => (
          <span className="font-bold tabular-nums text-blue-600 dark:text-blue-300">
            {money(row.revenue, locale)}
          </span>
        ),
      },
      {
        key: "salesRate",
        label: t("Tỷ lệ bán"),
        minWidth: 104,
        align: "right",
        sortKey: "salesRate",
        render: (row) => <ReportProgressBar percent={row.salesRate} tone="green" />,
      },
      {
        key: "status",
        label: t("Trạng thái"),
        minWidth: 104,
        sortKey: "status",
        render: (row) => <ReportStatusBadge status={row.status} />,
      },
      {
        key: "actions",
        label: t("Thao tác"),
        minWidth: 120,
        align: "center",
        render: (row) => (
          <Link
            to={`/admin/events/reports/${encodeURIComponent(row.eventId)}?${detailQuery}`}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
          >
            <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("Xem chi tiết")}</span>
          </Link>
        ),
      },
    ],
    [detailQuery, locale, t],
  );

  const handleSort = (key: string) => {
    const nextDir = state.sort === key && state.dir === "desc" ? "asc" : "desc";
    onPatch({ sort: key, dir: nextDir, page: 1 });
  };

  const formatMetricValue = (v: number) =>
    rankMetric === "revenue"
      ? money(v, locale)
      : rankMetric === "salesRate"
        ? formatPercent(v, locale)
        : number(v, locale);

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
        statusChips={{
          label: t("Trạng thái"),
          value: state.status,
          options: statusChips,
          onChange: (value) => onPatch({ status: value, page: 1 }),
        }}
        hasActiveAdvanced={Boolean(state.location)}
        advancedFilters={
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
        }
        onPatch={onPatch}
        onReset={onReset}
      />

      {data && data.completeness === "PARTIAL" && (
        <ReportWarningsBanner warnings={data.warnings} scopeKey={requestKey} />
      )}

      {/* 4 KPI Sự kiện (Mockup 5: Blue / Green / Amber / Violet) */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Tổng số sự kiện")}
          value={data ? number(data.summary.totalEvents, locale) : "—"}
          icon={<CalendarDays className="size-4" />}
          tone="blue"
        />
        <ReportStatCard
          title={t("Sự kiện đang mở bán")}
          value={data ? number(data.summary.onSaleEvents, locale) : "—"}
          icon={<Tag className="size-4" />}
          tone="green"
        />
        <ReportStatCard
          title={t("Sự kiện đã kết thúc")}
          value={data ? number(data.summary.completedEvents, locale) : "—"}
          icon={<CheckCircle2 className="size-4" />}
          tone="amber"
        />
        <ReportStatCard
          title={t("Sự kiện phát sinh bán vé")}
          value={data ? number(data.summary.eventsWithSales, locale) : "—"}
          icon={<Sparkles className="size-4" />}
          tone="indigo"
          currentNumber={data?.summary.eventsWithSales}
          previousNumber={data?.summary.previousEventsWithSales}
        />
      </section>

      {/* Hàng 2 (50:50 giống Mockup 5): Xếp hạng theo doanh thu + So sánh số vé bán & doanh thu */}
      <div className="report-charts-grid-equal">
        <ReportChartCard
          title={t("Xếp hạng hiệu quả sự kiện")}
          subtitle={`${t("Top 5")} · ${formatReportPeriod(state.from, state.to)}`}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && rankingData.length === 0}
          onRetry={retry}
          controls={
            <select
              aria-label={t("Xếp hạng hiệu quả sự kiện")}
              value={rankMetric}
              onChange={(e) =>
                setRankMetric(e.target.value as "revenue" | "tickets" | "orders" | "salesRate")
              }
              className="blog-management-control !min-h-7 !py-0.5 text-xs"
            >
              <option value="revenue">{t("Doanh thu")}</option>
              <option value="tickets">{t("Vé đã bán")}</option>
              <option value="orders">{t("Đơn đã thanh toán")}</option>
              <option value="salesRate">{t("Tỷ lệ bán vé")}</option>
            </select>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={rankingData}
              margin={{ top: 6, right: 86, left: 4, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border-color)" />
              <XAxis
                type="number"
                hide
                domain={rankMetric === "salesRate" ? [0, 100] : [0, "auto"]}
              />
              <YAxis
                type="category"
                dataKey="title"
                width={150}
                tickFormatter={(v) => (String(v).length > 21 ? `${String(v).slice(0, 20)}…` : String(v))}
                tick={{ fontSize: 11, fill: "var(--text-main)", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                formatter={(val) => [formatMetricValue(Number(val ?? 0)), t("Xếp hạng hiệu quả sự kiện")]}
              />
              <Bar
                dataKey={rankMetric}
                fill={REPORT_CHART_COLORS.blue}
                radius={[0, 6, 6, 0]}
                barSize={20}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey={rankMetric}
                  position="right"
                  formatter={(v) => formatMetricValue(Number(v ?? 0))}
                  style={{ fontSize: 11, fontWeight: 700, fill: "var(--text-main)" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("So sánh số vé bán và doanh thu theo sự kiện")}
          subtitle={`${t("Top 5")} · ${formatReportPeriod(state.from, state.to)}`}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && comparisonBars.length === 0}
          onRetry={retry}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonBars} margin={{ top: 18, right: 12, left: 0, bottom: 4 }} barGap={6}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="shortTitle"
                tick={{ fontSize: 10, fill: "var(--text-main)", fontWeight: 600 }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={38}
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as { fullTitle?: string } | undefined;
                  return first?.fullTitle ?? "";
                }}
                formatter={(val, name, item) => {
                  if (name === t("Doanh thu (triệu đ)")) {
                    const raw = (item?.payload as { revenueRaw?: number } | undefined)?.revenueRaw ?? 0;
                    return [money(raw, locale), t("Doanh thu")];
                  }
                  return [number(Number(val), locale), String(name)];
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="square" />
              <Bar
                dataKey="tickets"
                name={t("Vé đã bán")}
                fill="#7DD3FC"
                radius={[5, 5, 0, 0]}
                barSize={20}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="tickets"
                  position="top"
                  formatter={(v) => number(Number(v), locale)}
                  style={{ fontSize: 10, fontWeight: 700, fill: "var(--text-main)" }}
                />
              </Bar>
              <Bar
                dataKey="revenueMillions"
                name={t("Doanh thu (triệu đ)")}
                fill={REPORT_CHART_COLORS.blue}
                radius={[5, 5, 0, 0]}
                barSize={20}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="revenueMillions"
                  position="top"
                  formatter={(v) => Number(v).toFixed(1)}
                  style={{ fontSize: 10, fontWeight: 700, fill: "var(--text-main)" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>
      </div>

      {/* Bảng So sánh hiệu quả các sự kiện */}
      <ReportDataTable
        title={t("So sánh hiệu quả các sự kiện")}
        icon={<Ticket className="size-4" />}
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
      />
    </div>
  );
}
