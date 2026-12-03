import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Eye, Percent, QrCode, Ticket } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  exportCheckinReport,
  getCheckinReport,
  type CheckinEventRow,
  type CheckinReportResponse,
} from "@/services/adminReportsApi";
import {
  formatHcmInstant,
  formatPercent,
  formatTimelineBucket,
  hcmToday,
  formatReportPeriod,
  isValidReportPeriod,
  number,
  reportRequestError,
  type SharedReportUrlState,
} from "@/utils/reportUtils";
import { CheckinReportDetailModal } from "../components/CheckinReportDetailModal";
import { ReportChartCard } from "../components/ReportChartCard";
import { REPORT_CHART_COLORS, REPORT_TOOLTIP_STYLE } from "../components/reportChartTheme";
import { ReportDataTable, type ReportTableColumn } from "../components/ReportDataTable";
import { ReportEventCell, ReportProgressBar } from "../components/ReportEventCell";
import { ReportFilterBar } from "../components/ReportFilterBar";
import { ReportStatCard } from "../components/ReportStatCard";
import { exportDataTableExcel, exportSummaryReportExcel } from "../components/reportExport";
import { useReportTabQuery } from "../components/useReportTabQuery";
import { useReportTranslation } from "../components/useReportTranslation";

interface CheckinReportTabProps {
  state: SharedReportUrlState;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
  onRegisterExport: (fn: (() => Promise<void>) | null, canExport: boolean, refreshFn?: (() => void) | null) => void;
}

