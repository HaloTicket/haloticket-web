import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Eye, ShoppingBag, ShoppingCart, XCircle } from "lucide-react";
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
import { OrderDetailsModal } from "@/features/organizer/event-manage/components/OrderDetailsModal";
import {
  exportOrdersReport,
  getOrdersReport,
  type OrderReportRow,
  type OrdersReportResponse,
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
import { ReportEventCell } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { ReportStatusBadge } from "../components/ReportStatusBadge";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

const ORDER_STATUS_COLORS: Record<string, string> = {
  PAID: REPORT_CHART_COLORS.green,
  CONFIRMED: REPORT_CHART_COLORS.green,
  PENDING: REPORT_CHART_COLORS.amber,
  CANCELLED: REPORT_CHART_COLORS.rose,
  EXPIRED: REPORT_CHART_COLORS.slate,
  REFUNDED: REPORT_CHART_COLORS.purple,
};

const PAYMENT_METHOD_COLORS: Record<string, string> = {
  VNPAY: REPORT_CHART_COLORS.blue,
  MOMO: REPORT_CHART_COLORS.green,
  ZALOPAY: REPORT_CHART_COLORS.amber,
  VIETQR: REPORT_CHART_COLORS.purple,
  SHOPEEPAY: REPORT_CHART_COLORS.rose,
  BANK_TRANSFER: REPORT_CHART_COLORS.purple,
};

function paymentMethodLabel(method: string | null | undefined, unknownLabel: string): string {
  if (!method || method === "UNKNOWN") return unknownLabel;
  if (method === "VIETQR" || method === "BANK_TRANSFER") return "VietQR";
  if (method === "MOMO") return "MoMo";
  if (method === "ZALOPAY") return "ZaloPay";
  if (method === "SHOPEEPAY") return "ShopeePay";
  return method;
}

interface OrdersReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function OrdersReportTab({
  state,
  onPatch,
  onReset,
  onRegisterExport,
}: OrdersReportTabProps) {
  const { t, locale, statusText } = useReportTranslation();
  const [granularity, setGranularity] = useState<TimelineGranularity>("day");
  const [selectedOrder, setSelectedOrder] = useState<OrderReportRow | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const today = hcmToday();
  const validPeriod = isValidReportPeriod(state.from, state.to) && state.to <= today;

  const queryParams = useMemo(() => {
    const min = state.minAmount && Number.isFinite(Number(state.minAmount)) ? Number(state.minAmount) : undefined;
    const max = state.maxAmount && Number.isFinite(Number(state.maxAmount)) ? Number(state.maxAmount) : undefined;
    return {
      from: state.from,
      to: state.to,
      q: state.q || undefined,
      organizerId: state.organizerId || undefined,
      eventId: state.eventId || undefined,
      paymentMethod: state.paymentMethod || undefined,
      status: state.status || undefined,
      minAmount: min,
      maxAmount: max,
      sort: state.sort || "createdAt",
      dir: state.dir,
      page: state.page,
      size: state.size,
    };
  }, [state]);

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<OrdersReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getOrdersReport(queryParams, signal),
  );

  const buildRowsForExport = useCallback(
    (rows: OrderReportRow[]) =>
      rows.map((r, idx) => [
        idx + 1,
        r.bookingCode || r.bookingId,
        r.customerName || "—",
        r.eventTitle || r.eventId,
        r.tickets,
        r.totalAmount,
        r.paymentMethod || "—",
        statusText(r.status),
        r.createdAt ? formatHcmInstant(r.createdAt) : "—",
      ]),
    [statusText],
  );

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportOrdersReport(queryParams);
    await exportSummaryReportExcel({
      tab: "orders",
      title: t("Đơn hàng") + " - " + t("Báo cáo & thống kê"),
      from: full.from,
      to: full.to,
      filterSummary: [
        state.q ? `${t("Tìm sự kiện")}: ${state.q}` : "",
        state.organizerId ? `${t("Ban tổ chức")}: ${state.organizerId}` : "",
        state.eventId ? `${t("Sự kiện")}: ${state.eventId}` : "",
        state.status ? `${t("Trạng thái")}: ${statusText(state.status)}` : "",
        state.paymentMethod ? `${t("Phương thức thanh toán")}: ${state.paymentMethod}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      summaryPairs: [
        [t("Tổng đơn hàng"), full.summary.totalOrders],
        [t("Đơn đã thanh toán"), full.summary.paidOrders],
        [t("Đơn chờ thanh toán"), full.summary.pendingOrders],
        [t("Đơn đã hủy / hoàn tiền"), full.summary.cancelledOrRefundedOrders],
      ],
      headers: [
        t("STT"),
        t("Mã đơn"),
        t("Khách hàng"),
        t("Sự kiện"),
        t("Số vé"),
        t("Giá trị đơn"),
        t("Phương thức thanh toán"),
        t("Trạng thái"),
        t("Thời gian đặt"),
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
      const full = await exportOrdersReport(queryParams);
      await exportDataTableExcel({
        tab: "orders",
        from: full.from,
        to: full.to,
        headers: [
          t("STT"),
          t("Mã đơn"),
          t("Khách hàng"),
          t("Sự kiện"),
          t("Số vé"),
          t("Giá trị đơn"),
          t("Phương thức thanh toán"),
          t("Trạng thái"),
          t("Thời gian đặt"),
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

  const chartTimeline = useMemo(() => {
    if (!data?.timeline) return [];
    return groupTimelineSeries(data.timeline, granularity, (p) => ({
      total: p.paid + p.pending + p.cancelled + p.expired + p.refunded,
      paid: p.paid,
      pending: p.pending,
      cancelled: p.cancelled + p.expired + p.refunded,
    }));
  }, [data, granularity]);

  const totalSpark = useMemo(
    () => (data?.timeline ?? []).map((p) => p.paid + p.pending + p.cancelled + p.expired + p.refunded),
    [data],
  );
  const paidSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.paid), [data]);
  const pendingSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.pending), [data]);
  const cancelSpark = useMemo(
    () => (data?.timeline ?? []).map((p) => p.cancelled + p.expired + p.refunded),
    [data],
  );

  const statusDistribution = useMemo(() => data?.byStatus ?? [], [data]);
  const paymentMethodBars = useMemo(
    () =>
      (data?.byPaymentMethod ?? []).map((item) => ({
        ...item,
        label: paymentMethodLabel(item.method, t("Chưa rõ")),
        color: PAYMENT_METHOD_COLORS[item.method] ?? REPORT_CHART_COLORS.cyan,
      })),
    [data, t],
  );

  const statusChipOptions = useMemo(
    () => [
      { value: "", label: t("Tất cả"), showDot: false },
      { value: "PAID_GROUP", label: t("Đã thanh toán"), semanticColor: "success" as const },
      { value: "PENDING", label: t("Chờ thanh toán"), semanticColor: "pending" as const },
      { value: "CANCELLED", label: t("Đã hủy"), semanticColor: "failure" as const },
      { value: "REFUNDED", label: t("Đã hoàn tiền"), semanticColor: "review" as const },
    ],
    [t],
  );

  const columns: ReportTableColumn<OrderReportRow>[] = useMemo(
    () => [
      {
        key: "bookingCode",
        label: t("Mã đơn"),
        minWidth: 112,
        sortKey: "bookingCode",
        render: (row) => (
          <button
            type="button"
            onClick={() => setSelectedOrder(row)}
            className="block max-w-full truncate font-mono text-xs font-bold text-brand-primary hover:underline cursor-pointer"
            title={row.bookingCode || row.bookingId}
          >
            {row.bookingCode || row.bookingId}
          </button>
        ),
      },
      {
        key: "customerName",
        label: t("Khách hàng"),
        minWidth: 145,
        sortKey: "customerName",
        render: (row) => (
          <span className="block truncate font-semibold app-text-main" title={row.customerName ?? undefined}>
            {row.customerName || "—"}
          </span>
        ),
      },
      {
        key: "eventTitle",
        label: t("Sự kiện"),
        minWidth: 185,
        render: (row) => (
          <ReportEventCell
            title={row.eventTitle}
            category={row.organizer}
          />
        ),
      },
      {
        key: "totalAmount",
        label: t("Giá trị"),
        minWidth: 96,
        align: "right",
        sortKey: "totalAmount",
        render: (row) => (
          <span className="font-bold tabular-nums text-blue-600 dark:text-blue-300">
            {money(row.totalAmount, locale)}
          </span>
        ),
      },
      {
        key: "paymentMethod",
        label: t("Thanh toán"),
        minWidth: 96,
        render: (row) => (
          <span className="inline-flex items-center rounded-md border app-border px-2 py-0.5 text-[11px] font-semibold app-text-main">
            {paymentMethodLabel(row.paymentMethod, "—")}
          </span>
        ),
      },
      {
        key: "status",
        label: t("Trạng thái"),
        minWidth: 104,
        sortKey: "status",
        render: (row) => (
          <ReportStatusBadge
            status={row.status}
            label={row.status === "PENDING" ? t("Chờ thanh toán") : undefined}
          />
        ),
      },
      {
        key: "createdAt",
        label: t("Thời gian đặt"),
        minWidth: 108,
        sortKey: "createdAt",
        render: (row) => (
          <span className="text-xs tabular-nums app-text-muted">
            {row.createdAt ? formatHcmInstant(row.createdAt) : "—"}
          </span>
        ),
      },
      {
        key: "actions",
        label: t("Thao tác"),
        minWidth: 74,
        align: "center",
        render: (row) => (
          <button
            type="button"
            onClick={() => setSelectedOrder(row)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 cursor-pointer"
          >
            <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("Xem")}</span>
          </button>
        ),
      },
    ],
    [locale, t],
  );

  const handleSort = (key: string) => {
    const nextDir = state.sort === key && state.dir === "desc" ? "asc" : "desc";
    onPatch({ sort: key, dir: nextDir, page: 1 });
  };

  return (
    <div className="space-y-4">
      <ReportFilterBar
        state={state}
        searchPlaceholder={t("Tìm mã đơn, khách hàng hoặc tên sự kiện")}
        periodBasisLabel={`${t("Thời gian đặt đơn")} · Asia/Ho_Chi_Minh`}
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
            onChange: (value) => onPatch({ eventId: value, page: 1 }),
          },
          {
            id: "paymentMethod",
            label: t("Phương thức thanh toán"),
            value: state.paymentMethod,
            options: [
              { value: "", label: t("Tất cả phương thức") },
              ...(data?.options?.paymentMethods ?? []).map((pm) => ({ value: pm, label: pm })),
            ],
            onChange: (value) => onPatch({ paymentMethod: value, page: 1 }),
          },
        ]}
        statusChips={{
          label: t("Trạng thái"),
          value: state.status,
          options: statusChipOptions,
          onChange: (value) => onPatch({ status: value, page: 1 }),
        }}
        hasActiveAdvanced={Boolean(state.minAmount || state.maxAmount)}
        advancedFilters={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium app-text-muted">
              <span>{t("Giá trị tối thiểu")}</span>
              <input
                type="number"
                min={0}
                step={10000}
                placeholder="0"
                value={state.minAmount}
                onChange={(e) => onPatch({ minAmount: e.target.value, page: 1 })}
                className="blog-management-control w-32 tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium app-text-muted">
              <span>{t("Giá trị tối đa")}</span>
              <input
                type="number"
                min={0}
                step={10000}
                placeholder="∞"
                value={state.maxAmount}
                onChange={(e) => onPatch({ maxAmount: e.target.value, page: 1 })}
                className="blog-management-control w-32 tabular-nums"
              />
            </label>
          </div>
        }
        onPatch={onPatch}
        onReset={onReset}
      />

      {/* 4 KPI Đơn hàng (Mockup 4: Blue / Green / Amber / Rose + sparklines) */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Tổng đơn hàng")}
          value={data ? number(data.summary.totalOrders, locale) : "—"}
          icon={<ShoppingCart className="size-4" />}
          tone="blue"
          currentNumber={data?.summary.totalOrders}
          previousNumber={data?.previous.totalOrders}
          sparkline={totalSpark}
        />
        <ReportStatCard
          title={t("Đơn đã thanh toán")}
          value={data ? number(data.summary.paidOrders, locale) : "—"}
          icon={<CheckCircle2 className="size-4" />}
          tone="green"
          currentNumber={data?.summary.paidOrders}
          previousNumber={data?.previous.paidOrders}
          sparkline={paidSpark}
        />
        <ReportStatCard
          title={t("Đơn chờ thanh toán")}
          value={data ? number(data.summary.pendingOrders, locale) : "—"}
          icon={<Clock className="size-4" />}
          tone="amber"
          currentNumber={data?.summary.pendingOrders}
          previousNumber={data?.previous.pendingOrders}
          sparkline={pendingSpark}
        />
        <ReportStatCard
          title={t("Đơn đã hủy / hoàn tiền")}
          value={data ? number(data.summary.cancelledOrRefundedOrders, locale) : "—"}
          icon={<XCircle className="size-4" />}
          tone="rose"
          currentNumber={data?.summary.cancelledOrRefundedOrders}
          previousNumber={data?.previous.cancelledOrRefundedOrders}
          sparkline={cancelSpark}
        />
      </section>

      {/* Hàng 2 (3 cột 40:32:28 giống Mockup 4): Area theo thời gian + Donut trạng thái + Bar phương thức thanh toán */}
      <div className="report-charts-grid-3-orders">
        <ReportChartCard
          title={t("Số đơn hàng theo thời gian")}
          subtitle={
            data
              ? `${t("Tổng")}: ${number(data.summary.totalOrders, locale)} ${t("đơn hàng")} (${formatReportPeriod(state.from, state.to)})`
              : formatReportPeriod(state.from, state.to)
          }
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
            <AreaChart data={chartTimeline} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ordersAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={REPORT_CHART_COLORS.blue} stopOpacity={0.26} />
                  <stop offset="95%" stopColor={REPORT_CHART_COLORS.blue} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={34}
                allowDecimals={false}
                tickFormatter={(v) => number(Number(v), locale)}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                labelFormatter={(v) => formatTimelineBucket(String(v), granularity)}
                formatter={(val) => [number(Number(val), locale), t("Đơn hàng")]}
              />
              <Area
                type="monotone"
                dataKey="total"
                name={t("Đơn hàng")}
                stroke={REPORT_CHART_COLORS.blue}
                strokeWidth={2.5}
                fill="url(#ordersAreaFill)"
                isAnimationActive={false}
                activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("Tỷ trọng trạng thái đơn hàng")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && statusDistribution.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-center gap-2">
            <div className="relative h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDistribution}
                    dataKey="count"
                    nameKey="status"
                    innerRadius="58%"
                    outerRadius="86%"
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {statusDistribution.map((item) => (
                      <Cell
                        key={item.status}
                        fill={ORDER_STATUS_COLORS[item.status] ?? REPORT_CHART_COLORS.slate}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={REPORT_TOOLTIP_STYLE}
                    formatter={(val, name) => [
                      number(Number(val), locale),
                      String(name) === "PENDING" ? t("Chờ thanh toán") : statusText(String(name)),
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold tabular-nums app-text-main">
                  {data ? number(data.summary.totalOrders, locale) : "—"}
                </span>
                <span className="text-[10px] font-semibold app-text-muted">{t("đơn hàng")}</span>
              </div>
            </div>

            <ul className="space-y-2 text-xs">
              {statusDistribution.map((s) => (
                <li key={s.status} className="flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: ORDER_STATUS_COLORS[s.status] ?? REPORT_CHART_COLORS.slate }}
                    />
                    <span className="truncate font-medium app-text-main">
                      {s.status === "PENDING" ? t("Chờ thanh toán") : statusText(s.status)}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums app-text-main">
                    {formatPercent(s.sharePercent, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </ReportChartCard>

        <ReportChartCard
          title={t("Đơn hàng theo phương thức thanh toán")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && paymentMethodBars.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={paymentMethodBars} margin={{ top: 18, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "var(--text-main)", fontWeight: 600 }}
                axisLine={{ stroke: "var(--border-color)" }}
                tickLine={false}
              />
              <YAxis
                width={32}
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={REPORT_TOOLTIP_STYLE}
                formatter={(val, _name, item) => {
                  const row = item?.payload as { amount?: number } | undefined;
                  return [
                    `${number(Number(val), locale)} (${row ? money(row.amount ?? 0, locale) : ""})`,
                    t("Đơn hàng"),
                  ];
                }}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={28} isAnimationActive={false}>
                {paymentMethodBars.map((entry) => (
                  <Cell key={entry.method} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="count"
                  position="top"
                  formatter={(v) => number(Number(v), locale)}
                  style={{ fontSize: 11, fontWeight: 700, fill: "var(--text-main)" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>
      </div>

      {/* Bảng Danh sách đơn hàng */}
      <ReportDataTable
        title={t("Danh sách đơn hàng")}
        icon={<ShoppingBag className="size-4" />}
        itemLabel={t("đơn hàng")}
        rows={data?.rows ?? []}
        rowKey={(r) => r.bookingId}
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

      {selectedOrder && (
        <OrderDetailsModal
          isOpen={Boolean(selectedOrder)}
          onClose={() => setSelectedOrder(null)}
          order={{
            id: selectedOrder.bookingId,
            bookingCode: selectedOrder.bookingCode,
            customerName: selectedOrder.customerName,
            customerEmail: selectedOrder.customerEmail,
            eventId: selectedOrder.eventId,
            totalAmount: selectedOrder.totalAmount,
            status: selectedOrder.status,
            paymentMethod: selectedOrder.paymentMethod,
            createdAt: selectedOrder.createdAt,
            updatedAt: selectedOrder.updatedAt,
            items: selectedOrder.items,
          }}
        />
      )}
    </div>
  );
}
