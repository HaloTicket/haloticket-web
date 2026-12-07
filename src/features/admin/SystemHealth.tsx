import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInRouterContext, useSearchParams } from "react-router-dom";
import {
  FiActivity,
  FiBell,
  FiCheckCircle,
  FiExternalLink,
  FiFileText,
  FiGrid,
  FiRefreshCw,
  FiServer,
  FiShield,
} from "react-icons/fi";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import {
  createMonitoringApi, isAbortError, monitoringApi, monitoringIssuesChanged, resolveMonitoringError,
  type MonitoringControl, type MonitoringErrorInfo, type MonitoringRestart,
} from "@/services/monitoringApi";
import type { MonitoringEnvelope, MonitoringOverviewData, MonitoringTabId, SslCertificateRow } from "@/types/monitoring";
import { AlertsTab } from "./monitoring/AlertsTab";
import { LogsTab } from "./monitoring/LogsTab";
import { OverviewTab } from "./monitoring/OverviewTab";
import { PerformanceTab } from "./monitoring/PerformanceTab";
import { ServicesTab } from "./monitoring/ServicesTab";
import { SslTab } from "./monitoring/SslTab";
import { formatTimestamp, resolveGrafanaUrl, useMonitoringLabel } from "./monitoring/monitoringUtils";
import { MonitoringClientContext, useMonitoringApi } from "./monitoring/monitoringClientContext";
import "./monitoring/monitoring.css";

const CERTIFICATE_ISSUES = new Set(["EXPIRING", "EXPIRING_SOON", "EXPIRED", "ERROR", "INVALID", "NO_SSL_OR_UNREACHABLE"]);

const VALID_TABS: ReadonlySet<MonitoringTabId> = new Set([
  "overview",
  "services",
  "performance",
  "logs",
  "ssl",
  "alerts",
]);

function normalizeTab(raw: string | null | undefined): MonitoringTabId {
  if (raw && VALID_TABS.has(raw as MonitoringTabId)) return raw as MonitoringTabId;
  return "overview";
}

interface MonitoringNavState {
  activeTab: MonitoringTabId;
  selectedService?: string;
  logSource?: string;
  correlationId?: string;
  setNavigation: (
    tab: MonitoringTabId,
    opts?: { serviceId?: string; source?: string; correlationId?: string },
  ) => void;
}

interface DataMode {
  scenario: string;
  scenarios: string[];
  setScenario: (scenario: string) => void;
}

