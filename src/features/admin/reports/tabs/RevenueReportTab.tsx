import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DollarSign, Eye, Percent, RotateCcw, TrendingUp, Wallet } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import {
  exportRevenueReport,
  getRevenueReport,
  type RevenueEventRow,
  type RevenueReportResponse,
} from "@/services/adminReportsApi";
import {
  formatTimelineBucket,
  groupTimelineSeries,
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
import { ReportEventCell, ReportWarningsBanner } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { ReportStatusBadge } from "../components/ReportStatusBadge";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

interface RevenueReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function RevenueReportTab({
  state,
  onPatch,
  onReset,
  onRegisterExport,
}: RevenueReportTabProps) {
  const { t, locale } = useReportTranslation();
  const [areaMetric, setAreaMetric] = useState<"grossRevenue" | "netRevenue" | "refundAmount">("grossRevenue");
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
      paymentMethod: state.paymentMethod || undefined,
      eventId: state.eventId || undefined,
      sort: state.sort || "grossRevenue",
      dir: state.dir,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<RevenueReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getRevenueReport(queryParams, signal),
  );

  const buildRowsForExport = useCallback(
    (rows: RevenueEventRow[]) =>
      rows.map((r, idx) => [
        idx + 1,
        r.eventId,
        r.title || t("Sự kiện không có tên"),
        r.organizer || "—",
        r.grossRevenue,
        r.refundAmount,
        r.netRevenue,
        r.platformFee !== null ? r.platformFee : t("Chưa đối soát"),
        r.reconciliationStatus === "RECONCILED" ? t("Đã đối soát") : t("Chưa đối soát"),
      ]),
    [t],
  );

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportRevenueReport(queryParams);
    await exportSummaryReportExcel({
      tab: "revenue",
      title: t("Doanh thu") + " - " + t("Báo cáo & thống kê"),
      from: full.from,
      to: full.to,
      filterSummary: [
        state.q ? `${t("Tìm sự kiện")}: ${state.q}` : "",
        state.organizerId ? `${t("Ban tổ chức")}: ${state.organizerId}` : "",
        state.categoryId ? `${t("Thể loại")}: ${state.categoryId}` : "",
        state.paymentMethod ? `${t("Phương thức thanh toán")}: ${state.paymentMethod}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      summaryPairs: [
        [t("Doanh thu vé gộp"), full.summary.grossRevenue],
        [t("Tổng tiền hoàn"), full.summary.refundAmount],
        [t("Doanh thu vé sau hoàn tiền"), full.summary.netRevenue],
        [t("Phí nền tảng"), full.summary.platformFee ?? 0],
      ],
      headers: [
        t("STT"),
        t("Mã sự kiện"),
        t("Sự kiện"),
        t("Ban tổ chức"),
        t("Doanh thu gộp"),
        t("Hoàn tiền"),
        t("Doanh thu sau hoàn"),
        t("Phí nền tảng"),
        t("Trạng thái"),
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
      const full = await exportRevenueReport(queryParams);
      await exportDataTableExcel({
        tab: "revenue",
        from: full.from,
        to: full.to,
        headers: [
          t("STT"),
          t("Mã sự kiện"),
          t("Sự kiện"),
          t("Ban tổ chức"),
          t("Doanh thu gộp"),
          t("Hoàn tiền"),
          t("Doanh thu sau hoàn"),
          t("Phí nền tảng"),
          t("Trạng thái"),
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

  // Biểu đồ trái: Doanh thu theo ngày (AreaChart mượt giống mockup 2)
  const dailyTimeline = useMemo(() => {
    if (!data?.timeline) return [];
    return groupTimelineSeries(data.timeline, "day", (p) => ({
      grossRevenue: p.grossRevenue,
      refundAmount: p.refundAmount,
      netRevenue: p.netRevenue,
    }));
  }, [data]);

  // Biểu đồ phải: So sánh doanh thu theo tuần (Grouped BarChart giống mockup 2)
  const weeklyTimeline = useMemo(() => {
    if (!data?.timeline) return [];
    return groupTimelineSeries(data.timeline, "week", (p) => ({
      grossRevenue: p.grossRevenue,
      refundAmount: p.refundAmount,
      netRevenue: p.netRevenue,
    }));
  }, [data]);

  const grossSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.grossRevenue), [data]);
  const netSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.netRevenue), [data]);
  const refundSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.refundAmount), [data]);

  const detailQuery = `from=${state.from}&to=${state.to}&tab=revenue`;

  const columns: ReportTableColumn<RevenueEventRow>[] = useMemo(
    () => [
      {
        key: "title",
        label: t("Sự kiện"),
        minWidth: 190,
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
        minWidth: 120,
        render: (row) => (
          <span className="block truncate font-medium app-text-main" title={row.organizer}>
            {row.organizer || "—"}
          </span>
        ),
      },
      {
        key: "grossRevenue",
        label: t("Doanh thu gộp"),
        minWidth: 105,
        align: "right",
        sortKey: "grossRevenue",
        render: (row) => (
          <span className="font-bold tabular-nums text-blue-600 dark:text-blue-300">
            {money(row.grossRevenue, locale)}
          </span>
        ),
      },
      {
        key: "refundAmount",
        label: t("Hoàn tiền"),
        minWidth: 88,
        align: "right",
        sortKey: "refundAmount",
        render: (row) => (
          <span
            className={`tabular-nums font-semibold ${row.refundAmount > 0 ? "text-rose-600 dark:text-rose-400" : "app-text-muted"}`}
          >
            {money(row.refundAmount, locale)}
          </span>
        ),
      },
      {
        key: "platformFee",
        label: t("Phí nền tảng"),
        minWidth: 98,
        align: "right",
        sortKey: "platformFee",
        render: (row) =>
          row.platformFee !== null ? (
            <span className="font-semibold tabular-nums app-text-main">{money(row.platformFee, locale)}</span>
          ) : (
            <span className="text-xs app-text-muted">—</span>
          ),
      },
      {
        key: "netRevenue",
        label: t("Doanh thu sau hoàn"),
        minWidth: 110,
        align: "right",
        sortKey: "netRevenue",
        render: (row) => (
          <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
            {money(row.netRevenue, locale)}
          </span>
        ),
      },
      {
        key: "reconciliationStatus",
        label: t("Trạng thái"),
        minWidth: 108,
        render: (row) => <ReportStatusBadge status={row.reconciliationStatus} />,
      },
      {
        key: "actions",
        label: t("Thao tác"),
        minWidth: 74,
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

  const areaColor =
    areaMetric === "grossRevenue"
      ? REPORT_CHART_COLORS.blue
      : areaMetric === "netRevenue"
        ? REPORT_CHART_COLORS.green
        : REPORT_CHART_COLORS.rose;

  const areaLabel =
    areaMetric === "grossRevenue"
      ? t("Doanh thu gộp")
      : areaMetric === "netRevenue"
        ? t("Doanh thu sau hoàn")
        : t("Hoàn tiền");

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
        hasActiveAdvanced={Boolean(state.paymentMethod)}
        advancedFilters={
          <BlogFilterSelect
            label={t("Phương thức thanh toán")}
            value={state.paymentMethod}
            onChange={(e) => onPatch({ paymentMethod: e.target.value, page: 1 })}
          >
            <option value="">{t("Tất cả phương thức")}</option>
            {(data?.options?.paymentMethods ?? []).map((pm) => (
              <option key={pm} value={pm}>
                {pm}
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

      {/* 4 KPI Doanh thu (giống thứ tự màu sắc Mockup 2: Blue / Green / Amber / Violet-Rose) */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Doanh thu vé gộp")}
          value={data ? money(data.summary.grossRevenue, locale) : "—"}
          icon={<DollarSign className="size-4" />}
          tone="blue"
          currentNumber={data?.summary.grossRevenue}
          previousNumber={data?.previous.grossRevenue}
          sparkline={grossSpark}
        />
        <ReportStatCard
          title={t("Doanh thu vé sau hoàn tiền")}
          value={data ? money(data.summary.netRevenue, locale) : "—"}
          icon={<TrendingUp className="size-4" />}
          tone="green"
          currentNumber={data?.summary.netRevenue}
          previousNumber={data?.previous.netRevenue}
          subtext={t("Khác với số tiền đã giải ngân cho Ban tổ chức")}
          sparkline={netSpark}
        />
        <ReportStatCard
          title={t("Phí nền tảng")}
          value={
            data
              ? data.summary.reconciledEventCount > 0 && data.summary.platformFee !== null
                ? money(data.summary.platformFee, locale)
                : t("Chưa đối soát")
              : "—"
          }
          icon={<Percent className="size-4" />}
          tone="amber"
          subtext={
            data
              ? `${data.summary.reconciledEventCount}/${data.summary.totalScopedEvents} ${t("sự kiện")} ${t("Đã đối soát").toLowerCase()}`
              : undefined
          }
        />
        <ReportStatCard
          title={t("Tổng tiền hoàn")}
          value={data ? money(data.summary.refundAmount, locale) : "—"}
          icon={<RotateCcw className="size-4" />}
          tone="indigo"
          currentNumber={data?.summary.refundAmount}
          previousNumber={data?.previous.refundAmount}
          sparkline={refundSpark}
        />
      </section>

      {/* Hàng 2 (58:42 giống Mockup 2): Trái AreaChart theo ngày + Phải Grouped BarChart theo tuần */}
      <div className="report-charts-grid-revenue">
        <ReportChartCard
          title={t("Doanh thu theo ngày")}
          subtitle={
            data
              ? `${t("Tổng")}: ${money(data.summary.grossRevenue, locale)} · ${formatReportPeriod(state.from, state.to)}`
              : formatReportPeriod(state.from, state.to)
          }
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && dailyTimeline.length === 0}
          onRetry={retry}
          controls={
            <select
              aria-label={t("Doanh thu gộp")}
              value={areaMetric}
              onChange={(e) =>
                setAreaMetric(e.target.value as "grossRevenue" | "netRevenue" | "refundAmount")
              }
              className="blog-management-control !min-h-7 !py-0.5 text-xs"
            >
              <option value="grossRevenue">{t("Doanh thu gộp")}</option>
              <option value="netRevenue">{t("Doanh thu sau hoàn")}</option>
              <option value="refundAmount">{t("Hoàn tiền")}</option>
            </select>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyTimeline} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueDailyAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={areaColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={areaColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(v) => formatTimelineBucket(String(v), "day")}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={70}
                tickFormatter={(v) => number(Number(v), locale)}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(v) => formatTimelineBucket(String(v), "day")}
                formatter={(val) => [money(Number(val), locale), areaLabel]}
              />
              <Area
                type="monotone"
                dataKey={areaMetric}
                stroke={areaColor}
                strokeWidth={2.5}
                fill="url(#revenueDailyAreaFill)"
                isAnimationActive={false}
                activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("So sánh doanh thu theo thời gian")}
          subtitle={t("Theo tuần trong kỳ báo cáo")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && weeklyTimeline.length === 0}
          onRetry={retry}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyTimeline} margin={{ top: 8, right: 8, left: 4, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(v) => formatTimelineBucket(String(v), "week")}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={68}
                tickFormatter={(v) => number(Number(v), locale)}
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(v) => formatTimelineBucket(String(v), "week")}
                formatter={(val, name) => [money(Number(val), locale), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
              <Bar
                dataKey="grossRevenue"
                name={t("Doanh thu gộp")}
                fill={REPORT_CHART_COLORS.blue}
                radius={[4, 4, 0, 0]}
                barSize={14}
                isAnimationActive={false}
              />
              <Bar
                dataKey="netRevenue"
                name={t("Doanh thu sau hoàn")}
                fill={REPORT_CHART_COLORS.green}
                radius={[4, 4, 0, 0]}
                barSize={14}
                isAnimationActive={false}
              />
              <Bar
                dataKey="refundAmount"
                name={t("Hoàn tiền")}
                fill={REPORT_CHART_COLORS.purple}
                radius={[4, 4, 0, 0]}
                barSize={14}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>
      </div>

      {/* Bảng Doanh thu theo sự kiện */}
      <ReportDataTable
        title={t("Doanh thu theo sự kiện")}
        icon={<Wallet className="size-4" />}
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
