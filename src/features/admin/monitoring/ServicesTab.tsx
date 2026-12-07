import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiCheckCircle,
  FiActivity,
  FiAlertTriangle,
  FiExternalLink,
  FiFileText,
  FiLayers,
  FiRefreshCw,
  FiRotateCcw,
  FiSearch,
  FiServer,
  FiSquare,
} from "react-icons/fi";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { BlogPagination } from "@/components/blog/management/BlogManagementTable";
import { CustomSelect } from "@/components/common/CustomSelect";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type {
  MonitoredServiceRow,
  MonitoringEnvelope,
  MonitoringTabId,
  PerformanceData,
  UptimeSeriesData,
} from "@/types/monitoring";
import { MonitoringSparkline, MonitoringStatusBanner } from "./MonitoringStatusBanner";
import { MonitoringTable, type MonitoringColumn } from "./MonitoringTable";
import { useMonitoringPagination } from "./useMonitoringPagination";
import {
  formatBytes,
  formatMs,
  formatPercent,
  formatTimestamp,
  formatUptimeSeconds,
  serviceKindLabel,
  useMonitoringLabel,
} from "./monitoringUtils";

interface ServicesTabProps {
  refreshKey: number;
  initialServiceId?: string;
  grafanaUrl: string | null;
  onNavigateTab: (tab: MonitoringTabId, opts?: { serviceId?: string }) => void;
  canRestart?: (serviceId: string) => boolean;
  supportsRestart?: (serviceId: string) => boolean;
  restartInProgress?: boolean;
  onRestart?: (serviceId: string) => void;
  power?: {
    serviceIds: string[];
    supportedServiceIds: string[];
    onStop: (serviceId: string) => void;
  };
}

