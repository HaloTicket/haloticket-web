import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiCpu,
  FiDatabase,
  FiExternalLink,
  FiFileText,
  FiLayers,
  FiServer,
  FiShield,
  FiZap,
} from "react-icons/fi";
import { SiGrafana, SiPrometheus } from "react-icons/si";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type {
  MonitoringEnvelope,
  MonitoringOverviewData,
  MonitoringTabId,
  UptimeRange,
  UptimeSeriesData,
} from "@/types/monitoring";
import lokiIcon from "./loki.svg";
import { MonitoringSparkline, MonitoringStatusBanner } from "./MonitoringStatusBanner";
import {
  formatBytes,
  formatCoveragePct,
  formatMs,
  formatPercent,
  formatTimestamp,
  sourceStatusBadge,
  useMonitoringLabel,
} from "./monitoringUtils";

interface OverviewTabProps {
  overview: MonitoringEnvelope<MonitoringOverviewData> | null;
  loading: boolean;
  error: MonitoringErrorInfo | null;
  onRetry: () => void;
  refreshKey: number;
  grafanaUrl: string | null;
  onNavigateTab: (tab: MonitoringTabId, opts?: { serviceId?: string }) => void;
}

function formatChartTime(timestamp: string, locale: string, range: UptimeRange): string {
  const time = new Date(timestamp);
  return range === "24h"
    ? time.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
    : time.toLocaleDateString(locale, { day: "2-digit", month: "2-digit" });
}

const observabilityAppearance = {
  prometheus: { icon: <SiPrometheus className="size-5" />, tone: "text-orange-600 bg-orange-500/10", vi: "Thu thập metric", en: "Collects metrics" },
  loki: { icon: <img src={lokiIcon} alt="" className="size-5" />, tone: "text-amber-500 bg-amber-500/10", vi: "Thu thập nhật ký", en: "Stores logs" },
  grafana: { icon: <SiGrafana className="size-5" />, tone: "text-orange-500 bg-orange-500/10", vi: "Trực quan hóa dữ liệu", en: "Visualizes data" },
  alloy: { icon: <FiLayers className="size-5" />, tone: "text-violet-500 bg-violet-500/10", vi: "Chuyển tiếp dữ liệu", en: "Forwards telemetry" },
  "blackbox-exporter": { icon: <FiActivity className="size-5" />, tone: "text-blue-600 bg-blue-500/10", vi: "Kiểm tra endpoint", en: "Probes endpoints" },
};