function RouterBackedSystemHealth(mode: DataMode) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = normalizeTab(searchParams.get("tab"));
  const selectedService = searchParams.get("service") ?? undefined;
  const logSource = searchParams.get("source") ?? undefined;
  const correlationId = searchParams.get("correlationId") ?? undefined;

  const setNavigation = useCallback(
    (tab: MonitoringTabId, opts?: { serviceId?: string; source?: string; correlationId?: string }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", tab);
          if (opts?.serviceId) next.set("service", opts.serviceId);
          else next.delete("service");
          if (opts?.source) next.set("source", opts.source);
          else next.delete("source");
          if (opts?.correlationId) next.set("correlationId", opts.correlationId);
          else next.delete("correlationId");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return (
    <SystemHealthView
      {...mode}
      activeTab={activeTab}
      selectedService={selectedService}
      logSource={logSource}
      correlationId={correlationId}
      setNavigation={setNavigation}
    />
  );
}

function StandaloneSystemHealth(mode: DataMode) {
  const [state, setState] = useState<{
    activeTab: MonitoringTabId;
    selectedService?: string;
    logSource?: string;
    correlationId?: string;
  }>({ activeTab: "overview" });

  const setNavigation = useCallback(
    (tab: MonitoringTabId, opts?: { serviceId?: string; source?: string; correlationId?: string }) => {
      setState({
        activeTab: tab,
        selectedService: opts?.serviceId,
        logSource: opts?.source,
        correlationId: opts?.correlationId,
      });
    },
    [],
  );

  return (
    <SystemHealthView
      {...mode}
      activeTab={state.activeTab}
      selectedService={state.selectedService}
      logSource={state.logSource}
      correlationId={state.correlationId}
      setNavigation={setNavigation}
    />
  );
}

/** Trang giám sát hệ thống HaloTicket gồm sáu tab PLG. */
export function SystemHealth() {
  const inRouter = useInRouterContext();
  const [scenarios, setScenarios] = useState<string[]>([]);
  const [scenario, setScenario] = useState("");
  useEffect(() => {
    if (import.meta.env.VITE_MONITORING_DEMO_ENABLED !== "true") return;
    const controller = new AbortController();
    void monitoringApi.getDemoAvailability(controller.signal).then((result) => {
      if (!controller.signal.aborted && result.enabled && Array.isArray(result.scenarios)) {
        setScenarios(result.scenarios);
      }
    }).catch(() => {
      // Khi backend chưa bật Demo, trang tiếp tục hiển thị dữ liệu Live.
    });
    return () => controller.abort();
  }, []);
  const client = useMemo(() => scenario ? createMonitoringApi(scenario) : monitoringApi, [scenario]);
  const mode = { scenario, scenarios, setScenario };
  return (
    <MonitoringClientContext.Provider key={scenario} value={client}>
      {inRouter ? <RouterBackedSystemHealth {...mode} /> : <StandaloneSystemHealth {...mode} />}
    </MonitoringClientContext.Provider>
  );
}

function SystemHealthView({
  activeTab,
  selectedService,
  logSource,
  correlationId,
  setNavigation,
  scenario,
  scenarios,
  setScenario,
}: MonitoringNavState & DataMode) {
  const { label, locale } = useMonitoringLabel();
  const monitoringApi = useMonitoringApi();

  const [overviewEnv, setOverviewEnv] = useState<MonitoringEnvelope<MonitoringOverviewData> | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<MonitoringErrorInfo | null>(null);
  const [isCheckingNow, setIsCheckingNow] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [certificateStatus, setCertificateStatus] = useState<{
    client: ReturnType<typeof useMonitoringApi>;
    count: number;
  }>();
  const [control, setControl] = useState<MonitoringControl | null>(null);
  const [changing, setChanging] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);
  const [restart, setRestart] = useState<MonitoringRestart | null>(null);
  const [restartTarget, setRestartTarget] = useState<{ serviceId: string; action: "stop" | "restart" } | null>(null);
  const [submittingRestart, setSubmittingRestart] = useState(false);
  const disabled = control?.enabled === false;
  const viewRefreshKey = refreshKey + Number(disabled);
  const restartPending = restart?.status === "QUEUED" || restart?.status === "RUNNING";

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const controlVersion = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const update = () => {
      const request = ++controlVersion.current;
      void monitoringApi.getControl(controller.signal).then((data) => {
        if (!controller.signal.aborted && request === controlVersion.current) setControl(data);
      }).catch(() => {});
    };
    update();
    const timer = window.setInterval(update, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [monitoringApi, activeTab]);

  const loadOverview = useCallback(async (signal?: AbortSignal, background = false): Promise<boolean> => {
    if (!background) setOverviewLoading(true);
    try {
      const res = await monitoringApi.getOverview(signal);
      if (signal?.aborted) return false;
      setOverviewEnv(res);
      setOverviewError(null);
      return true;
    } catch (err) {
      if (background || isAbortError(err) || signal?.aborted) return false;
      setOverviewEnv(null);
      setOverviewError(resolveMonitoringError(err));
      return false;
    } finally {
      if (!background && !signal?.aborted) setOverviewLoading(false);
    }
  }, [monitoringApi]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadOverview(controller.signal));
    const timer = disabled || scenario ? undefined : window.setInterval(() => {
      if (!document.hidden) void loadOverview(controller.signal, true);
    }, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [disabled, loadOverview, scenario]);

  const updateCertificateStatus = useCallback((result: MonitoringEnvelope<SslCertificateRow[]>) => {
    const count = (result.data ?? []).filter((row) => CERTIFICATE_ISSUES.has(row.status)).length;
    setCertificateStatus({ client: monitoringApi, count: Math.max(count, Number(result.status === "DISCONNECTED")) });
  }, [monitoringApi]);

  useEffect(() => {
    if (disabled || activeTab === "ssl") return;
    const controller = new AbortController();
    const update = () => {
      void monitoringApi.getSslCertificates(controller.signal).then((result) => {
        if (!controller.signal.aborted) updateCertificateStatus(result);
      }).catch(() => {});
    };
    update();
    const timer = scenario ? undefined : window.setInterval(() => {
      if (!document.hidden) update();
    }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [activeTab, disabled, monitoringApi, refreshKey, scenario, updateCertificateStatus]);

  const handleToggle = async (enabled: boolean) => {
    if (!control?.canChange || control.enabled === enabled || changing) return;
    setChanging(true);
    try {
      ++controlVersion.current;
      const result = await monitoringApi.setEnabled(enabled);
      ++controlVersion.current;
      setControl(result);
      setConfirmPause(false);
      window.dispatchEvent(new Event(monitoringIssuesChanged));
    } catch {
      toast.error(label("Không thể đổi trạng thái giám sát.", "Could not change monitoring status."));
    } finally {
      setChanging(false);
    }
  };

  const handleCheckNow = async () => {
    setIsCheckingNow(true);
    try {
      if (!scenario) await monitoringApi.refresh();
      setRefreshKey((k) => k + 1);
      if (!await loadOverview()) throw new Error();
      window.dispatchEvent(new Event(monitoringIssuesChanged));
      toast.success(label("Đã đồng bộ dữ liệu giám sát mới nhất.", "Synced latest monitoring status."));
    } catch (error) {
      if (resolveMonitoringError(error).kind === "rate_limited") {
        toast.error(label("Vui lòng chờ vài giây trước khi kiểm tra lại.", "Wait a few seconds before refreshing again."));
        return;
      }
      toast.error(label("Không thể đồng bộ dữ liệu giám sát từ Gateway.", "Could not sync monitoring status via Gateway."));
    } finally {
      setIsCheckingNow(false);
    }
  };

  const handleServiceAction = async () => {
    if (!restartTarget || scenario || disabled || submittingRestart || restartPending) return;
    const { action, serviceId } = restartTarget;
    setSubmittingRestart(true);
    try {
      const result = action === "restart"
        ? await monitoringApi.restartService(serviceId)
        : await monitoringApi.setServicePower(serviceId, action);
      setRestart(result);
      setRestartTarget(null);
    } catch {
      toast.error(label("Không thể gửi lệnh điều khiển dịch vụ.", "Could not send the service action."));
    } finally {
      setSubmittingRestart(false);
    }
  };

  useEffect(() => {
    const id = restart?.id;
    if (!restartPending || !id) return;
    const controller = new AbortController();
    const deadline = Date.now() + 150_000;
    let timer = 0;
    const update = async () => {
      try {
        const result = await monitoringApi.getRestart(id, controller.signal);
        if (controller.signal.aborted) return;
        setRestart(result);
        if (result.status !== "QUEUED" && result.status !== "RUNNING") {
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const { status } = resolveMonitoringError(error);
        if (status === 404 || status === 401 || status === 403) {
          setRestart(null);
          return;
        }
      }
      if (Date.now() >= deadline) {
        setRestart(null);
        return;
      }
      if (!controller.signal.aborted) timer = window.setTimeout(update, 2_000);
    };
    timer = window.setTimeout(update, 1_000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [monitoringApi, restart?.id, restartPending]);

  useEffect(() => {
    if (scenario || disabled || restart?.status !== "SUCCEEDED") return;
    const controller = new AbortController();
    const refresh = () => {
      setRefreshKey((key) => key + 1);
      void loadOverview(controller.signal, true);
      window.dispatchEvent(new Event(monitoringIssuesChanged));
    };
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) refresh();
    });
    // Cập nhật lại sau khi Prometheus có thời gian lấy mẫu trạng thái mới.
    const timer = window.setTimeout(refresh, 20_000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [disabled, loadOverview, restart, scenario]);

  const actionLabels = {
    stop: label("Tắt dịch vụ", "Stop service"),
    restart: label("Khởi động lại", "Restart"),
  };
  const completedLabels = {
    start: label("Đã bật dịch vụ", "Service started"),
    stop: label("Đã tắt dịch vụ", "Service stopped"),
    restart: label("Đã khởi động lại", "Restarted"),
  };

  const overviewData = overviewEnv?.data ?? null;
  const grafanaUrl = scenario ? null : resolveGrafanaUrl(overviewData?.grafanaUrl);
  const servicesCatalog = overviewData?.services ?? [];
  const lastUpdatedIso = overviewEnv?.collectedAt ?? overviewEnv?.lastSuccessfulAt ?? null;
  const disconnected = new Set(overviewData?.observability
    ?.filter((source) => source.status === "DISCONNECTED")
    .map((source) => source.id));
  const serviceIssues = new Set([
    ...disconnected,
    ...servicesCatalog.filter((row) => row.status === "DOWN" || row.status === "DEGRADED").map((row) => row.id),
  ]);
  const tabIssues: Partial<Record<MonitoringTabId, number>> = {
    services: Math.max(serviceIssues.size, (overviewData?.servicesDown ?? 0) + (overviewData?.servicesDegraded ?? 0)),
    performance: Number(disconnected.has("prometheus")),
    logs: Number(!overviewEnv?.isStale && (overviewData?.errorCount ?? 0) > 0),
    ssl: certificateStatus?.client === monitoringApi ? certificateStatus.count : 0,
    alerts: (overviewData?.alerts ?? [])
      .filter((alert) => !alert.acknowledgedAt && (alert.status === "FIRING" || alert.status === "ERROR")).length
      + Number(disconnected.has("grafana")),
  };

  const overallBadge = useMemo(() => {
    if (overviewError) {
      return {
        text:
          overviewError.kind === "forbidden"
            ? label("Không đủ quyền truy cập", "Access denied")
            : label("Mất kết nối API giám sát", "Monitoring API disconnected"),
        cls: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
        dot: "bg-rose-500",
      };
    }
    if (overviewLoading && !overviewData) {
      return {
        text: label("Đang kiểm tra trạng thái...", "Checking status..."),
        cls: "app-bg-subnav app-text-muted app-border",
        dot: "bg-slate-400",
      };
    }
    const status = overviewEnv?.status;
    const down = overviewData?.servicesDown ?? 0;
    const degraded = overviewData?.servicesDegraded ?? 0;
    const unknown = overviewData?.servicesUnknown
      ?? (overviewData?.services ?? []).filter((row) => row.status === "UNKNOWN").length;
    const obsDisconnected = (overviewData?.observability ?? []).some(
      (o) => o.status === "DISCONNECTED" || o.status === "NOT_CONFIGURED",
    );

    if (status === "DISCONNECTED") {
      return {
        text: label("Nguồn giám sát mất kết nối", "Observability disconnected"),
        cls: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
        dot: "bg-rose-500",
      };
    }
    if (down > 0) {
      return {
        text: label(`Phát hiện ${down} dịch vụ ngừng hoạt động`, `${down} service(s) down`),
        cls: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
        dot: "bg-rose-500",
      };
    }
    if (
      degraded > 0 ||
      unknown > 0 ||
      (overviewData?.alerts ?? []).some((alert) =>
        alert.severity.toLowerCase() === "critical" && ["FIRING", "PENDING"].includes(alert.status.toUpperCase()),
      ) ||
      status === "PARTIAL_DATA" ||
      status === "STALE_DATA" ||
      status === "NO_DATA" ||
      status === "NOT_CONFIGURED" ||
      status === "STARTING" ||
      obsDisconnected ||
      !["HEALTHY", "UP"].includes(overviewData?.health ?? "")
    ) {
      return {
        text:
          status === "NO_DATA" || status === "NOT_CONFIGURED"
            ? label("Chưa đủ dữ liệu xác định", "Insufficient monitoring data")
            : label("Hệ thống cần chú ý / dữ liệu chưa đầy đủ", "Attention required / partial telemetry"),
        cls: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
        dot: "bg-amber-500",
      };
    }
    return {
      text: label("Hệ thống hoạt động ổn định", "All systems operational"),
      cls: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      dot: "bg-emerald-500",
    };
  }, [overviewError, overviewLoading, overviewData, overviewEnv?.status, label]);

  const tabs: ReadonlyArray<{ id: MonitoringTabId; text: string; icon: React.ReactNode }> = [
    { id: "overview", text: label("Tổng quan", "Overview"), icon: <FiGrid className="w-4 h-4" aria-hidden="true" /> },
    { id: "services", text: label("Dịch vụ", "Services"), icon: <FiServer className="w-4 h-4" aria-hidden="true" /> },
    { id: "performance", text: label("Hiệu năng", "Performance"), icon: <FiActivity className="w-4 h-4" aria-hidden="true" /> },
    { id: "logs", text: label("Nhật ký", "Logs"), icon: <FiFileText className="w-4 h-4" aria-hidden="true" /> },
    { id: "ssl", text: "SSL/TLS", icon: <FiShield className="w-4 h-4" aria-hidden="true" /> },
    { id: "alerts", text: label("Cảnh báo", "Alerts"), icon: <FiBell className="w-4 h-4" aria-hidden="true" /> },
  ];
  const scenarioNames: Record<string, string> = {
    healthy: label("Ổn định", "Healthy"),
    degraded: label("Suy giảm", "Degraded"),
    critical: label("Sự cố nghiêm trọng", "Critical"),
    "partial-data": label("Thiếu một phần dữ liệu", "Partial data"),
    "no-data": label("Chưa có dữ liệu", "No data"),
    "ssl-warning": label("Cảnh báo SSL", "SSL warning"),
  };

  return (
    <div className="system-monitoring min-w-0 space-y-4">
      {/* Đầu trang giám sát */}
      <header className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 space-y-1.5">
          <p className="text-[13px] font-medium app-text-muted">
            {label("Quản trị hệ thống / Giám sát hệ thống", "System Administration / System Monitoring")}
          </p>
          <h1 className="text-2xl sm:text-[28px] font-extrabold leading-tight tracking-tight app-text-main">
            {label("Giám sát hệ thống", "System Monitoring")}
          </h1>
          <p className="text-[13px] app-text-muted">
            {label(
              "Theo dõi trạng thái dịch vụ, hiệu năng, nhật ký tập trung, SSL/TLS và cảnh báo hệ thống.",
              "Monitor service health, HTTP/JVM performance, centralized logs, SSL/TLS certificates and alerts.",
            )}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
            <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${disabled ? "app-border app-text-muted" : overallBadge.cls}`}>
              {!disabled && overallBadge.dot === "bg-emerald-500" ? (
                <FiCheckCircle className="size-4" aria-hidden="true" />
              ) : (
                <span className={`size-2 rounded-full ${disabled ? "bg-slate-400" : overallBadge.dot}`} aria-hidden="true" />
              )}
              <span>{disabled ? label("Giám sát đã tắt", "Monitoring is off") : overallBadge.text}</span>
            </span>
            {scenario && (
              <span className="inline-flex items-center rounded-full bg-blue-500/10 px-2.5 py-1 text-xs font-bold text-blue-700 dark:text-blue-300"
                title={label("Dữ liệu mẫu lưu riêng trên máy chủ. Các thao tác chỉ được mô phỏng.", "Sample data stored separately on the server. All actions are simulated.")}>
                {label("Demo · Dữ liệu mô phỏng", "Demo · Simulated data")}
              </span>
            )}
            {!disabled && lastUpdatedIso && (
              <span role="status" className="whitespace-nowrap text-xs font-medium app-text-muted">
                {label("Cập nhật:", "Updated:")} {formatTimestamp(lastUpdatedIso, locale, "time")}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
          {(control || scenarios.length > 0) && (
          <div className="flex max-w-full flex-wrap items-center gap-2">
          {control && (
            <label className="inline-flex min-h-9.5 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border app-border app-bg-card px-2.5 text-xs font-semibold app-text-main">
              <input
                type="checkbox"
                role="switch"
                className="monitoring-switch cursor-pointer disabled:cursor-default disabled:opacity-50"
                aria-label={label("Bật giám sát hệ thống", "Enable system monitoring")}
                checked={control.enabled}
                disabled={!control.canChange || changing}
                onChange={() => {
                  if (control.enabled) setConfirmPause(true);
                  else void handleToggle(true);
                }}
              />
              {control.enabled ? label("Đang bật", "Enabled") : label("Đã tắt", "Disabled")}
            </label>
          )}
          {scenarios.length > 0 && (
            <select
              value={scenario}
              onChange={(event) => setScenario(event.target.value)}
              aria-label={label("Chế độ dữ liệu", "Data mode")}
              className="min-h-9.5 w-36 max-w-full rounded-lg border app-border app-bg-card px-2.5 text-xs font-semibold app-text-main"
            >
              <option value="">Live</option>
              {scenarios.map((id) => <option key={id} value={id}>Demo · {scenarioNames[id] ?? id}</option>)}
            </select>
          )}
          </div>
          )}
          <div className="flex max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCheckNow()}
            disabled={isCheckingNow || disabled}
            className="inline-flex items-center min-h-9.5 gap-2 px-3.5 text-xs font-semibold rounded-lg border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 app-text-main transition-colors cursor-pointer shadow-xs disabled:opacity-50"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${isCheckingNow ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
            <span>{label("Kiểm tra ngay", "Check Now")}</span>
          </button>

          {grafanaUrl ? (
            <a
              href={grafanaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-9.5 gap-2 px-4 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-xs"
            >
              <span>{label("Mở Grafana", "Open Grafana")}</span>
              <FiExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          ) : !scenario && (
            <span className="inline-flex items-center min-h-9.5 px-3 text-xs font-medium rounded-lg border app-border app-bg-subnav app-text-muted">
              {label("Grafana chưa cấu hình", "Grafana not configured")}
            </span>
          )}
          </div>
        </div>
      </header>

      {disabled && (
        <p role="status" className="rounded-lg border app-border app-bg-card p-4 text-sm app-text-muted">
          {control.pausedAt
            ? label("Đang xem dữ liệu đã lưu đến", "Viewing saved data through") + " " + formatTimestamp(control.pausedAt, locale, "datetime")
            : label("Bạn đang xem dữ liệu đã lưu.", "You are viewing saved data.")}
        </p>
      )}
      {/* Thanh điều hướng sáu tab */}
      <div
        role="tablist"
        aria-label={label("Các mục giám sát hệ thống", "System monitoring sections")}
        className="flex max-w-full overflow-x-auto [scrollbar-width:thin] border-b app-border sm:gap-2"
      >
        {tabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          const issues = disabled ? 0 : (tabIssues[tab.id] ?? 0);
          const issueLabel = tab.id === "logs"
            ? label("Có lỗi trong nhật ký 24 giờ qua", "Log errors in the last 24 hours")
            : label(`${issues} bất thường`, `${issues} issues`);
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`monitoring-tab-${tab.id}`}
              aria-label={tab.text}
              aria-describedby={issues > 0 ? `monitoring-issues-${tab.id}` : undefined}
              aria-controls={`monitoring-panel-${tab.id}`}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setNavigation(tab.id)}
              onKeyDown={(e) => {
                if (
                  e.key !== "ArrowRight" &&
                  e.key !== "ArrowLeft" &&
                  e.key !== "Home" &&
                  e.key !== "End"
                ) {
                  return;
                }
                e.preventDefault();
                const next =
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? tabs.length - 1
                      : (index + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
                setNavigation(tabs[next].id);
                tabRefs.current[next]?.focus();
              }}
              className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border-b-2 px-3 text-sm font-bold whitespace-nowrap transition-colors cursor-pointer [&>svg]:size-4 [&>svg]:shrink-0 sm:px-4 xl:px-5 ${
                isActive
                  ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
                  : "border-transparent app-text-main hover:text-blue-600 dark:hover:text-blue-400"
              }`}
            >
              {tab.icon}
              <span>{tab.text}</span>
              {issues > 0 && (
                tab.id === "logs" ? (
                  <span id="monitoring-issues-logs" role="img" aria-label={issueLabel} title={issueLabel}
                    className="size-2.5 shrink-0 rounded-full bg-rose-600" />
                ) : (
                  <span id={`monitoring-issues-${tab.id}`} aria-label={issueLabel} title={issueLabel}
                    className="inline-grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-rose-600 px-1 text-[10px] leading-none font-bold tabular-nums text-white">
                    {issues > 99 ? "99+" : issues}
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>

      {/* Nội dung tab đang mở */}
      <div
        role="tabpanel"
        id={`monitoring-panel-${activeTab}`}
        aria-labelledby={`monitoring-tab-${activeTab}`}
        className="monitoring-panel admin-tab-panel-transition min-w-0"
      >
        {activeTab === "overview" && (
          <OverviewTab
            overview={overviewEnv}
            loading={overviewLoading}
            error={overviewError}
            onRetry={() => void loadOverview()}
            refreshKey={viewRefreshKey}
            grafanaUrl={grafanaUrl}
            onNavigateTab={(tab, opts) => setNavigation(tab, opts)}
          />
        )}
        {activeTab === "services" && (
          <>
          {restart && !scenario && (
            <p role="status" className="mb-3 rounded-lg border app-border app-bg-card px-3 py-2 text-sm app-text-main">
              <strong>{restart.serviceId}</strong> · <span>{({
                QUEUED: label("Đang chờ runner nhận lệnh", "Queued for the runner"),
                RUNNING: label("Đang thực hiện lệnh", "Running the service action"),
                SUCCEEDED: completedLabels[restart.action ?? "restart"],
                FAILED: restart.code === "RESTART_CONTAINER_NOT_FOUND"
                  ? label("Không tìm thấy container của dịch vụ trong Compose.", "The service container was not found in Compose.")
                  : label("Lệnh điều khiển dịch vụ thất bại.", "The service action failed."),
                EXPIRED: label("Yêu cầu đã hết hạn", "Request expired"),
              })[restart.status]}</span>
            </p>
          )}
          <ServicesTab
            refreshKey={viewRefreshKey}
            initialServiceId={selectedService}
            grafanaUrl={grafanaUrl}
            canRestart={(id) => !disabled && !scenario && !submittingRestart && !restartPending
              && control?.restart.available === true && control.restart.serviceIds.includes(id)}
            supportsRestart={(id) => !disabled && !scenario && Boolean(
              control?.restart.supportedServiceIds?.includes(id) || control?.restart.serviceIds.includes(id),
            )}
            restartInProgress={submittingRestart || restartPending}
            onRestart={(serviceId) => setRestartTarget({ serviceId, action: "restart" })}
            power={!disabled && !scenario && control?.power ? {
              ...control.power,
              onStop: (serviceId) => setRestartTarget({ serviceId, action: "stop" }),
            } : undefined}
            onNavigateTab={(tab, opts) => setNavigation(tab, opts)}
          />
          </>
        )}
        {activeTab === "performance" && (
          <PerformanceTab
            refreshKey={viewRefreshKey}
            initialServiceId={selectedService}
            servicesCatalog={servicesCatalog}
          />
        )}
        {activeTab === "logs" && (
          <LogsTab
            demoMode={Boolean(scenario)}
            monitoringPaused={disabled}
            refreshKey={viewRefreshKey}
            initialServiceId={selectedService}
            initialSource={logSource}
            initialCorrelationId={correlationId}
            servicesCatalog={servicesCatalog}
            grafanaUrl={grafanaUrl}
          />
        )}
        {activeTab === "ssl" && <SslTab refreshKey={viewRefreshKey} onCertificateStatus={updateCertificateStatus} readOnly={disabled} />}
        {activeTab === "alerts" && (
          <AlertsTab refreshKey={viewRefreshKey} servicesCatalog={servicesCatalog} demoMode={Boolean(scenario)} readOnly={disabled} />
        )}
      </div>
      {confirmPause && (
        <AdminConfirmModal
          title={label("Tắt giám sát hệ thống?", "Turn off system monitoring?")}
          subtitle={label(
            "Admin sẽ ngừng cập nhật dữ liệu mới. Bạn vẫn có thể xem kết quả đã lưu trong cả sáu tab.",
            "Admin will stop live updates. You can still view saved results in all six tabs.",
          )}
          confirmText={label("Tắt giám sát", "Turn off monitoring")}
          cancelText={label("Hủy", "Cancel")}
          onClose={() => setConfirmPause(false)}
          onConfirm={() => void handleToggle(false)}
          confirmDisabled={control?.enabled !== true || !control.canChange}
          pending={changing}
        />
      )}
      {restartTarget && !disabled && !scenario && (
        <AdminConfirmModal
          title={`${actionLabels[restartTarget.action]} ${restartTarget.serviceId}?`}
          subtitle={restartTarget.action === "stop"
            ? label("Các tác vụ sử dụng dịch vụ này có thể bị gián đoạn cho đến khi bật lại.", "Tasks using this service may be interrupted until it is started again.")
            : label("Dịch vụ có thể gián đoạn trong thời gian ngắn.", "The service may be unavailable briefly.")}
          confirmText={actionLabels[restartTarget.action]}
          cancelText={label("Hủy bỏ", "Cancel")}
          onClose={() => setRestartTarget(null)}
          onConfirm={() => void handleServiceAction()}
          pending={submittingRestart}
        />
      )}
    </div>
  );
}

export default SystemHealth;