export function ServicesTab({
  refreshKey,
  initialServiceId,
  grafanaUrl,
  onNavigateTab,
  canRestart,
  supportsRestart,
  restartInProgress,
  onRestart,
  power,
}: ServicesTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [servicesEnv, setServicesEnv] = useState<MonitoringEnvelope<MonitoredServiceRow[]> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MonitoringErrorInfo | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(initialServiceId ?? null);

  const [detailRow, setDetailRow] = useState<MonitoredServiceRow | null>(null);
  const [detailMetrics, setDetailMetrics] = useState<PerformanceData | null>(null);
  const [detailHistory, setDetailHistory] = useState<UptimeSeriesData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [sort, setSort] = useState<"name" | "cpuPct" | "memoryBytes" | "latencyMs" | null>(null);

  const loadServices = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await monitoringApi.getServices(signal);
      if (signal?.aborted) return;
      setServicesEnv(res);
      setError(null);
      const list = res.data ?? [];
      setSelectedId((prev) => {
        if (initialServiceId && list.some((s) => s.id === initialServiceId)) return initialServiceId;
        if (prev && list.some((s) => s.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) return;
      setServicesEnv(null);
      setError(resolveMonitoringError(err));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [initialServiceId, monitoringApi]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadServices(controller.signal));
    return () => controller.abort();
  }, [refreshKey, loadServices]);

  const loadServiceDetail = useCallback(async (serviceId: string, signal?: AbortSignal) => {
    setDetailLoading(true);
    try {
      const [rowRes, metricsRes, historyRes] = await Promise.allSettled([
        monitoringApi.getService(serviceId, signal),
        monitoringApi.getServiceMetrics(serviceId, "24h", signal),
        monitoringApi.getServiceHistory(serviceId, "24h", signal),
      ]);
      if (signal?.aborted) return;
      if (rowRes.status === "fulfilled" && rowRes.value.data) {
        setDetailRow(rowRes.value.data);
      }
      setDetailMetrics(metricsRes.status === "fulfilled" ? metricsRes.value.data : null);
      setDetailHistory(historyRes.status === "fulfilled" ? historyRes.value.data : null);
    } finally {
      if (!signal?.aborted) setDetailLoading(false);
    }
  }, [monitoringApi]);

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadServiceDetail(selectedId, controller.signal));
    return () => controller.abort();
  }, [selectedId, refreshKey, loadServiceDetail]);

  const noData = label("Chưa thu thập", "Not collected");
  const rows = useMemo(() => servicesEnv?.data ?? [], [servicesEnv?.data]);

  const upCount = rows.filter((r) => r.status === "UP").length;
  const attentionCount = rows.length - upCount;
  const unknownCount = rows.filter((r) => r.status === "UNKNOWN").length;
  const infraRows = rows.filter((row) => ["database", "cache", "broker", "identity"].includes(row.kind.toLowerCase()));

  const kindOptions = useMemo(() => {
    const kinds = Array.from(new Set(rows.map((r) => r.kind))).sort();
    return [
      { value: "ALL", label: label("Tất cả nhóm", "All groups") },
      ...kinds.map((k) => ({ value: k, label: serviceKindLabel(k, label) })),
    ];
  }, [rows, label]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = rows.filter((row) => {
      const matchSearch =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.kind.toLowerCase().includes(q) ||
        (row.instance ?? "").toLowerCase().includes(q);
      const matchStatus = statusFilter === "ALL" || row.status === statusFilter;
      const matchGroup = groupFilter === "ALL" || row.kind === groupFilter;
      return matchSearch && matchStatus && matchGroup;
    });
    if (sort === "name") return list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort) return list.sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
    const groupOrder = ["gateway", "discovery", "service", "database", "cache", "broker", "identity", "observability", "infrastructure"];
    const rank = (row: MonitoredServiceRow) => groupOrder.indexOf(row.kind);
    return list.sort((a, b) => rank(a) - rank(b) || Number(a.id === "ai-assistant-service") - Number(b.id === "ai-assistant-service") || a.name.localeCompare(b.name));
  }, [rows, searchTerm, statusFilter, groupFilter, sort]);

  const { rows: visibleRows, ...pagination } = useMonitoringPagination(
    filteredRows,
    JSON.stringify([searchTerm, statusFilter, groupFilter, sort]),
  );
  const inventoryLabel = label("Danh sách dịch vụ & hạ tầng", "Services & Infrastructure Inventory");
  const inventoryColumns: MonitoringColumn[] = [
    {
      label: label("Dịch vụ", "Service"),
      minWidth: 140,
      direction: sort === "name" ? "asc" : undefined,
      onSort: () => setSort(sort === "name" ? null : "name"),
    },
    { label: label("Loại", "Kind"), minWidth: 82 },
    { label: label("Trạng thái", "Status"), minWidth: 88 },
    { label: "Eureka", minWidth: 94 },
    { label: "Port" },
    ...([
      ["cpuPct", "CPU", 66],
      ["memoryBytes", "RAM", 80],
      ["latencyMs", label("Độ trễ", "Latency"), 76],
    ] as const).map(([key, heading, minWidth]): MonitoringColumn => ({
      label: heading,
      minWidth,
      className: "text-right",
      direction: sort === key ? "desc" : undefined,
      onSort: () => setSort(sort === key ? null : key),
    })),
    { label: label("Cập nhật", "Updated"), minWidth: 88, className: "text-right" },
  ];

  const activeService = useMemo(
    () => detailRow && detailRow.id === selectedId ? detailRow : rows.find((r) => r.id === selectedId) ?? null,
    [detailRow, rows, selectedId],
  );
  const restartAllowed = Boolean(activeService && canRestart?.(activeService.id));
  const restartSupported = Boolean(activeService && supportsRestart?.(activeService.id));
  const powerSupported = Boolean(activeService && power?.supportedServiceIds.includes(activeService.id));
  const powerAllowed = Boolean(activeService && !restartInProgress && power?.serviceIds.includes(activeService.id));

  const attentionItems = useMemo(() => {
    return rows.filter(
      (r) =>
        r.status === "DOWN" ||
        r.status === "DEGRADED" ||
        r.status === "UNKNOWN" ||
        r.eurekaStatus === "NOT_REGISTERED" ||
        r.scrapeStatus === "DOWN",
    );
  }, [rows]);
  const { rows: visibleAttentionItems, ...attentionPagination } = useMonitoringPagination(attentionItems, undefined, 5);

  const renderEurekaBadge = (eurekaStatus: MonitoredServiceRow["eurekaStatus"]) => {
    switch (eurekaStatus) {
      case "REGISTERED":
        return (
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
            {label("Đã đăng ký", "Registered")}
          </span>
        );
      case "NOT_REGISTERED":
        return (
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            {label("Chưa đăng ký", "Not registered")}
          </span>
        );
      case "NOT_APPLICABLE":
        return <span className="app-text-muted">{label("Không áp dụng", "N/A")}</span>;
      default:
        return <span className="app-text-muted">{label("Chưa xác định", "Unknown")}</span>;
    }
  };

  return (
    <div className="space-y-5">
      <MonitoringStatusBanner error={error} envelope={servicesEnv} onRetry={() => void loadServices()} grafanaUrl={grafanaUrl} />

      {/* Các thẻ chỉ số dịch vụ */}
      <div className="monitoring-metrics grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiServer className="w-4 h-4 text-blue-500" aria-hidden="true" />
            {label("Tổng thành phần giám sát", "Total Monitored Components")}
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
            {rows.length}
          </div>
          <p className="text-[11px] app-text-muted">{label("Microservices & hạ tầng", "Microservices & infrastructure")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold app-text-muted">
            <FiCheckCircle className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {label("Đang hoạt động", "Operational")}
          </span>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {upCount}
            </span>
            <MonitoringSparkline
              values={rows.map((r) => (r.status === "UP" ? 1 : 0))}
              stroke="#10b981"
            />
          </div>
          <p className="text-[11px] app-text-muted">{label("Trạng thái UP", "Status UP")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold app-text-muted">
            <FiAlertTriangle className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
            {label("Cần kiểm tra", "Needs Attention")}
          </span>
          <div className="flex items-end justify-between gap-2">
            <span className={`text-2xl font-extrabold tabular-nums ${attentionCount > 0 ? "text-amber-600 dark:text-amber-400" : "app-text-main"}`}>
              {attentionCount}
            </span>
          </div>
          <p className="text-[11px] app-text-muted">
            {unknownCount > 0
              ? label(`${unknownCount} chưa xác định`, `${unknownCount} unknown`)
              : label("Ngừng hoạt động hoặc suy giảm", "Down or degraded")}
          </p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold app-text-muted">
            <FiLayers className="text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span>{label("Hạ tầng lõi", "Core Infrastructure")}</span>
            <strong className="ml-auto rounded-full bg-violet-500/10 px-2 py-0.5 tabular-nums text-violet-700 dark:text-violet-300">
              {infraRows.length}
            </strong>
          </span>
          {infraRows.length > 0 ? (
            <ul className="flex flex-wrap gap-1 pt-1">
              {infraRows.map((row) => (
                <li key={row.id} className="max-w-full wrap-anywhere rounded-md border app-border app-bg-subnav px-1.5 py-0.5 text-[11px] leading-tight font-semibold app-text-main">
                  {row.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs app-text-muted">{label("Chưa ghi nhận", "None reported")}</p>
          )}
        </div>
      </div>

      {/* Danh sách dịch vụ và bảng chi tiết bên phải */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="min-w-0 xl:col-span-2 app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold app-text-main flex items-center gap-2">
              <FiServer className="w-4 h-4 text-blue-500" aria-hidden="true" />
              {inventoryLabel}
            </h2>
            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-initial">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 app-text-muted" aria-hidden="true" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={label("Tìm kiếm dịch vụ, hạ tầng...", "Search service, infra...")}
                  className="w-full pl-8 pr-3 min-h-9 text-xs rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
                />
              </div>
              <div className="w-36 shrink-0">
                <CustomSelect
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: "ALL", label: label("Tất cả trạng thái", "All statuses") },
                    { value: "UP", label: "UP" },
                    { value: "DEGRADED", label: "DEGRADED" },
                    { value: "DOWN", label: "DOWN" },
                    { value: "UNKNOWN", label: "UNKNOWN" },
                  ]}
                />
              </div>
              <div className="w-40 shrink-0">
                <CustomSelect value={groupFilter} onChange={setGroupFilter} options={kindOptions} />
              </div>
              <button
                type="button"
                onClick={() => void loadServices()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold app-text-main cursor-pointer disabled:opacity-50"
              >
                <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
                <span>{label("Làm mới", "Refresh")}</span>
              </button>
            </div>
          </div>

          {loading && rows.length === 0 ? (
            <AdminDataState state="loading" />
          ) : error && rows.length === 0 ? (
            <AdminDataState state="error" onRetry={() => void loadServices()} />
          ) : filteredRows.length === 0 ? (
            <AdminDataState
              state={rows.length === 0 ? "empty" : "no-results"}
              onReset={
                rows.length > 0
                  ? () => {
                      setSearchTerm("");
                      setStatusFilter("ALL");
                      setGroupFilter("ALL");
                    }
                  : undefined
              }
            />
          ) : (
            <>
              <MonitoringTable columns={inventoryColumns} label={inventoryLabel} loading={loading}>
                <tbody>
                  {visibleRows.map((row) => {
                    const isSelected = row.id === selectedId;
                    return (
                      <tr
                        key={row.id}
                        data-selected={isSelected || undefined}
                        onClick={() => setSelectedId(row.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-blue-50/70 dark:bg-blue-950/30"
                            : row.status === "DEGRADED" || row.status === "DOWN"
                              ? "bg-amber-500/8 hover:bg-amber-500/12"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="py-2.5 px-2.5 font-bold app-text-main whitespace-nowrap">
                          <button type="button" className="inline-flex max-w-full items-center gap-1.5 cursor-pointer" title={row.name}>
                            <span className={`size-2 shrink-0 rounded-full ${row.status === "UP" ? "bg-emerald-500" : row.status === "DOWN" ? "bg-rose-500" : row.status === "DEGRADED" ? "bg-amber-500" : "bg-slate-400"}`} aria-hidden="true" />
                            <span className="truncate">{row.name}</span>
                          </button>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                            {serviceKindLabel(row.kind, label)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              row.status === "UP"
                                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                : row.status === "DOWN"
                                  ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                  : row.status === "DEGRADED"
                                    ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                    : "bg-slate-100 dark:bg-slate-800 app-text-muted border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap text-[11px]">{renderEurekaBadge(row.eurekaStatus)}</td>
                        <td className="py-2.5 px-2 font-mono tabular-nums app-text-muted">{row.port ?? "—"}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums app-text-main">
                          {formatPercent(row.cpuPct, "—")}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums app-text-main" title={
                          row.memorySource === "JVM_USED" ? label("Bộ nhớ JVM đang dùng", "JVM memory used") :
                            row.memorySource === "PROCESS_RSS" ? label("Bộ nhớ resident của tiến trình", "Process resident memory") : undefined
                        }>
                          {formatBytes(row.memoryBytes, "—")}
                        </td>
                        <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${(row.latencyMs ?? 0) >= 500 ? "font-bold text-rose-600 dark:text-rose-300" : "app-text-main"}`}>
                          {formatMs(row.latencyMs, "—")}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums app-text-muted">
                          {formatTimestamp(row.updatedAt, locale, "time")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </MonitoringTable>
              <BlogPagination compact {...pagination} itemsLabel={label("thành phần", "components")} />
            </>
          )}
        </section>

        {/* Chi tiết và sự cố dịch vụ ở cột phải */}
        <div className="space-y-4">
          <section className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b app-border pb-2.5">
              <h2 className="text-sm font-bold app-text-main">{label("Chi tiết dịch vụ", "Service Details")}</h2>
              {activeService && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded app-bg-subnav app-text-main">
                  {activeService.status}
                </span>
              )}
            </div>

            {!activeService ? (
              <p className="text-xs app-text-muted py-4 text-center">
                {label("Chọn một dịch vụ trong bảng để xem chi tiết.", "Select a service from the table to inspect.")}
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-bold text-sm app-text-main">{activeService.name}</p>
                  <p className="text-[11px] app-text-muted font-mono">
                    {activeService.instance ?? label("Chưa rõ instance", "Unknown instance")} · Port{" "}
                    {activeService.port ?? "—"}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">Prometheus Scrape</dt>
                    <dd className="font-bold app-text-main mt-0.5">{activeService.scrapeStatus}</dd>
                  </div>
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">Endpoint Probe</dt>
                    <dd className="font-bold app-text-main mt-0.5">{activeService.endpointStatus}</dd>
                  </div>
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">Eureka</dt>
                    <dd className="mt-0.5">{renderEurekaBadge(activeService.eurekaStatus)}</dd>
                  </div>
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">Uptime</dt>
                    <dd className="font-bold app-text-main mt-0.5">
                      {formatUptimeSeconds(activeService.uptimeSeconds, noData)}
                    </dd>
                  </div>
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">CPU / RAM</dt>
                    <dd className="font-mono font-bold app-text-main mt-0.5">
                      {formatPercent(activeService.cpuPct, "—")} · {formatBytes(activeService.memoryBytes, "—")}
                    </dd>
                  </div>
                  <div className="p-2 rounded-lg app-bg-subnav border app-border">
                    <dt className="app-text-muted">{label("Cập nhật", "Updated")}</dt>
                    <dd className="font-mono app-text-main mt-0.5">
                      {formatTimestamp(activeService.updatedAt, locale, "time")}
                    </dd>
                  </div>
                </dl>

                {detailLoading ? (
                  <p className="text-[11px] app-text-muted">{label("Đang tải chỉ số chi tiết...", "Loading service metrics...")}</p>
                ) : (
                  (detailMetrics || detailHistory) && (
                    <div className="p-2.5 rounded-lg border app-border app-bg-subnav space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="app-text-muted">{label("Request rate (24h)", "Request rate (24h)")}</span>
                        <span className="font-mono font-bold app-text-main">
                          {detailMetrics?.requestRatePerMinute != null
                            ? `${detailMetrics.requestRatePerMinute.toFixed(1)} req/m`
                            : noData}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="app-text-muted">P95 HTTP Latency</span>
                        <span className="font-mono font-bold app-text-main">
                          {formatMs(detailMetrics?.p95LatencyMs, noData)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="app-text-muted">Error rate</span>
                        <span className="font-mono font-bold app-text-main">
                          {formatPercent(detailMetrics?.errorRatePct, noData, 2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="app-text-muted">Uptime 24h</span>
                        <span className="font-mono font-bold app-text-main">
                          {formatPercent(detailHistory?.uptimePct, noData, 2)}
                        </span>
                      </div>
                    </div>
                  )
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void loadServiceDetail(activeService.id)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-8.5 px-2.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-main cursor-pointer"
                  >
                    <FiRefreshCw className="w-3.5 h-3.5 text-blue-500" aria-hidden="true" />
                    <span>{label("Kiểm tra kết nối", "Check Connection")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("logs", { serviceId: activeService.id })}
                    className="inline-flex items-center justify-center gap-1.5 min-h-8.5 px-2.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-main cursor-pointer"
                  >
                    <FiFileText className="w-3.5 h-3.5 text-blue-500" aria-hidden="true" />
                    <span>{label("Xem nhật ký", "View Logs")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("performance", { serviceId: activeService.id })}
                    className="inline-flex items-center justify-center gap-1.5 min-h-8.5 px-2.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-main cursor-pointer"
                  >
                    <FiActivity className="w-3.5 h-3.5 text-blue-500" aria-hidden="true" />
                    <span>{label("Xem hiệu năng", "View Performance")}</span>
                  </button>
                  {grafanaUrl && (
                    <a
                      href={grafanaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-8.5 px-2.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-brand"
                    >
                      <span>{label("Mở Grafana", "Open Grafana")}</span>
                      <FiExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
                {(powerSupported || restartSupported || restartAllowed) && (
                  <div className={`grid gap-2 border-t app-border pt-3 ${powerSupported && (restartSupported || restartAllowed) ? "grid-cols-2" : "grid-cols-1"}`}>
                    {powerSupported && (
                      <button type="button" disabled={!powerAllowed}
                        aria-describedby={powerAllowed ? undefined : "monitoring-restart-unavailable"}
                        onClick={() => power?.onStop(activeService.id)}
                        className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-rose-600/35 px-2.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-950/30">
                        <FiSquare className="size-3.5 shrink-0" aria-hidden="true" />
                        {label("Tắt dịch vụ", "Stop service")}
                      </button>
                    )}
                    {(restartSupported || restartAllowed) && (
                      <button
                        type="button"
                        disabled={!restartAllowed}
                        aria-describedby={restartAllowed ? undefined : "monitoring-restart-unavailable"}
                        onClick={() => onRestart?.(activeService.id)}
                        className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-emerald-700 bg-emerald-700 px-2.5 text-xs font-semibold text-white transition-colors hover:border-emerald-800 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <FiRotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                        {label("Khởi động lại", "Restart")}
                      </button>
                    )}
                  </div>
                )}
                {((restartSupported && !restartAllowed) || (powerSupported && !powerAllowed)) && (
                  <p id="monitoring-restart-unavailable" className="text-xs app-text-muted">
                    {restartInProgress
                      ? label("Đang xử lý một lệnh điều khiển dịch vụ.", "A service action is being processed.")
                      : label("Runner trên máy chủ chưa nhận lệnh cho dịch vụ này.", "The host runner is not accepting requests for this service.")}
                  </p>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="monitoring-attention-title" className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-2.5">
            <h2 id="monitoring-attention-title" className="text-sm font-bold app-text-main flex items-center gap-1.5">
              <FiAlertTriangle className="w-4 h-4 text-amber-500" aria-hidden="true" />
              {label("Sự cố cần chú ý", "Attention Needed")}
            </h2>
            {attentionItems.length === 0 ? (
              <p className="text-xs app-text-muted">
                {label("Không phát hiện dịch vụ bất thường.", "No service anomalies detected.")}
              </p>
            ) : (
              <div className="space-y-2">
                {visibleAttentionItems.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setSelectedId(svc.id)}
                    className="w-full text-left rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-xs hover:bg-amber-100/70 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-amber-900 dark:text-amber-200">
                      <span>{svc.name}</span>
                      <span>{svc.status}</span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                      {svc.eurekaStatus === "NOT_REGISTERED"
                        ? label("Chưa đăng ký trên Eureka Registry.", "Not registered on Eureka Registry.")
                        : svc.scrapeStatus === "DOWN"
                          ? label("Prometheus scrape không phản hồi.", "Prometheus scrape target down.")
                          : svc.status === "UNKNOWN"
                            ? label("Chưa đủ dữ liệu kiểm tra trạng thái.", "Insufficient data to determine status.")
                            : label("Endpoint probe thất bại hoặc suy giảm.", "Endpoint probe failing or degraded.")}
                    </p>
                  </button>
                ))}
                {attentionPagination.total > 5 && (
                  <BlogPagination compact {...attentionPagination} itemsLabel={label("sự cố", "issues")} />
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