export function OverviewTab({
  overview,
  loading,
  error,
  onRetry,
  refreshKey,
  grafanaUrl,
  onNavigateTab,
}: OverviewTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [range, setRange] = useState<UptimeRange>("24h");
  const [uptimeResult, setUptimeResult] = useState<{
    range: UptimeRange;
    envelope: MonitoringEnvelope<UptimeSeriesData>;
  } | null>(null);
  const [uptimeLoading, setUptimeLoading] = useState(true);
  const [uptimeError, setUptimeError] = useState<MonitoringErrorInfo | null>(null);

  const loadUptime = useCallback(async (targetRange: UptimeRange, signal?: AbortSignal) => {
    setUptimeLoading(true);
    try {
      const res = await monitoringApi.getUptime(targetRange, signal);
      if (signal?.aborted) return;
      setUptimeResult({ range: targetRange, envelope: res });
      setUptimeError(null);
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) return;
      setUptimeResult(null);
      setUptimeError(resolveMonitoringError(err));
    } finally {
      if (!signal?.aborted) setUptimeLoading(false);
    }
  }, [monitoringApi]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadUptime(range, controller.signal));
    return () => controller.abort();
  }, [range, refreshKey, loadUptime]);

  const noData = label("Chưa có dữ liệu", "No data");
  const data = overview?.data ?? null;
  const servicesList = useMemo(() => data?.services ?? [], [data?.services]);
  const obsList = data?.observability ?? [];
  const recentAlerts = data?.alerts ?? [];
  const uptimeEnv = uptimeResult?.range === range ? uptimeResult.envelope : null;

  const uptimeSeries = useMemo(() => {
    const raw = uptimeEnv?.data?.series ?? [];
    return raw.map((point) => ({
      ...point,
      timeLabel: formatChartTime(point.timestamp, locale, range),
    }));
  }, [uptimeEnv?.data?.series, locale, range]);

  const latencySparkValues = useMemo(
    () => uptimeSeries.slice(-16).map((p) => p.latencyMs),
    [uptimeSeries],
  );

  const coveragePct = formatCoveragePct(uptimeEnv?.data?.coverage ?? uptimeEnv?.dataCoverage);
  const historyCoverage = formatCoveragePct(data?.historyCoverage30d);
  const demoData = overview?.source === "demo-db";
  const hasUptimePoints = uptimeSeries.some((p) => p.uptimePct !== null || p.latencyMs !== null);

  const eurekaRow = useMemo(
    () => servicesList.find((s) => s.id === "eureka" || s.id === "discovery-server"),
    [servicesList],
  );

  const connectedObsCount = obsList.filter((o) => o.status === "CONNECTED").length;
  const unknownServices = data?.servicesUnknown ?? servicesList.filter((row) => row.status === "UNKNOWN").length;

  const highlightedServices = useMemo(() => {
    const rank: Record<string, number> = { DOWN: 0, DEGRADED: 1, UNKNOWN: 2, UP: 3 };
    return [...servicesList]
      .sort((a, b) => {
        const diff = (rank[a.status] ?? 4) - (rank[b.status] ?? 4);
        if (diff !== 0) return diff;
        return (b.latencyMs ?? -1) - (a.latencyMs ?? -1);
      })
      .slice(0, 5);
  }, [servicesList]);

  if (loading && !data) {
    return <AdminDataState state="loading" />;
  }

  const allServicesUp =
    typeof data?.servicesTotal === "number" &&
    data.servicesTotal > 0 &&
    data.servicesUp === data.servicesTotal &&
    (data.servicesDown ?? 0) === 0 &&
    (data.servicesDegraded ?? 0) === 0;

  return (
    <div className="space-y-3.5">
      <MonitoringStatusBanner error={error} envelope={overview} onRetry={onRetry} grafanaUrl={grafanaUrl} />

      {/* Bốn thẻ chỉ số tổng quan */}
      <div className="monitoring-metrics grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="app-bg-card border app-border rounded-xl px-4 py-3 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold app-text-muted">
            <span className="flex items-center gap-1.5">
              <FiServer className="w-4 h-4 text-blue-500" aria-hidden="true" />
              {label("Dịch vụ hoạt động", "Active Services")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[1.65rem] font-extrabold tabular-nums ${
                allServicesUp
                  ? "text-emerald-600 dark:text-emerald-400"
                  : (data?.servicesDown ?? 0) > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "app-text-main"
              }`}
            >
              {data?.servicesUp !== null && data?.servicesUp !== undefined && data?.servicesTotal !== null && data?.servicesTotal !== undefined
                ? `${data.servicesUp} / ${data.servicesTotal}`
                : noData}
            </span>
            {allServicesUp && (
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <FiCheckCircle className="size-4" aria-hidden="true" />
              </span>
            )}
          </div>
          <p className="text-[11px] app-text-muted">
            {data?.servicesTotal
              ? allServicesUp
                ? label("Phạm vi giám sát hiện tại", "Current monitored scope")
                : label(
                    `${data.servicesDown ?? 0} ngừng · ${data.servicesDegraded ?? 0} suy giảm · ${unknownServices} chưa rõ`,
                    `${data.servicesDown ?? 0} down · ${data.servicesDegraded ?? 0} degraded · ${unknownServices} unknown`,
                  )
              : label("Chờ dữ liệu từ nguồn giám sát", "Waiting for monitoring source")}
          </p>
        </div>

        <div className="app-bg-card border app-border rounded-xl px-4 py-3 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold app-text-muted">
            <span className="flex items-center gap-1.5">
              <FiZap className="w-4 h-4 text-blue-500" aria-hidden="true" />
              {label("Độ trễ trung bình", "Average Latency")}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-[1.65rem] font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
              {formatMs(data?.avgLatencyMs, noData)}
            </span>
            <MonitoringSparkline values={latencySparkValues} stroke="#2563eb" />
          </div>
          <p className="text-[11px] app-text-muted">
            {label("Độ trễ thăm dò & phản hồi dịch vụ", "Service probe & response latency")}
          </p>
        </div>

        <div className="app-bg-card border app-border rounded-xl px-4 py-3 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold app-text-muted">
            <span className="flex items-center gap-1.5">
              <FiCpu className="w-4 h-4 text-purple-500" aria-hidden="true" />
              {label("CPU trung bình", "Average CPU")}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-[1.65rem] font-extrabold tabular-nums text-purple-600 dark:text-purple-400">
              {formatPercent(data?.avgCpuPct, noData)}
            </span>
            <MonitoringSparkline values={uptimeSeries.slice(-16).map((point) => point.cpuPct)} stroke="#9333ea" />
          </div>
          <p className="text-[11px] app-text-muted">
              {label("Các dịch vụ có chỉ số CPU", "Services reporting CPU metrics")}
          </p>
        </div>

        <div className="app-bg-card border app-border rounded-xl px-4 py-3 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold app-text-muted">
            <span className="flex items-center gap-1.5">
              <FiActivity className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              {label("Uptime SLA 30 ngày", "30-Day Uptime SLA")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`font-extrabold tabular-nums ${data?.uptimePct == null ? "text-xl app-text-muted" : "text-[1.65rem] app-text-main"}`}>
              {formatPercent(data?.uptimePct, noData, 2)}
            </span>
            <FiDatabase className="w-5 h-5 app-text-muted shrink-0" aria-hidden="true" />
          </div>
          <p className="text-[11px] app-text-muted">
            {data?.uptimePct !== null && data?.uptimePct !== undefined
              ? demoData
                ? label("Tính từ lịch sử probe đã seed", "Calculated from seeded probe history")
                : historyCoverage
                ? label(`Độ phủ 30 ngày: ${historyCoverage}`, `30-day coverage: ${historyCoverage}`)
                : label("Tính từ lịch sử probe Prometheus", "Calculated from Prometheus probes")
              : label("Chờ thu thập lịch sử thực tế", "Waiting for real historical data")}
          </p>
        </div>
      </div>

      {/* Biểu đồ thời gian hoạt động, độ trễ và trạng thái hạ tầng PLG */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-3.5">
        <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold app-text-main">
                {label("Biểu đồ Uptime & Độ trễ hệ thống", "System Uptime & Latency Chart")}
              </h2>
            </div>
            <div className="inline-flex rounded-lg p-0.5 app-bg-subnav border app-border text-xs font-semibold">
              {(["24h", "7d", "30d"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={range === item}
                  onClick={() => setRange(item)}
                  className={`border px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    range === item
                      ? "border-blue-500 app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                      : "border-transparent app-text-muted hover:app-text-main"
                  }`}
                >
                  {item === "24h"
                    ? label("24 giờ", "24h")
                    : item === "7d"
                      ? label("7 ngày", "7d")
                      : label("30 ngày", "30d")}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 app-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-blue-600" aria-hidden="true" />
                {label("Độ trễ (ms)", "Latency (ms)")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
                Uptime (%)
              </span>
              {coveragePct && (
                <span className="text-[11px]">
                  {label(`Độ phủ lịch sử: ${coveragePct}`, `Historical coverage: ${coveragePct}`)}
                </span>
              )}
            </div>
          </div>

          {uptimeError && (
            <MonitoringStatusBanner error={uptimeError} onRetry={() => void loadUptime(range)} />
          )}

          {uptimeLoading && !uptimeEnv ? (
            <AdminDataState state="loading" />
          ) : !hasUptimePoints ? (
            <div className="h-60 flex flex-col items-center justify-center rounded-lg border border-dashed app-border app-bg-subnav p-4 text-center">
              <FiDatabase className="w-7 h-7 app-text-muted mb-2 opacity-60" aria-hidden="true" />
              <p className="text-xs font-bold app-text-main">
                {label("Chưa đủ dữ liệu lịch sử cho khoảng thời gian này", "Not enough historical samples for this time range")}
              </p>
              <p className="text-[11px] app-text-muted mt-1 max-w-md">
                {label(
                  "Prometheus vẫn đang thu thập lịch sử cho khoảng này.",
                  "Prometheus is still collecting history for this range.",
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="h-52 w-full min-w-0 sm:h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={uptimeSeries} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="overviewLatencyArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border-color)" vertical={false} />
                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis
                      yAxisId="latency"
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value: number) => `${value}\u00a0ms`}
                      width={56}
                    />
                    <YAxis
                      yAxisId="uptime"
                      orientation="right"
                      domain={[(minimum: number) => Math.min(99, Math.floor(minimum)), 100]}
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      tickLine={false}
                      axisLine={false}
                      unit="%"
                      width={46}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-card, #ffffff)",
                        borderColor: "var(--border-color, #e2e8f0)",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "var(--text-main, #0f172a)",
                      }}
                      formatter={(val: unknown, name: unknown) => {
                        const key = String(name ?? "");
                        if (typeof val !== "number" || !Number.isFinite(val)) {
                          return [label("Thiếu dữ liệu", "Missing"), key];
                        }
                        if (key.includes("%") || key.toLowerCase().includes("uptime")) {
                          return [`${val.toFixed(2)}%`, key];
                        }
                        return [`${Math.round(val)} ms`, key];
                      }}
                    />
                    <Area
                      yAxisId="latency"
                      type="monotone"
                      dataKey="latencyMs"
                      name={label("Độ trễ (ms)", "Latency (ms)")}
                      stroke="#2563eb"
                      strokeWidth={2}
                      fill="url(#overviewLatencyArea)"
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="uptime"
                      type="monotone"
                      dataKey="uptimePct"
                      name="Uptime (%)"
                      stroke="#00a85a"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </section>

        <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {label("Hạ tầng giám sát (PLG)", "Monitoring Infrastructure (PLG)")}
            </h2>
            <span className="text-[11px] font-semibold app-text-muted">
              {obsList.length > 0 ? `${connectedObsCount}/${obsList.length}` : noData}
            </span>
          </div>

          {obsList.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa nhận được trạng thái thành phần PLG.", "No PLG component status received.")} />
          ) : (
            <div className="grid gap-1.5">
              {obsList.map((comp) => {
                const badge = sourceStatusBadge(comp.status, label);
                const id = comp.id.toLowerCase();
                const appearance = Object.hasOwn(observabilityAppearance, id)
                  ? observabilityAppearance[id as keyof typeof observabilityAppearance]
                  : undefined;
                return (
                  <div
                    key={comp.id}
                    className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_1.5rem] items-center gap-2 rounded-lg border app-border bg-slate-500/3 px-2 py-1.5 dark:bg-slate-500/10"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${appearance?.tone ?? "bg-blue-500/10 text-blue-600"}`} aria-hidden="true">
                        {appearance?.icon ?? <FiServer className="size-5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold app-text-main" title={comp.name}>{comp.name}</p>
                        {appearance && <p className="truncate text-[11px] app-text-muted">{label(appearance.vi, appearance.en)}</p>}
                      </div>
                    </div>
                      <span
                        title={comp.checkedAt ? formatTimestamp(comp.checkedAt, locale, "datetime") : undefined}
                        className={`justify-self-end whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}
                      >
                        {badge.text}
                      </span>
                      {id === "grafana" && grafanaUrl && (
                        <a
                          href={grafanaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={label("Mở Grafana", "Open Grafana")}
                          title={label("Mở Grafana", "Open Grafana")}
                          className="grid size-6 place-items-center rounded border app-border app-bg-card hover:bg-slate-100 dark:hover:bg-slate-800 app-text-brand"
                        >
                          <FiExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Tình trạng hệ thống, dịch vụ nổi bật và cảnh báo gần đây */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)_minmax(0,1.04fr)] gap-3.5">
        <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-2">
          <h2 className="text-sm font-bold app-text-main">
            {label("Tình trạng hệ thống", "System Condition")}
          </h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiServer className="w-3.5 h-3.5" aria-hidden="true" />
                {label("Dịch vụ ngừng hoạt động", "Services Down")}
              </dt>
              <dd className={`font-bold tabular-nums ${(data?.servicesDown ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "app-text-main"}`}>
                {data?.servicesDown ?? noData}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiAlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {label("Dịch vụ suy giảm / cần kiểm tra", "Degraded Services")}
              </dt>
                  <dd className={`font-bold tabular-nums ${(data?.servicesDegraded ?? 0) + unknownServices > 0 ? "text-amber-600 dark:text-amber-400" : "app-text-main"}`}>
                {data?.servicesDegraded == null ? noData : data.servicesDegraded + unknownServices}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiFileText className="w-3.5 h-3.5" aria-hidden="true" />
                {label("Log ERROR gần đây", "Recent ERROR Logs")}
              </dt>
              <dd className="font-bold tabular-nums app-text-main">{data?.errorCount ?? noData}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiAlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {label("Cảnh báo đang mở", "Open Alerts")}
              </dt>
              <dd className={`font-bold tabular-nums ${(data?.alertsOpen ?? 0) > 0 ? "text-amber-600 dark:text-amber-400" : "app-text-main"}`}>
                {data?.alertsOpen ?? noData}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiShield className="w-3.5 h-3.5" aria-hidden="true" />
                {label("Chứng chỉ SSL/TLS hợp lệ", "Valid SSL Certificates")}
              </dt>
              <dd className="font-bold tabular-nums app-text-main">{data?.sslValid ?? noData}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 app-text-muted">
                <FiDatabase className="w-3.5 h-3.5" aria-hidden="true" />
                Eureka Registry
              </dt>
              <dd className="font-bold app-text-main">{eurekaRow ? eurekaRow.status : noData}</dd>
            </div>
          </dl>
        </section>

        <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {label("Dịch vụ nổi bật", "Highlighted Services")}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("services")}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>{label("Xem tất cả", "View all")}</span>
              <FiArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          {highlightedServices.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa có dữ liệu dịch vụ.", "No service data available.")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b app-border app-text-muted text-[11px]">
                    <th className="py-2 pr-2 font-semibold">{label("Dịch vụ", "Service")}</th>
                    <th className="py-2 px-2 font-semibold">{label("Trạng thái", "Status")}</th>
                    <th className="py-2 px-2 font-semibold text-right">{label("Độ trễ", "Latency")}</th>
                    <th className="py-2 pl-2 font-semibold text-right">CPU</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {highlightedServices.map((svc) => (
                    <tr
                      key={svc.id}
                      onClick={() => onNavigateTab("services", { serviceId: svc.id })}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-2 pr-2 font-semibold app-text-main">
                        <button type="button" className="flex max-w-[150px] items-center gap-1.5 cursor-pointer text-left">
                          <span
                            className={`size-2 shrink-0 rounded-full ${svc.status === "UP" ? "bg-emerald-500" : svc.status === "DOWN" ? "bg-rose-500" : "bg-amber-500"}`}
                            aria-hidden="true"
                          />
                          <span className="truncate" title={svc.name}>{svc.name}</span>
                        </button>
                      </td>
                      <td className="py-2 px-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            svc.status === "UP"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : svc.status === "DOWN"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : svc.status === "DEGRADED"
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  : "bg-slate-500/10 app-text-muted"
                          }`}
                        >
                          {svc.status}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums app-text-main">
                        {formatMs(svc.latencyMs, "—")}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums app-text-muted">
                        <span title={`RAM: ${formatBytes(svc.memoryBytes, "—")}`}>{formatPercent(svc.cpuPct, "—")}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {label("Cảnh báo gần đây", "Recent Alerts")}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("alerts")}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>{label("Xem tất cả", "View all")}</span>
              <FiArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          {recentAlerts.length === 0 ? (
            <AdminDataState state="empty" message={label("Hiện không có cảnh báo nào.", "No recent alerts.")} />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {recentAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start gap-2 py-2.5 text-xs"
                >
                  <FiAlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="min-w-0 flex-1 font-semibold app-text-main" title={alert.name}>{alert.name}</span>
                  <span className="font-mono shrink-0 app-text-muted">
                    {formatTimestamp(alert.updatedAt ?? alert.startedAt, locale, "time")}
                  </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        alert.severity.toLowerCase() === "critical" || alert.severity.toLowerCase() === "high"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {alert.status}
                    </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
