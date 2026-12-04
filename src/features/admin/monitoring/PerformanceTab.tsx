import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FiActivity, FiAlertTriangle, FiClock, FiCpu, FiDatabase, FiLayers } from "react-icons/fi";
import { SiPrometheus } from "react-icons/si";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { CustomSelect } from "@/components/common/CustomSelect";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type {
  MonitoredServiceRow,
  MonitoringEnvelope,
  PerformanceData,
  PerformanceRange,
} from "@/types/monitoring";
import { MonitoringSparkline, MonitoringStatusBanner } from "./MonitoringStatusBanner";
import { MonitoringTable, type MonitoringColumn } from "./MonitoringTable";
import {
  formatBytes,
  formatMs,
  formatPercent,
  formatTimestamp,
  isJvmService,
  useMonitoringLabel,
} from "./monitoringUtils";

interface PerformanceTabProps {
  refreshKey: number;
  initialServiceId?: string;
  servicesCatalog: MonitoredServiceRow[];
}

const MIN_CUSTOM_MS = 60_000;
const MAX_CUSTOM_MS = 30 * 86_400_000;

const LATENCY_LINES = [
  { dataKey: "avgLatencyMs", name: "Avg", stroke: "#2563eb" },
  { dataKey: "p50LatencyMs", name: "P50", stroke: "#0891b2" },
  { dataKey: "p95LatencyMs", name: "P95", stroke: "#9333ea" },
  { dataKey: "p99LatencyMs", name: "P99", stroke: "#db2777" },
] as const;

const TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-card, #ffffff)",
  borderColor: "var(--border-color, #e2e8f0)",
  borderRadius: "8px",
  fontSize: "12px",
  color: "var(--text-main, #0f172a)",
};

const CARD = "min-w-0 space-y-2 rounded-xl border app-border app-bg-card p-3 shadow-xs";

