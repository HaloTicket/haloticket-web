import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiChevronLeft,
  FiChevronRight,
  FiCopy,
  FiDownload,
  FiExternalLink,
  FiFileText,
  FiInfo,
  FiLink,
  FiPause,
  FiPlay,
  FiRefreshCw,
  FiSearch,
  FiShield,
  FiSliders,
} from "react-icons/fi";
import { toast } from "sonner";
import { CustomSelect } from "@/components/common/CustomSelect";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type {
  LogStatisticsData,
  MonitoredServiceRow,
  MonitoringEnvelope,
  MonitoringLogEntry,
  LogsPageData,
  LogsQueryParams,
} from "@/types/monitoring";
import { AdminAuditLogs } from "./AdminAuditLogs";
import { MonitoringStatusBanner } from "./MonitoringStatusBanner";
import { MonitoringTable, type MonitoringColumn } from "./MonitoringTable";
import {
  buildGrafanaExploreUrl,
  formatTimestamp,
  maskSensitiveLogText,
  useMonitoringLabel,
} from "./monitoringUtils";
import "./monitoringLogs.css";

const POLL_MS = 5000;
const MAX_BACKOFF_MS = 60000;

interface LogPage {
  filters: LogsQueryParams;
  index: number;
  cursors: (string | undefined)[];
  logs: MonitoringEnvelope<LogsPageData>;
  stats: MonitoringEnvelope<LogStatisticsData> | null;
}

interface LogsTabProps {
  demoMode?: boolean;
  monitoringPaused?: boolean;
  refreshKey: number;
  initialServiceId?: string;
  initialSource?: string;
  initialCorrelationId?: string;
  servicesCatalog: MonitoredServiceRow[];
  grafanaUrl: string | null;
}