export function CheckinReportTab({
  state,
  onPatch,
  onReset,
  onRegisterExport,
}: CheckinReportTabProps) {
  const { t, locale } = useReportTranslation();
  const [chartMetric, setChartMetric] = useState<"checkedIn" | "failedScans">("checkedIn");
  const [selectedEventDetail, setSelectedEventDetail] = useState<CheckinEventRow | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const today = hcmToday();
  const validPeriod = isValidReportPeriod(state.from, state.to) && state.to <= today;

  const queryParams = useMemo(
    () => ({
      from: state.from,
      to: state.to,
      q: state.q || undefined,
      organizerId: state.organizerId || undefined,
      eventId: state.eventId || undefined,
      showtimeId: state.showtimeId || undefined,
      gate: state.gate || undefined,
      includeUpcoming: state.includeUpcoming,
      sort: state.sort || "checkinRate",
      dir: state.dir,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const requestKey = JSON.stringify(queryParams);
  const { data, loading, refreshing, errorMessage, retry } = useReportTabQuery<CheckinReportResponse>(
    validPeriod,
    requestKey,
    (signal) => getCheckinReport(queryParams, signal),
  );

  const hasFailedScanLogs = Boolean(data?.hasFailedScanLogs);

  const buildRowsForExport = useCallback(
    (rows: CheckinEventRow[]) =>
      rows.map((r, idx) => {
        const base: Array<string | number> = [
          idx + 1,
          r.eventId,
          r.title || t("Sự kiện không có tên"),
          r.organizer || "—",
          r.eligibleTickets,
          r.checkedInTickets,
          r.notCheckedInTickets,
          r.checkinRate !== null ? `${r.checkinRate}%` : "—",
        ];
        if (hasFailedScanLogs) base.push(r.failedScans);
        return base;
      }),
    [hasFailedScanLogs, t],
  );

  const exportHeaders = useMemo(() => {
    const base = [
      t("STT"),
      t("Mã sự kiện"),
      t("Sự kiện"),
      t("Ban tổ chức"),
      t("Vé hợp lệ"),
      t("Đã check-in"),
      t("Chưa check-in"),
      t("Tỷ lệ check-in"),
    ];
    if (hasFailedScanLogs) base.push(t("Lượt quét lỗi"));
    return base;
  }, [hasFailedScanLogs, t]);

  const handleExportSummary = useCallback(async () => {
    if (!data) return;
    const full = await exportCheckinReport(queryParams);
    await exportSummaryReportExcel({
      tab: "checkin",
      title: t("Check-in") + " - " + t("Báo cáo & thống kê"),
      from: full.from,
      to: full.to,
      filterSummary: [
        state.q ? `${t("Tìm sự kiện")}: ${state.q}` : "",
        state.organizerId ? `${t("Ban tổ chức")}: ${state.organizerId}` : "",
        state.eventId ? `${t("Sự kiện")}: ${state.eventId}` : "",
        state.showtimeId ? `${t("Suất diễn")}: ${state.showtimeId}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      summaryPairs: [
        [t("Vé hợp lệ thuộc phạm vi check-in"), full.summary.eligibleTickets],
        [t("Vé đã check-in"), full.summary.checkedInTickets],
        [t("Vé chưa check-in"), full.summary.notCheckedInTickets],
        [t("Tỷ lệ check-in"), full.summary.checkinRate !== null ? `${full.summary.checkinRate}%` : "—"],
      ],
      headers: exportHeaders,
      rows: buildRowsForExport(full.rows),
    });
  }, [buildRowsForExport, data, exportHeaders, queryParams, state, t]);

  useEffect(() => {
    onRegisterExport(data ? handleExportSummary : null, Boolean(data && !loading), retry);
  }, [data, loading, handleExportSummary, onRegisterExport, retry]);

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const full = await exportCheckinReport(queryParams);
      await exportDataTableExcel({
        tab: "checkin",
        from: full.from,
        to: full.to,
        headers: exportHeaders,
        rows: buildRowsForExport(full.rows),
      });
      toast.success(t("Đã xuất tệp Excel thành công."));
    } catch (err) {
      toast.error(t(reportRequestError(err, true)));
    } finally {
      setExportingExcel(false);
    }
  };

  const checkinSpark = useMemo(() => (data?.timeline ?? []).map((p) => p.checkedIn), [data]);

  const checkinDonutData = useMemo(() => {
    if (!data || data.summary.eligibleTickets <= 0) return [];
    return [
      { key: "in", name: t("Đã check-in"), value: data.summary.checkedInTickets, color: REPORT_CHART_COLORS.green },
      { key: "out", name: t("Chưa check-in"), value: data.summary.notCheckedInTickets, color: "#CBD5E1" },
    ];
  }, [data, t]);

  const eventRateBars = useMemo(
    () => (data?.byEvent ?? []).filter((e) => e.eligibleTickets > 0).slice(0, 5),
    [data],
  );

  const columns: ReportTableColumn<CheckinEventRow>[] = useMemo(() => {
    const base: ReportTableColumn<CheckinEventRow>[] = [
      {
        key: "title",
        label: t("Sự kiện"),
        minWidth: 195,
        sortKey: "title",
        render: (row) => (
          <ReportEventCell
            title={row.title}
            category={row.category}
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
        key: "eligibleTickets",
        label: t("Vé hợp lệ"),
        minWidth: 82,
        align: "right",
        sortKey: "eligibleTickets",
        render: (row) => <span className="tabular-nums font-semibold">{number(row.eligibleTickets, locale)}</span>,
      },
      {
        key: "checkedInTickets",
        label: t("Đã vào"),
        minWidth: 74,
        align: "right",
        sortKey: "checkedInTickets",
        render: (row) => (
          <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-300">
            {number(row.checkedInTickets, locale)}
          </span>
        ),
      },
      {
        key: "notCheckedInTickets",
        label: t("Còn lại"),
        minWidth: 74,
        align: "right",
        sortKey: "notCheckedInTickets",
        render: (row) => (
          <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-300">
            {number(row.notCheckedInTickets, locale)}
          </span>
        ),
      },
      {
        key: "checkinRate",
        label: t("Tỷ lệ check-in"),
        minWidth: 118,
        align: "right",
        sortKey: "checkinRate",
        render: (row) => <ReportProgressBar percent={row.checkinRate} tone="green" />,
      },
    ];

    if (hasFailedScanLogs) {
      base.push({
        key: "failedScans",
        label: t("Lượt quét lỗi"),
        minWidth: 88,
        align: "right",
        sortKey: "failedScans",
        render: (row) => (
          <span
            className={`tabular-nums font-semibold ${row.failedScans > 0 ? "text-rose-600 dark:text-rose-400" : "app-text-muted"}`}
          >
            {number(row.failedScans, locale)}
          </span>
        ),
      });
    }

    base.push({
      key: "actions",
      label: t("Thao tác"),
      minWidth: 124,
      align: "center",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedEventDetail(row)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 cursor-pointer"
        >
          <Eye className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("Xem chi tiết")}</span>
        </button>
      ),
    });

    return base;
  }, [hasFailedScanLogs, locale, t]);

  const handleSort = (key: string) => {
    const nextDir = state.sort === key && state.dir === "desc" ? "asc" : "desc";
    onPatch({ sort: key, dir: nextDir, page: 1 });
  };

  const activeMetric = !hasFailedScanLogs && chartMetric === "failedScans" ? "checkedIn" : chartMetric;

  return (
    <div className="space-y-4">
      <ReportFilterBar
        state={state}
        searchPlaceholder={t("Tìm tên hoặc mã sự kiện")}
        periodBasisLabel={
          data?.snapshotAt
            ? `${t("Thời gian check-in")} · ${formatHcmInstant(data.snapshotAt)}`
            : t("Thời gian check-in")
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
            onChange: (value) => onPatch({ eventId: value, showtimeId: "", page: 1 }),
          },
          ...(data?.options?.showtimes && data.options.showtimes.length > 0
            ? [
                {
                  id: "showtimeId",
                  label: t("Suất diễn"),
                  value: state.showtimeId,
                  options: [
                    { value: "", label: t("Tất cả suất diễn") },
                    ...data.options.showtimes.map((st) => ({ value: st.id, label: st.name })),
                  ],
                  onChange: (value: string) => onPatch({ showtimeId: value, page: 1 }),
                },
              ]
            : []),
        ]}
        extraChipRowSlot={
          <label className="inline-flex items-center gap-1.5 text-xs font-medium app-text-main cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.includeUpcoming}
              onChange={(e) => onPatch({ includeUpcoming: e.target.checked, page: 1 })}
              className="size-3.5 rounded accent-blue-600 cursor-pointer"
            />
            <span>{t("Bao gồm sự kiện chưa diễn ra")}</span>
          </label>
        }
        hasActiveAdvanced={Boolean(state.gate)}
        advancedFilters={
          data?.hasGateData ? (
            <BlogFilterSelect
              label={t("Cổng check-in")}
              value={state.gate}
              onChange={(e) => onPatch({ gate: e.target.value, page: 1 })}
            >
              <option value="">{t("Tất cả cổng")}</option>
              {(data?.options?.gates ?? []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </BlogFilterSelect>
          ) : undefined
        }
        onPatch={onPatch}
        onReset={onReset}
      />

      {/* 4 KPI Check-in (Mockup 6: Blue / Green / Amber / Violet + sparklines) */}
      <section className="report-kpi-grid">
        <ReportStatCard
          title={t("Vé hợp lệ thuộc phạm vi check-in")}
          value={data ? number(data.summary.eligibleTickets, locale) : "—"}
          icon={<Ticket className="size-4" />}
          tone="blue"
          subtext={
            data && data.summary.excludedUpcomingEvents > 0 && !data.includeUpcoming
              ? t("Loại trừ {{count}} sự kiện chưa diễn ra", {
                  count: data.summary.excludedUpcomingEvents,
                })
              : undefined
          }
        />
        <ReportStatCard
          title={t("Vé đã check-in")}
          value={data ? number(data.summary.checkedInTickets, locale) : "—"}
          icon={<CheckCircle2 className="size-4" />}
          tone="green"
          sparkline={checkinSpark}
        />
        <ReportStatCard
          title={t("Vé chưa check-in")}
          value={data ? number(data.summary.notCheckedInTickets, locale) : "—"}
          icon={<Clock className="size-4" />}
          tone="amber"
        />
        <ReportStatCard
          title={t("Tỷ lệ check-in")}
          value={data ? formatPercent(data.summary.checkinRate, locale) : "—"}
          icon={<Percent className="size-4" />}
          tone="indigo"
          subtext={
            data
              ? `${number(data.summary.checkedInTickets, locale)} / ${number(data.summary.eligibleTickets, locale)}`
              : undefined
          }
        />
      </section>

      {/* Hàng 2 (3 cột 44:26:30 giống Mockup 6): Bar theo thời gian + Donut tỷ lệ check-in + Progress bars theo sự kiện */}
      <div className="report-charts-grid-3-checkin">
        <ReportChartCard
          title={t("Lượt check-in theo thời gian")}
          subtitle={
            data?.timelineGranularity === "hour"
              ? `${t("Khung giờ")} · ${formatReportPeriod(state.from, state.to)}`
              : `${t("Tổng")}: ${number(data?.summary.checkedInTickets ?? 0, locale)} · ${formatReportPeriod(state.from, state.to)}`
          }
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && (data?.timeline ?? []).every((p) => p.checkedIn === 0 && p.failedScans === 0)}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
          controls={
            hasFailedScanLogs ? (
              <select
                aria-label={t("Lượt check-in")}
                value={activeMetric}
                onChange={(e) => setChartMetric(e.target.value as "checkedIn" | "failedScans")}
                className="blog-management-control !min-h-7 !py-0.5 text-xs"
              >
                <option value="checkedIn">{t("Lượt check-in")}</option>
                <option value="failedScans">{t("Quét lỗi")}</option>
              </select>
            ) : undefined
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.timeline ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
              <XAxis
                dataKey="label"
                tickFormatter={(v) =>
                  data?.timelineGranularity === "hour"
                    ? String(v)
                    : formatTimelineBucket(String(v), "day")
                }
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
                labelFormatter={(v) =>
                  data?.timelineGranularity === "hour"
                    ? String(v)
                    : formatTimelineBucket(String(v), "day")
                }
                formatter={(val, name) => [number(Number(val), locale), String(name)]}
              />
              <Bar
                dataKey={activeMetric}
                name={activeMetric === "checkedIn" ? t("Đã check-in") : t("Lượt quét lỗi")}
                fill={activeMetric === "checkedIn" ? REPORT_CHART_COLORS.blue : REPORT_CHART_COLORS.rose}
                radius={[5, 5, 0, 0]}
                barSize={14}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </ReportChartCard>

        <ReportChartCard
          title={t("Tỷ lệ check-in")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && checkinDonutData.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <div className="flex h-full flex-col items-center justify-between gap-2">
            <div className="relative h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={checkinDonutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="88%"
                    startAngle={90}
                    endAngle={-270}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {checkinDonutData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={REPORT_TOOLTIP_STYLE}
                    formatter={(val, name) => [number(Number(val), locale), String(name)]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold tabular-nums app-text-main">
                  {data ? formatPercent(data.summary.checkinRate, locale) : "—"}
                </span>
                <span className="text-[11px] font-medium app-text-muted">{t("Đã check-in")}</span>
              </div>
            </div>

            <div className="w-full space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 app-text-muted">
                  <span className="size-2.5 rounded-sm bg-emerald-500" />
                  {t("Đã check-in")}:
                </span>
                <span className="font-bold tabular-nums app-text-main">
                  {data ? number(data.summary.checkedInTickets, locale) : "—"} (
                  {data ? formatPercent(data.summary.checkinRate, locale) : "—"})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 app-text-muted">
                  <span className="size-2.5 rounded-sm bg-slate-300 dark:bg-slate-600" />
                  {t("Chưa check-in")}:
                </span>
                <span className="font-bold tabular-nums app-text-main">
                  {data ? number(data.summary.notCheckedInTickets, locale) : "—"} (
                  {data && data.summary.checkinRate !== null
                    ? formatPercent(Math.max(0, 100 - data.summary.checkinRate), locale)
                    : "—"}
                  )
                </span>
              </div>
            </div>
          </div>
        </ReportChartCard>

        <ReportChartCard
          title={t("Tỷ lệ check-in theo sự kiện")}
          loading={loading}
          error={errorMessage}
          empty={!loading && !errorMessage && eventRateBars.length === 0}
          onRetry={retry}
          bodyHeightClass="report-chart-body-compact"
        >
          <div className="flex h-full flex-col justify-center gap-3.5 pr-1">
            {eventRateBars.map((ev) => {
              const pct = ev.checkinRate ?? 0;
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
                      style={{
                        width: `${Math.max(pct > 0 ? 4 : 0, Math.min(100, pct))}%`,
                        backgroundColor: REPORT_CHART_COLORS.green,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </ReportChartCard>
      </div>

      {/* Bảng Thống kê check-in theo sự kiện */}
      <ReportDataTable
        title={t("Thống kê check-in theo sự kiện")}
        icon={<QrCode className="size-4" />}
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

      <CheckinReportDetailModal
        event={selectedEventDetail}
        hasFailedScanLogs={hasFailedScanLogs}
        onClose={() => setSelectedEventDetail(null)}
      />
    </div>
  );
}