function ResourceMeter({ value, text, color, title }: { value: number | null; text: string; color: string; title?: string }) {
  return (
    <div title={title} className="grid min-w-0 grid-cols-[minmax(0,1fr)_max-content] items-center gap-2 font-mono text-[11px] tabular-nums app-text-main">
      <span className="h-1.5 overflow-hidden rounded-full app-bg-subnav" aria-hidden="true">
        {value != null && (
          <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
        )}
      </span>
      <span>{text}</span>
    </div>
  );
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function PerformanceTab({
  refreshKey,
  initialServiceId,
  servicesCatalog,
}: PerformanceTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [selectedService, setSelectedService] = useState<string>(initialServiceId || "ALL");
  const [range, setRange] = useState<PerformanceRange>("24h");
  const [customMode, setCustomMode] = useState(false);
  const [customStartInput, setCustomStartInput] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() - 3_600_000)),
  );
  const [customEndInput, setCustomEndInput] = useState(() => toDatetimeLocalValue(new Date()));
  const [customWindow, setCustomWindow] = useState<{ start: string; end: string } | null>(null);
  const [customValidationError, setCustomValidationError] = useState<string | null>(null);
  const [perfEnv, setPerfEnv] = useState<MonitoringEnvelope<PerformanceData> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllEndpoints, setShowAllEndpoints] = useState(false);
  const [error, setError] = useState<MonitoringErrorInfo | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (initialServiceId) {
      queueMicrotask(() => setSelectedService(initialServiceId));
    }
  }, [initialServiceId]);

  const loadPerformance = useCallback(
    async (
      svc: string,
      targetRange: PerformanceRange,
      bounds: { start: string; end: string } | null,
      signal?: AbortSignal,
    ) => {
      if (signal?.aborted) return;
      setLoading(true);
      try {
        const res = await monitoringApi.getPerformance(
          {
            serviceId: svc === "ALL" ? undefined : svc,
            range: targetRange,
            ...(bounds ? { start: bounds.start, end: bounds.end } : {}),
          },
          signal,
        );
        if (signal?.aborted) return;
        setPerfEnv(res);
        setError(null);
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) return;
        setPerfEnv(null);
        setError(resolveMonitoringError(err));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [monitoringApi],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() =>
      loadPerformance(selectedService, range, customWindow, controller.signal),
    );
    return () => controller.abort();
  }, [selectedService, range, customWindow, refreshKey, retryKey, loadPerformance]);

  const handleSelectPresetRange = (nextRange: PerformanceRange) => {
    setCustomMode(false);
    setCustomValidationError(null);
    setCustomWindow(null);
    setRange(nextRange);
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    const startDate = new Date(customStartInput);
    const endDate = new Date(customEndInput);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setCustomValidationError(
        label("Vui lòng nhập đầy đủ thời gian bắt đầu và kết thúc.", "Please enter valid start and end timestamps."),
      );
      return;
    }
    const diffMs = endDate.getTime() - startDate.getTime();
    if (diffMs < MIN_CUSTOM_MS || diffMs > MAX_CUSTOM_MS) {
      setCustomValidationError(
        label(
          "Khoảng thời gian tùy chỉnh phải từ 1 phút đến tối đa 30 ngày.",
          "Custom range must be between 1 minute and 30 days.",
        ),
      );
      return;
    }
    setCustomValidationError(null);
    setCustomWindow({ start: startDate.toISOString(), end: endDate.toISOString() });
  };

  const noData = label("Chưa có dữ liệu", "No data");
  const notCollected = label("Chưa thu thập", "Not collected");
  const data = perfEnv?.data ?? null;

  const serviceOptions = useMemo(() => {
    const pool = servicesCatalog.length > 0 ? servicesCatalog : data?.resources ?? [];
    const seen = new Set<string>();
    const opts = [{ value: "ALL", label: label("Tất cả dịch vụ", "All services") }];
    for (const row of pool) {
      if (!seen.has(row.id)) {
        seen.add(row.id);
        opts.push({ value: row.id, label: row.name });
      }
    }
    if (selectedService !== "ALL" && !seen.has(selectedService)) {
      opts.push({ value: selectedService, label: selectedService });
    }
    return opts;
  }, [servicesCatalog, data?.resources, selectedService, label]);

  const selectedServiceRow = useMemo(() => {
    const pool = servicesCatalog.length > 0 ? servicesCatalog : data?.resources ?? [];
    return pool.find((s) => s.id === selectedService) ?? null;
  }, [servicesCatalog, data?.resources, selectedService]);

  const jvmApplicable =
    selectedService === "ALL" || isJvmService(selectedService, selectedServiceRow?.kind);

  const useDateTicks = customWindow
    ? Date.parse(customWindow.end) - Date.parse(customWindow.start) > 86_400_000
    : range === "7d" || range === "30d";
  const timeFormat = new Intl.DateTimeFormat(locale, useDateTicks
    ? { month: "2-digit", day: "2-digit" }
    : { hour: "2-digit", minute: "2-digit", hour12: false });
  const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const formatTimeTick = (timestamp: string) => {
    const time = Date.parse(timestamp);
    return Number.isFinite(time) ? timeFormat.format(time) : "";
  };
  const chartSeries = data?.series ?? [];
  const latencyLines = LATENCY_LINES.filter(({ dataKey }) => chartSeries.some((p) => p[dataKey] != null));
  const hasTrafficSeries = chartSeries.some(
    (p) => p.requestRatePerMinute != null || p.errorRatePct != null,
  );

  const reqSpark = chartSeries.slice(-16).map((p) => p.requestRatePerMinute);
  const errSpark = chartSeries.slice(-16).map((p) => p.errorRatePct);
  const p95Spark = chartSeries.slice(-16).map((p) => p.p95LatencyMs);
  const jvmSpark = jvmApplicable ? chartSeries.slice(-16).map((p) => p.jvmHeapPct) : [];

  const jvmInfo = data?.jvm ?? null;
  const jvmHeapPctComputed =
    jvmInfo?.heapUsedBytes != null && jvmInfo?.heapMaxBytes && jvmInfo.heapMaxBytes > 0
      ? (jvmInfo.heapUsedBytes / jvmInfo.heapMaxBytes) * 100
      : data?.jvmHeapPct ?? null;

  const resourcesList = (data?.resources ?? []).filter((row) => row.cpuPct != null || row.memoryBytes != null).slice(0, 5);
  const peakMemoryBytes = Math.max(0, ...resourcesList.map((row) => row.memoryBytes ?? 0));
  const hasRelativeMemory = resourcesList.some((row) => row.memoryBytes != null && !(row.memoryMaxBytes && row.memoryMaxBytes > 0));
  const endpointsList = data?.endpoints ?? [];
  const endpointHeading = label("Endpoint chậm nhất", "Slowest Endpoints");
  const endpointColumns: MonitoringColumn[] = [
    { label: "Endpoint", minWidth: 116 },
    ...(showAllEndpoints ? [{ label: label("Phương thức", "Method"), minWidth: 90 }] : []),
    { label: label("Dịch vụ", "Service"), minWidth: 105 },
    ...(showAllEndpoints ? [{ label: label("Lượt yêu cầu", "Requests"), minWidth: 90, className: "text-right" }] : []),
    { label: "P95", minWidth: 57, className: "text-right" },
    { label: label("Tỷ lệ lỗi", "Error rate"), minWidth: 72, className: "text-right" },
  ];
  const infra = data?.infrastructure ?? null;
  const hasDbCacheMetrics = Boolean(
    infra &&
      (infra.postgresConnections != null ||
        infra.dbPoolActive != null ||
        infra.dbPoolPending != null ||
        infra.redisMemoryBytes != null ||
        infra.redisHitRatePct != null ||
        infra.mongoOperationsPerSecond != null),
  );
  const kafkaBrokerRow = useMemo(
    () => (data?.resources ?? []).find((r) => r.id === "kafka" || r.kind.toLowerCase() === "broker") ?? null,
    [data?.resources],
  );

  if (loading && !data) {
    return <AdminDataState state="loading" />;
  }

  return (
    <div className="space-y-3">
      <MonitoringStatusBanner
        error={error}
        envelope={perfEnv}
        onRetry={() => setRetryKey((key) => key + 1)}
      />

      {/* Thanh lọc dữ liệu hiệu năng */}
      <div className={CARD}>
        <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold app-text-muted">{label("Dịch vụ", "Service")}</span>
              <div className="w-44">
                <CustomSelect
                  value={selectedService}
                  onChange={setSelectedService}
                  options={serviceOptions}
                />
              </div>
            </div>
          <div className="inline-flex flex-wrap rounded-md p-0.5 app-bg-subnav border app-border text-xs font-semibold">
            {(["1h", "6h", "24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleSelectPresetRange(r)}
                aria-pressed={!customMode && range === r}
                className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                  !customMode && range === r
                    ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                    : "app-text-muted hover:app-text-main"
                }`}
              >
                {r}
              </button>
            ))}
            <button
              type="button"
              aria-expanded={customMode}
              aria-controls="perf-custom-range"
              onClick={() => {
                setCustomMode(true);
                setCustomValidationError(null);
              }}
              className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                customMode
                  ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              {label("Tùy chỉnh", "Custom")}
            </button>
          </div>
          {perfEnv?.source && (
            <div className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap text-xs app-text-muted">
              {perfEnv.source === "demo-db"
                ? <FiDatabase className="size-3.5 text-blue-500" aria-hidden="true" />
                : <SiPrometheus className="size-3.5 text-orange-600" aria-hidden="true" />}
              <span>{perfEnv.source === "demo-db" ? "SQLite Demo" : "Prometheus"}</span>
            </div>
          )}
        </div>

        {customMode && (
          <form
            id="perf-custom-range"
            onSubmit={handleApplyCustomRange}
            className="flex flex-wrap items-end gap-3 pt-2 border-t app-border text-xs"
          >
            <div className="space-y-1">
              <label htmlFor="perf-custom-start" className="block text-[11px] font-semibold app-text-muted">
                {label("Từ", "From")}
              </label>
              <input
                id="perf-custom-start"
                type="datetime-local"
                value={customStartInput}
                onChange={(e) => setCustomStartInput(e.target.value)}
                className="px-2.5 min-h-8.5 rounded-md border app-border app-bg-subnav app-text-main font-mono text-xs outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="perf-custom-end" className="block text-[11px] font-semibold app-text-muted">
                {label("Đến", "To")}
              </label>
              <input
                id="perf-custom-end"
                type="datetime-local"
                value={customEndInput}
                onChange={(e) => setCustomEndInput(e.target.value)}
                className="px-2.5 min-h-8.5 rounded-md border app-border app-bg-subnav app-text-main font-mono text-xs outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 min-h-8.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              {label("Áp dụng", "Apply")}
            </button>
            {customValidationError && (
              <p role="alert" className="text-rose-600 dark:text-rose-400 font-semibold">
                {customValidationError}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Bốn thẻ chỉ số hiệu năng */}
      <div className="monitoring-metrics grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiActivity className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            Request rate
          </span>
          <div className="flex items-center justify-between gap-1">
            <span className="whitespace-nowrap text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {data?.requestRatePerMinute == null ? noData : (
                <>{numberFormat.format(data.requestRatePerMinute)} <span className="text-xs font-semibold">req/{label("phút", "min")}</span></>
              )}
            </span>
            <div className="hidden min-w-0 shrink sm:block lg:hidden xl:block"><MonitoringSparkline values={reqSpark} stroke="#10b981" /></div>
          </div>
          <p className="text-[11px] app-text-muted">{label("Lưu lượng HTTP thực tế", "Measured HTTP throughput")}</p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiAlertTriangle className="w-4 h-4 text-purple-500" aria-hidden="true" />
            Error rate
          </span>
          <div className="flex items-center justify-between gap-1">
            <span className="text-lg font-extrabold tabular-nums text-purple-600 dark:text-purple-400">
              {formatPercent(data?.errorRatePct, noData, 2)}
            </span>
            <div className="hidden min-w-0 shrink sm:block lg:hidden xl:block"><MonitoringSparkline values={errSpark} stroke="#9333ea" /></div>
          </div>
          <p className="text-[11px] app-text-muted">{label("Tỷ lệ phản hồi HTTP 5xx", "HTTP 5xx error ratio")}</p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiClock className="w-4 h-4 text-blue-500" aria-hidden="true" />
            P95 latency
          </span>
          <div className="flex items-center justify-between gap-1">
            <span className="text-lg font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
              {formatMs(data?.p95LatencyMs, noData)}
            </span>
            <div className="hidden min-w-0 shrink sm:block lg:hidden xl:block"><MonitoringSparkline values={p95Spark} stroke="#2563eb" /></div>
          </div>
          <p className="text-[11px] app-text-muted">{label("Độ trễ yêu cầu HTTP", "HTTP request latency")}</p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiCpu className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            JVM heap
          </span>
          <div className="flex items-center justify-between gap-1">
            <span className="text-lg font-extrabold tabular-nums app-text-main">
              {!jvmApplicable
                ? label("Không áp dụng", "N/A")
                : formatPercent(jvmHeapPctComputed, noData)}
            </span>
            {jvmApplicable && <div className="hidden min-w-0 shrink sm:block lg:hidden xl:block"><MonitoringSparkline values={jvmSpark} stroke="#10b981" /></div>}
          </div>
          <p className="text-[11px] app-text-muted">
            {!jvmApplicable
              ? label("Dịch vụ phi-JVM (FastAPI / hạ tầng)", "Non-JVM service (FastAPI / infra)")
              : label("Tỷ lệ sử dụng JVM Heap", "JVM Heap utilization")}
          </p>
        </div>
      </div>

      {/* Biểu đồ độ trễ và mức sử dụng CPU, RAM theo dịch vụ */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {label("Độ trễ theo thời gian", "Latency Over Time")}
            </h2>
            {latencyLines.length > 0 && (
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] app-text-muted" aria-label={label("Chú giải độ trễ", "Latency legend")}>
                {latencyLines.map(({ name, stroke }) => (
                  <li key={name} className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 rounded" style={{ backgroundColor: stroke }} aria-hidden="true" />
                    {name}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {latencyLines.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa có dữ liệu chuỗi độ trễ HTTP.", "No HTTP latency series collected yet.")} />
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                  <XAxis dataKey="timestamp" tickFormatter={formatTimeTick} minTickGap={22} tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} />
                  <YAxis width={62} tickFormatter={(v: number) => `${numberFormat.format(v)}\u00a0ms`} tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(timestamp) => formatTimestamp(String(timestamp), locale, "datetime")}
                    formatter={(val: unknown, name: unknown) => [
                      typeof val === "number" && Number.isFinite(val) ? `${numberFormat.format(val)} ms` : noData,
                      String(name ?? ""),
                    ]}
                  />
                  {latencyLines.map((line) => (
                    <Line key={line.dataKey} {...line} type="monotone" strokeWidth={1.75} dot={false} connectNulls={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-sm font-bold app-text-main">
            {label("CPU & RAM theo dịch vụ", "CPU & RAM by Service")}
          </h2>

          {resourcesList.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa có số liệu tài nguyên dịch vụ.", "No service resource metrics yet.")} />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 text-xs">
              <span className="font-semibold app-text-muted">{label("Dịch vụ", "Service")}</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400">CPU</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">RAM{hasRelativeMemory ? "*" : ""}</span>
              {resourcesList.map((res) => {
                const memoryLimit = res.memoryMaxBytes;
                const ramPct = res.memoryBytes != null && memoryLimit && memoryLimit > 0
                  ? (res.memoryBytes / memoryLimit) * 100
                  : null;
                const relativeRam = res.memoryBytes == null ? null : peakMemoryBytes === 0 ? 0 : (res.memoryBytes / peakMemoryBytes) * 100;
                const ramText = ramPct == null ? formatBytes(res.memoryBytes, "—") : formatPercent(ramPct, "—", 0);
                return (
                  <div key={res.id} className="contents">
                    <span className="font-semibold app-text-main truncate" title={res.name}>{res.name}</span>
                    <ResourceMeter value={res.cpuPct} text={formatPercent(res.cpuPct, "—")} color="bg-blue-500" />
                    <ResourceMeter value={ramPct ?? relativeRam} text={ramText} color="bg-emerald-500"
                      title={ramPct == null ? undefined : `${formatBytes(res.memoryBytes, "—")} / ${formatBytes(memoryLimit, "—")}`} />
                  </div>
                );
              })}
            </div>
          )}
          {hasRelativeMemory && (
            <p className="text-[10px] leading-snug app-text-muted">
              {label("* Thanh hiện dung lượng dùng mức RAM cao nhất trong danh sách làm mốc.", "* Bars labeled with an amount use the largest RAM reading in this list as their scale.")}
            </p>
          )}
        </section>
      </div>

      <div className={`grid grid-cols-1 gap-3 ${showAllEndpoints ? "xl:grid-cols-2" : "xl:grid-cols-3"}`}>
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h2 className="text-sm font-bold app-text-main">{label("Lưu lượng HTTP", "HTTP Traffic")}</h2>
            {hasTrafficSeries && (
              <div className="flex gap-2 text-[11px]">
                <span className="text-blue-600 dark:text-blue-400">req/{label("phút", "min")}</span>
                <span className="text-purple-600 dark:text-purple-400">5xx (%)</span>
              </div>
            )}
          </div>
          {!hasTrafficSeries ? (
            <p className="rounded-md app-bg-subnav p-2 text-xs app-text-muted">{label("Chưa có dữ liệu lưu lượng HTTP.", "No HTTP traffic data yet.")}</p>
          ) : (
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartSeries} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                  <XAxis dataKey="timestamp" tickFormatter={formatTimeTick} minTickGap={20} tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="req" width={35} tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="err" width={42} orientation="right" tick={{ fontSize: 10, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} unit="%" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(timestamp) => formatTimestamp(String(timestamp), locale, "datetime")} />
                  <Area yAxisId="req" type="monotone" dataKey="requestRatePerMinute" name="Requests/min" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.15} connectNulls={false} />
                  <Line yAxisId="err" type="monotone" dataKey="errorRatePct" name="5xx Error (%)" stroke="#9333ea" strokeWidth={2} dot={false} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-sm font-bold app-text-main flex items-center gap-1.5">
            <FiLayers className="w-4 h-4 text-blue-500" aria-hidden="true" />
            {label("JVM & Bộ nhớ", "JVM & Memory")}
          </h2>

          {!jvmApplicable ? (
            <div className="rounded-lg border border-dashed app-border app-bg-subnav p-2 text-xs space-y-1">
              <p className="font-bold app-text-main">
                {label("Không áp dụng JVM metrics", "JVM metrics not applicable")}
              </p>
              <p className="app-text-muted">
                {label(
                  "Dịch vụ đang chọn (FastAPI / hạ tầng ngoài JVM) không sử dụng JVM Heap hoặc GC.",
                  "The selected service (FastAPI / non-JVM infrastructure) does not run on a JVM.",
                )}
              </p>
            </div>
          ) : !jvmInfo ? (
            <p className="rounded-md app-bg-subnav p-2 text-xs app-text-muted">{label("Chưa thu thập được thông số JVM.", "JVM metrics not collected yet.")}</p>
          ) : (
            <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              <div className="py-1.5 flex items-center justify-between gap-2">
                <dt className="app-text-muted">Heap</dt>
                <dd className="font-mono font-bold app-text-main text-right">
                  {formatPercent(jvmHeapPctComputed, notCollected)}{" "}
                  <span className="font-normal app-text-muted">
                    ({formatBytes(jvmInfo.heapUsedBytes, "—")} / {formatBytes(jvmInfo.heapMaxBytes, "—")})
                  </span>
                </dd>
              </div>
              <div className="py-1.5 flex items-center justify-between gap-2">
                <dt className="app-text-muted">Non-heap</dt>
                <dd className="font-mono font-bold app-text-main">
                  {formatBytes(jvmInfo.nonHeapUsedBytes, notCollected)}
                </dd>
              </div>
              <div className="py-1.5 flex items-center justify-between gap-2">
                <dt className="app-text-muted">GC count</dt>
                <dd className="font-mono font-bold app-text-main">
                  {jvmInfo.gcCount != null ? Math.round(jvmInfo.gcCount) : notCollected}
                </dd>
              </div>
              <div className="py-1.5 flex items-center justify-between gap-2">
                <dt className="app-text-muted">Thread count</dt>
                <dd className="font-mono font-bold app-text-main">
                  {jvmInfo.threadCount != null ? Math.round(jvmInfo.threadCount) : notCollected}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section className={`${CARD} ${showAllEndpoints ? "xl:col-span-2" : ""}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">{endpointHeading}</h2>
            {endpointsList.length > 0 && (
              <button type="button" aria-expanded={showAllEndpoints} onClick={() => setShowAllEndpoints(!showAllEndpoints)}
                className="shrink-0 cursor-pointer text-xs font-bold text-blue-600 dark:text-blue-400">
                {showAllEndpoints ? label("Thu gọn", "Show less") : label("Xem tất cả", "View all")}
              </button>
            )}
          </div>
          {endpointsList.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa có endpoint đủ ngưỡng mẫu trong khoảng thời gian này.", "No endpoints met sample threshold in this period.")} />
          ) : (
            <MonitoringTable key={String(showAllEndpoints)} columns={endpointColumns} label={endpointHeading} loading={loading}>
              <tbody>
                {(showAllEndpoints ? endpointsList : endpointsList.slice(0, 5)).map((ep) => (
                  <tr key={JSON.stringify([ep.serviceId, ep.method, ep.endpoint])} data-blog-data-row>
                    <td className="truncate font-mono text-[11px] app-text-main" title={`${ep.method} ${ep.endpoint}`}>
                      {showAllEndpoints ? ep.endpoint : `${ep.method} ${ep.endpoint}`}
                    </td>
                    {showAllEndpoints && <td className="font-mono text-xs font-semibold app-text-main">{ep.method}</td>}
                    <td className="truncate text-xs app-text-muted" title={ep.serviceId}>{ep.serviceId}</td>
                    {showAllEndpoints && <td className="text-right font-mono text-xs app-text-main">{ep.requestCount == null ? "—" : numberFormat.format(ep.requestCount)}</td>}
                    <td className="whitespace-nowrap text-right font-mono text-xs font-semibold app-text-main">{formatMs(ep.p95LatencyMs, "—")}</td>
                    <td className="whitespace-nowrap text-right font-mono text-xs app-text-main">{formatPercent(ep.errorRatePct, "—")}</td>
                  </tr>
                ))}
              </tbody>
            </MonitoringTable>
          )}
        </section>
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section className={CARD}>
          <h2 className="text-sm font-bold app-text-main flex items-center gap-1.5">
            <FiDatabase className="w-4 h-4 text-blue-500" aria-hidden="true" />
            {label("Database & Cache", "Database & Cache")}
          </h2>
          {!hasDbCacheMetrics ? (
            <p className="rounded-md app-bg-subnav p-2 text-xs app-text-muted">
              {label(
                "Exporter Database/Cache chưa có dữ liệu hoặc chưa được triển khai.",
                "No Database/Cache exporter data available yet.",
              )}
            </p>
          ) : (
            <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("Kết nối PostgreSQL", "PostgreSQL connections")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {infra?.postgresConnections != null ? Math.round(infra.postgresConnections) : notCollected}
                </dd>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("HikariCP đang hoạt động", "HikariCP active connections")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {infra?.dbPoolActive != null ? Math.round(infra.dbPoolActive) : notCollected}
                </dd>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("HikariCP đang chờ", "HikariCP pending connections")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {infra?.dbPoolPending != null ? Math.round(infra.dbPoolPending) : notCollected}
                </dd>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("Bộ nhớ Redis", "Redis memory")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {formatBytes(infra?.redisMemoryBytes, notCollected)}
                </dd>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("Tỷ lệ Redis cache hit", "Redis hit rate")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {formatPercent(infra?.redisHitRatePct, notCollected, 1)}
                </dd>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <dt className="app-text-muted">{label("Thao tác MongoDB / giây", "MongoDB ops/s")}</dt>
                <dd className="font-mono font-bold app-text-main">
                  {infra?.mongoOperationsPerSecond != null
                    ? `${infra.mongoOperationsPerSecond.toFixed(1)} ops/s`
                    : notCollected}
                </dd>
              </div>
            </dl>
          )}
        </section>
        <section className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">Kafka</h2>
            {kafkaBrokerRow && <span className="text-[11px] app-text-muted">Broker: {kafkaBrokerRow.status}</span>}
          </div>
          {infra?.kafkaMaxConsumerLag == null ? (
            <p className="text-[11px] app-text-muted">
              {label("Kafka exporter chưa có dữ liệu hoặc chưa được triển khai.", "No Kafka exporter data available yet.")}
            </p>
          ) : (
            <dl className="flex items-center justify-between gap-2 text-xs">
              <dt className="app-text-muted">{label("Kafka consumer lag tối đa", "Kafka max consumer lag")}</dt>
              <dd className="font-mono font-bold app-text-main">{Math.round(infra.kafkaMaxConsumerLag)}</dd>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