export function LogsTab({
  demoMode = false,
  monitoringPaused = false,
  refreshKey,
  initialServiceId,
  initialSource,
  initialCorrelationId,
  servicesCatalog,
  grafanaUrl,
}: LogsTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [logMode, setLogMode] = useState<"loki" | "audit">(initialSource === "audit" ? "audit" : "loki");
  const liveAudit = logMode === "audit" && !demoMode;

  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("ALL");
  const [serviceId, setServiceId] = useState(initialServiceId || "ALL");
  const [range, setRange] = useState("1h");
  const [source, setSource] = useState(initialSource && initialSource !== "audit" ? initialSource : "ALL");
  const [correlationId, setCorrelationId] = useState(initialCorrelationId || "");
  const [requestId, setRequestId] = useState("");
  const [httpStatusInput, setHttpStatusInput] = useState("");
  const [limit, setLimit] = useState(50);
  const [showMoreFilters, setShowMoreFilters] = useState(Boolean(initialCorrelationId || initialSource && initialSource !== "audit"));

  const [isRealtime, setIsRealtime] = useState(false);
  const realtimeAvailable = !demoMode && !monitoringPaused;
  const realtimeActive = realtimeAvailable && isRealtime;
  const [pageResult, setPageResult] = useState<LogPage | null>(null);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [fetchError, setFetchError] = useState<{ filters: LogsQueryParams; info: MonitoringErrorInfo } | null>(null);

  const [related, setRelated] = useState<{ id: string; entries: MonitoringLogEntry[] | null } | null>(null);
  const activeCorrelationRef = useRef<object | null>(null);

  const failuresRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeFetchRef = useRef<AbortController | null>(null);

  const parsedHttpStatus = useMemo(() => {
    const status = httpStatusInput.trim();
    return /^[1-5]\d{2}$/.test(status) ? Number(status) : undefined;
  }, [httpStatusInput]);

  const currentParams = useMemo<LogsQueryParams>(
    () => ({
      serviceId: serviceId === "ALL" ? undefined : serviceId,
      level: level === "ALL" ? undefined : level,
      query: query.trim() || undefined,
      correlationId: correlationId.trim() || undefined,
      requestId: requestId.trim() || undefined,
      httpStatus: parsedHttpStatus,
      source: logMode === "audit" ? "audit" : source === "ALL" ? undefined : source,
      range,
      limit,
    }),
    [serviceId, level, query, correlationId, requestId, parsedHttpStatus, source, range, limit, logMode],
  );

  const page = pageResult?.filters === currentParams ? pageResult : null;
  const pageIndex = page?.index ?? 0;
  const logsEnv = page?.logs ?? null;
  const stats = page?.stats?.data ?? null;
  const entries = logsEnv?.data?.entries;
  const nextCursor = logsEnv?.data?.nextCursor;
  const selectedLog = entries?.find((entry) => entry.id === selectedLogId) ?? entries?.[0] ?? null;
  const correlatedEntries = selectedLog?.correlationId === related?.id ? related?.entries : null;
  const correlating = !!related && selectedLog?.correlationId === related.id && related.entries == null;
  const error = fetchError?.filters === currentParams ? fetchError.info : null;
  const isLoading = loading || (!page && !error);

  const fetchLogsAndStats = useCallback(
    async ({ index = 0, cursors = [undefined], silent = false, stats }: {
      index?: number;
      cursors?: LogPage["cursors"];
      silent?: boolean;
      stats?: LogPage["stats"];
    } = {}) => {
      if (liveAudit) return;
      if (silent && activeFetchRef.current && !activeFetchRef.current.signal.aborted) return;
      activeFetchRef.current?.abort();
      const controller = new AbortController();
      activeFetchRef.current = controller;
      if (!silent) setLoading(true);

      try {
        const logsPromise = monitoringApi.getLogs(
          { ...currentParams, cursor: cursors[index] },
          controller.signal,
        );
        const statsPromise = stats !== undefined
          ? Promise.resolve(stats)
          : monitoringApi.getLogStatistics(
              {
                serviceId: currentParams.serviceId,
                range: currentParams.range,
                source: currentParams.source,
              },
              controller.signal,
            ).catch(() => null);

        const [logsRes, statsRes] = await Promise.all([logsPromise, statsPromise]);
        if (controller.signal.aborted) return;

        setPageResult({ filters: currentParams, index, cursors, logs: logsRes, stats: statsRes });
        setFetchError(null);
        failuresRef.current = 0;
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        failuresRef.current += 1;
        setFetchError({ filters: currentParams, info: resolveMonitoringError(err) });
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          activeFetchRef.current = null;
        }
      }
    },
    [currentParams, liveAudit, monitoringApi],
  );

  useEffect(() => {
    if (liveAudit) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return fetchLogsAndStats();
    });
    return () => {
      cancelled = true;
      activeFetchRef.current?.abort();
    };
  }, [fetchLogsAndStats, refreshKey, liveAudit, monitoringPaused]);

  useEffect(() => {
    if (!realtimeActive || liveAudit || pageIndex !== 0) return;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const delay = Math.min(POLL_MS * 2 ** failuresRef.current, MAX_BACKOFF_MS);
      timerRef.current = setTimeout(tick, delay);
    };
    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) {
        schedule();
        return;
      }
      await fetchLogsAndStats({ silent: true });
      schedule();
    };
    const onVisibility = () => {
      if (cancelled || document.hidden) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      void tick();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [realtimeActive, liveAudit, pageIndex, fetchLogsAndStats]);

  const navigatePage = (direction: -1 | 1) => {
    if (!page || isLoading) return;
    const index = page.index + direction;
    if (index < 0 || (direction === 1 && (!nextCursor || nextCursor === page.cursors[page.index]))) return;
    const cursors = direction === 1 ? [...page.cursors.slice(0, index), nextCursor ?? undefined] : page.cursors;
    void fetchLogsAndStats({ index, cursors, stats: page.stats });
  };

  const handleLookupCorrelation = async (corrId: string) => {
    if (!corrId.trim()) return;
    const lookup = {};
    activeCorrelationRef.current = lookup;
    setRelated({ id: corrId, entries: null });
    try {
      const res = await monitoringApi.getCorrelatedLogs(corrId.trim());
      if (activeCorrelationRef.current === lookup) setRelated({ id: corrId, entries: res.data?.entries ?? [] });
    } catch {
      if (activeCorrelationRef.current === lookup) {
        setRelated(null);
        toast.error(label("Không tải được log liên quan theo Correlation ID.", "Could not load correlated logs."));
      }
    }
  };

  useEffect(() => () => {
    activeCorrelationRef.current = null;
  }, []);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await monitoringApi.exportLogsCsv(currentParams);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `monitoring-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(label("Đã xuất tệp CSV nhật ký.", "Exported logs CSV."));
    } catch {
      toast.error(label("Xuất CSV thất bại. Kiểm tra quyền hoặc kết nối.", "CSV export failed. Check permissions or connection."));
    } finally {
      setExporting(false);
    }
  };

  const serviceOptions = useMemo(() => {
    const names = new Set<string>(servicesCatalog.map((s) => s.id));
    if (serviceId !== "ALL") names.add(serviceId);
    for (const item of entries ?? []) {
      if (item.service) names.add(item.service);
    }
    return [
      { value: "ALL", label: label("Tất cả dịch vụ", "All services") },
      ...Array.from(names).sort().map((n) => ({ value: n, label: n })),
    ];
  }, [servicesCatalog, entries, serviceId, label]);

  const exploreUrl = buildGrafanaExploreUrl(grafanaUrl);
  const numberFormat = new Intl.NumberFormat(locale);
  const logStreamHeading = label("Dòng nhật ký", "Log Stream");
  const columns: MonitoringColumn[] = [
    { label: label("Thời gian", "Time"), minWidth: 84 },
    { label: label("Dịch vụ", "Service"), minWidth: 80 },
    { label: label("Mức độ", "Level"), minWidth: 78 },
    { label: "Correlation ID", minWidth: 96 },
    { label: label("Thông điệp", "Message"), minWidth: 130 },
  ];

  const levelBadge = (lvl: string | null) => {
    if (!lvl) return <span className="app-text-muted">—</span>;
    const upper = lvl.toUpperCase();
    if (upper === "ERROR" || upper === "FATAL") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <FiAlertCircle className="w-3 h-3" aria-hidden="true" />
          {upper}
        </span>
      );
    }
    if (upper === "WARN") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <FiAlertTriangle className="w-3 h-3" aria-hidden="true" />
          WARN
        </span>
      );
    }
    if (upper === "AUDIT") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
          <FiShield className="w-3 h-3" aria-hidden="true" />
          AUDIT
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
        <FiInfo className="w-3 h-3" aria-hidden="true" />
        {upper}
      </span>
    );
  };

  const renderRawMasked = (raw: MonitoringLogEntry["raw"], fallbackMsg: string): string => {
    const text =
      raw == null
        ? fallbackMsg
        : typeof raw === "string"
          ? raw
          : JSON.stringify(raw, null, 2);
    return maskSensitiveLogText(text);
  };

  return (
    <div className="monitoring-logs space-y-3">
      {/* Chuyển giữa nhật ký hệ thống và nhật ký kiểm toán nghiệp vụ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg p-0.5 app-bg-subnav border app-border text-xs font-semibold">
          <button
            type="button"
            aria-pressed={logMode === "loki"}
            onClick={() => setLogMode("loki")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              logMode === "loki"
                ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                : "app-text-muted hover:app-text-main"
            }`}
          >
            {label("Nhật ký tập trung (Loki)", "Centralized Logs (Loki)")}
          </button>
          <button
            type="button"
            aria-pressed={logMode === "audit"}
            onClick={() => setLogMode("audit")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              logMode === "audit"
                ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                : "app-text-muted hover:app-text-main"
            }`}
          >
            {label("Nhật ký kiểm toán (Audit)", "Business Audit Logs")}
          </button>
        </div>

        {logMode === "loki" && exploreUrl && (
          <a
            href={exploreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border app-border app-bg-card px-3 py-1.5 text-xs font-semibold app-text-brand hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span>{label("Mở Grafana Explore", "Open Grafana Explore")}</span>
            <FiExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      {liveAudit ? (
        <AdminAuditLogs monitoringPaused={monitoringPaused} />
      ) : (
        <>
          <MonitoringStatusBanner
            error={error}
            envelope={logsEnv}
            onRetry={() => void fetchLogsAndStats()}
            grafanaUrl={grafanaUrl}
          />

          {/* Thanh lọc nhật ký */}
          <div className="space-y-2 rounded-xl border app-border app-bg-card p-2.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-44 flex-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 app-text-muted" aria-hidden="true" />
                <input
                  type="search"
                  aria-label={label("Tìm nhật ký", "Search logs")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={label("Tìm theo từ khóa hoặc nội dung...", "Search by keyword or message...")}
                  className="w-full pl-8 pr-3 min-h-9 text-xs rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
                />
              </div>

              <div className="w-24 shrink-0">
                <CustomSelect
                  value={level}
                  onChange={setLevel}
                  options={[
                    { value: "ALL", label: label("Mức độ", "Level") },
                    { value: "ERROR", label: "ERROR" },
                    { value: "WARN", label: "WARN" },
                    { value: "INFO", label: "INFO" },
                    { value: "DEBUG", label: "DEBUG" },
                    { value: "AUDIT", label: "AUDIT" },
                  ]}
                />
              </div>

              <div className="w-36 shrink-0">
                <CustomSelect value={serviceId} onChange={setServiceId} options={serviceOptions} />
              </div>

              <div className="w-24 shrink-0">
                <CustomSelect
                  value={range}
                  onChange={setRange}
                  options={[
                    { value: "15m", label: label("15 phút", "15m") },
                    { value: "1h", label: label("1 giờ", "1h") },
                    { value: "6h", label: label("6 giờ", "6h") },
                    { value: "24h", label: label("24 giờ", "24h") },
                    { value: "7d", label: label("7 ngày", "7d") },
                    { value: "30d", label: label("30 ngày", "30d") },
                  ]}
                />
              </div>

              <button
                type="button"
                aria-expanded={showMoreFilters}
                aria-controls="logs-more-filters"
                onClick={() => setShowMoreFilters(!showMoreFilters)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border app-border app-bg-card px-2.5 text-xs font-semibold app-text-main"
              >
                <FiSliders className="size-3.5" aria-hidden="true" />
                {label("Bộ lọc khác", "More filters")}
                {source !== "ALL" || correlationId || requestId || parsedHttpStatus ? (
                  <span className="size-1.5 rounded-full bg-blue-500" role="img" aria-label={label("Đang áp dụng", "Active")} />
                ) : null}
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={realtimeActive}
                disabled={!realtimeAvailable}
                title={!realtimeAvailable ? label("Realtime chỉ khả dụng khi xem nhật ký trực tiếp", "Realtime is only available for live logs") : undefined}
                onClick={() => setIsRealtime((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-md border text-xs font-semibold cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                  realtimeActive
                    ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                    : "app-border app-bg-card app-text-main"
                }`}
              >
                {realtimeActive ? <FiPause className="w-3.5 h-3.5" aria-hidden="true" /> : <FiPlay className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>Realtime</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportCsv()}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold app-text-main cursor-pointer disabled:opacity-50"
              >
                <FiDownload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label("Tải CSV", "Export CSV")}</span>
              </button>

              <button
                type="button"
                onClick={() => void fetchLogsAndStats()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <FiRefreshCw className={`w-3.5 h-3.5 ${isLoading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
                <span>{label("Làm mới", "Refresh")}</span>
              </button>
            </div>

            {showMoreFilters && (
              <div id="logs-more-filters" className="grid grid-cols-1 gap-2 border-t app-border pt-2 sm:grid-cols-2 lg:grid-cols-4">
              <CustomSelect
                value={source}
                onChange={setSource}
                options={[
                  { value: "ALL", label: label("Tất cả nguồn", "All sources") },
                  { value: "application", label: label("Nhật ký ứng dụng", "Application Logs") },
                  { value: "infrastructure", label: label("Nhật ký hạ tầng", "Infrastructure Logs") },
                  { value: "audit", label: label("Nhật ký kiểm toán", "Audit Logs") },
                ]}
              />
              <input
                type="text"
                aria-label="Correlation ID"
                value={correlationId}
                onChange={(e) => setCorrelationId(e.target.value)}
                placeholder="Correlation ID"
                className="min-h-9 min-w-0 rounded-md border app-border app-bg-subnav px-2.5 font-mono text-xs app-text-main outline-none focus:border-blue-500"
              />
              <input
                type="text"
                aria-label="Request ID"
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                placeholder="Request ID"
                className="min-h-9 min-w-0 rounded-md border app-border app-bg-subnav px-2.5 font-mono text-xs app-text-main outline-none focus:border-blue-500"
              />
              <input
                type="text"
                aria-label={label("Mã trạng thái HTTP", "HTTP status")}
                aria-invalid={Boolean(httpStatusInput.trim()) && !parsedHttpStatus}
                inputMode="numeric"
                value={httpStatusInput}
                onChange={(e) => setHttpStatusInput(e.target.value)}
                placeholder={label("HTTP status (vd: 503)", "HTTP status (e.g. 503)")}
                className="min-h-9 min-w-0 rounded-md border app-border app-bg-subnav px-2.5 font-mono text-xs app-text-main outline-none focus:border-blue-500 aria-invalid:border-rose-500"
              />
              </div>
            )}
          </div>

          <div className="monitoring-log-panels">
            <aside className="space-y-2 rounded-xl border app-border app-bg-card p-3 shadow-xs">
              <h2 className="text-sm font-bold app-text-main">{label("Tổng quan log", "Log Summary")}</h2>
              {(["ALL", "INFO", "WARN", "ERROR", "AUDIT"] as const).map((levelKey) => {
                const count = levelKey === "ALL" ? stats?.total : stats?.levels?.[levelKey];
                return (
                  <button
                    key={levelKey}
                    type="button"
                    aria-pressed={level === levelKey}
                    onClick={() => setLevel(levelKey)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border app-border app-bg-subnav px-2.5 py-2 text-left text-[11px] font-semibold app-text-muted aria-pressed:border-blue-500 aria-pressed:bg-blue-50 dark:aria-pressed:bg-blue-950/30"
                  >
                    <span>{levelKey === "ALL" ? label("Tổng log", "Total logs") : levelKey}</span>
                    <span className="text-xs font-bold tabular-nums app-text-main">{count == null ? "—" : numberFormat.format(count)}</span>
                  </button>
                );
              })}
              {logsEnv?.source && (
                <p className="text-[11px] app-text-muted">
                  {label("Nguồn", "Source")} <strong className="font-semibold app-text-main">{logsEnv.source === "demo-db" ? "SQLite Demo" : logsEnv.source}</strong>
                </p>
              )}
            </aside>

            <section className="monitoring-log-stream min-w-0 rounded-xl border app-border app-bg-card p-2.5 shadow-xs">
              <header className="flex flex-wrap items-center justify-between gap-2 px-0.5 pb-2.5">
                <h2 className="flex items-center gap-1.5 text-sm font-bold app-text-main">
                  <FiFileText className="size-4 text-blue-500" aria-hidden="true" />
                  {logStreamHeading}
                </h2>
                {isRealtime && pageIndex > 0 && (
                  <span className="text-[11px] app-text-muted">{label("Realtime cập nhật trang đầu", "Realtime updates the first page")}</span>
                )}
              </header>
              <MonitoringTable columns={columns} label={logStreamHeading} loading={isLoading}>
                <tbody>
                  {!entries?.length ? (
                    <tr>
                      <td colSpan={columns.length}>
                        <div className="blog-management-table-state">
                          {isLoading ? (
                            <span role="status" className="text-xs app-text-muted">{label("Đang tải nhật ký…", "Loading logs…")}</span>
                          ) : (
                            <span className="text-xs app-text-muted">
                              {error || (logsEnv?.data == null && logsEnv?.status !== "NO_DATA")
                                ? label("Nhật ký hiện không khả dụng.", "Logs are currently unavailable.")
                                : label("Chưa ghi nhận nhật ký phù hợp bộ lọc.", "No logs recorded matching the current filters.")}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : entries.map((entry) => {
                    const isSelected = selectedLog?.id === entry.id;
                    const maskedMessage = maskSensitiveLogText(entry.message);
                    const time = formatTimestamp(entry.timestamp, locale, "time");
                    const selectLog = () => {
                      setSelectedLogId(entry.id);
                      activeCorrelationRef.current = null;
                      setRelated(null);
                    };
                    return (
                      <tr
                        key={entry.id}
                        data-selected={isSelected}
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 data-[selected=true]:bg-blue-50 dark:data-[selected=true]:bg-blue-950/35"
                        onClick={selectLog}
                      >
                        <td className="whitespace-nowrap font-mono text-[11px] app-text-muted">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={label("Xem nhật ký lúc " + time, "View log at " + time)}
                            onClick={(event) => {
                              event.stopPropagation();
                              selectLog();
                            }}
                            className="cursor-pointer rounded hover:underline"
                            title={formatTimestamp(entry.timestamp, locale, "datetime")}
                          >
                            {time}
                          </button>
                        </td>
                        <td className="truncate text-[11px] font-semibold app-text-main" title={entry.service ?? undefined}>{entry.service || "—"}</td>
                        <td>{levelBadge(entry.level)}</td>
                        <td>
                          {entry.correlationId ? (
                            <button
                              type="button"
                              title={entry.correlationId}
                              onClick={(event) => {
                                event.stopPropagation();
                                selectLog();
                                setShowMoreFilters(true);
                                setCorrelationId(entry.correlationId ?? "");
                                void handleLookupCorrelation(entry.correlationId ?? "");
                              }}
                              className="block w-full cursor-pointer truncate text-left font-mono text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                            >
                              {entry.correlationId}
                            </button>
                          ) : (
                            <span className="app-text-muted">—</span>
                          )}
                        </td>
                        <td><div className="monitoring-log-message app-text-main" title={maskedMessage}>{maskedMessage}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </MonitoringTable>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t app-border px-0.5 pt-2.5 text-xs app-text-muted">
                <span aria-live="polite">
                  {entries?.length
                    ? label("Đang hiển thị " + numberFormat.format(entries.length) + " dòng", "Showing " + numberFormat.format(entries.length) + " rows")
                    : "—"}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5">
                    <span>{label("Dòng/trang", "Rows/page")}</span>
                    <select className="blog-management-control min-w-12" value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
                      {[25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                    </select>
                  </label>
                  <nav aria-label={label("Phân trang nhật ký", "Log pagination")} className="flex items-center gap-1">
                    <button type="button" className="blog-management-icon" aria-label={label("Trang trước", "Previous page")} disabled={isLoading || pageIndex === 0} onClick={() => navigatePage(-1)}><FiChevronLeft aria-hidden="true" /></button>
                    <span className="blog-management-icon blog-management-selected" aria-current="page">{pageIndex + 1}</span>
                    <button type="button" className="blog-management-icon" aria-label={label("Trang sau", "Next page")} disabled={isLoading || !nextCursor || nextCursor === page?.cursors[pageIndex]} onClick={() => navigatePage(1)}><FiChevronRight aria-hidden="true" /></button>
                  </nav>
                </div>
              </div>
            </section>

            <aside className="min-w-0 space-y-2.5 rounded-xl border app-border app-bg-card p-3 shadow-xs">
              <header className="flex items-center justify-between gap-2 border-b app-border pb-2">
                <h2 className="text-sm font-bold app-text-main">{label("Chi tiết log", "Log Details")}</h2>
                {selectedLog && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(renderRawMasked(selectedLog.raw, selectedLog.message));
                        toast.success(label("Đã sao chép log đã che thông tin nhạy cảm.", "Copied masked log."));
                      } catch {
                        toast.error(label("Không sao chép được nhật ký.", "Could not copy log."));
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border app-border px-2 py-1 text-[11px] font-semibold app-text-main hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <FiCopy className="size-3" aria-hidden="true" />
                    {label("Sao chép", "Copy")}
                  </button>
                )}
              </header>

              {!selectedLog ? (
                <p className="py-4 text-center text-xs app-text-muted">
                  {label("Chọn một dòng nhật ký để xem chi tiết.", "Select a log row to inspect details.")}
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    {levelBadge(selectedLog.level)}
                    <span className="font-mono text-[11px] app-text-muted">
                      {formatTimestamp(selectedLog.timestamp, locale, "datetime")}
                    </span>
                  </div>

                  <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[11px]">
                    {[
                      [label("Dịch vụ", "Service"), selectedLog.service],
                      [label("Nguồn", "Source"), selectedLog.source],
                      ["Endpoint", [selectedLog.method, selectedLog.endpoint].filter(Boolean).join(" ")],
                      ["HTTP status", selectedLog.httpStatus],
                      ["Correlation ID", selectedLog.correlationId],
                      ["Request ID", selectedLog.requestId],
                      ["Logger", selectedLog.logger],
                      [label("Người thao tác", "Operator"), selectedLog.operator],
                      ["IP Address", selectedLog.ipAddress],
                    ].map(([name, value]) => (
                      <div key={name} className="contents">
                        <dt className="app-text-muted">{name}</dt>
                        <dd className="min-w-0 wrap-anywhere font-mono app-text-main">{value || "—"}</dd>
                      </div>
                    ))}
                  </dl>

                  {selectedLog.correlationId && (
                    <button
                      type="button"
                      onClick={() => void handleLookupCorrelation(selectedLog.correlationId ?? "")}
                      disabled={correlating}
                      className="inline-flex min-h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border app-border app-bg-subnav px-2 text-[11px] font-semibold app-text-brand hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                    >
                      <FiLink className="size-3.5" aria-hidden="true" />
                      {correlating ? label("Đang truy vấn…", "Querying…") : label("Xem nhật ký liên quan", "View correlated logs")}
                    </button>
                  )}

                  {correlatedEntries && (
                    <div className="space-y-1.5 rounded-lg border app-border app-bg-subnav p-2">
                      <p className="text-[11px] font-bold app-text-main">
                        {label("Log liên quan", "Correlated logs")} ({correlatedEntries.length})
                      </p>
                      <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                        {correlatedEntries.length === 0 ? (
                          <p className="app-text-muted">{label("Không có log liên quan.", "No correlated entries.")}</p>
                        ) : (
                          correlatedEntries.map((item) => (
                            <div key={item.id} className="wrap-anywhere font-mono app-text-main">
                              [{item.service || "—"}] {maskSensitiveLogText(item.message)}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold app-text-muted">
                      {label("Thông điệp gốc (đã che bí mật)", "Masked Raw Payload")}
                    </span>
                    <pre className="max-h-44 overflow-auto rounded-md border app-border app-bg-subnav p-2.5 font-mono text-[11px] leading-relaxed wrap-anywhere whitespace-pre-wrap app-text-main">
                      {renderRawMasked(selectedLog.raw, selectedLog.message)}
                    </pre>
                  </div>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
