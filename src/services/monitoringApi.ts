import axiosClient from "./axiosClient";
import type {
  AlertChannelInput,
  AlertChannelRow,
  AlertDeliveryRow,
  AlertRuleInput,
  AlertRuleRow,
  LogStatisticsData,
  LogsPageData,
  LogsQueryParams,
  MonitoredServiceRow,
  MonitoringAlertRow,
  MonitoringEnvelope,
  MonitoringOverviewData,
  MonitoringSourceStatus,
  ObservabilityComponentRow,
  PerformanceData,
  PerformanceRange,
  SlowEndpointRow,
  SslCertificateRow,
  UptimeRange,
  UptimeSeriesData,
} from "@/types/monitoring";

const BASE = "/admin/monitoring";

const VALID_STATUSES: ReadonlySet<MonitoringSourceStatus> = new Set([
  "CONNECTED",
  "DISCONNECTED",
  "NOT_CONFIGURED",
  "STARTING",
  "NO_DATA",
  "PARTIAL_DATA",
  "STALE_DATA",
]);

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export type MonitoringErrorKind =
  | "unauthorized"
  | "forbidden"
  | "domain_not_allowed"
  | "rate_limited"
  | "invalid_input"
  | "unavailable"
  | "network"
  | "unknown";

export interface MonitoringErrorInfo {
  kind: MonitoringErrorKind;
  status?: number;
  code?: string;
  retryable: boolean;
}

/** Trả về `true` nếu lỗi xuất phát từ việc hủy request qua AbortController. */
export function isAbortError(err: unknown): boolean {
  if (!isDict(err)) return false;
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
}

/** Phân tích lỗi API giám sát theo mã HTTP và mã lỗi chuẩn (`DOMAIN_NOT_ALLOWED`, 401, 403, 429, 5xx). */
export function resolveMonitoringError(err: unknown): MonitoringErrorInfo {
  const e = isDict(err) ? err : {};
  const response = isDict(e.response) ? e.response : undefined;
  const status = response && typeof response.status === "number" ? response.status : undefined;
  const data = response && isDict(response.data) ? response.data : undefined;
  const detail = data && isDict(data.detail) ? data.detail : undefined;

  const code = [data?.code, data?.errorCode, detail?.code].find(
    (c): c is string => typeof c === "string" && c.trim().length > 0,
  );

  if (code === "DOMAIN_NOT_ALLOWED") {
    return { kind: "domain_not_allowed", status, code, retryable: false };
  }
  if (status === 401) {
    return { kind: "unauthorized", status, code, retryable: false };
  }
  if (status === 403) {
    return { kind: "forbidden", status, code, retryable: false };
  }
  if (status === 429) {
    return { kind: "rate_limited", status, code, retryable: true };
  }
  if (status === 400 || status === 422) {
    return { kind: "invalid_input", status, code, retryable: false };
  }
  if (status !== undefined && status >= 500) {
    return { kind: "unavailable", status, code, retryable: true };
  }
  if (!response) {
    return { kind: "network", code, retryable: true };
  }
  return { kind: "unknown", status, code, retryable: true };
}

/** Kiểm tra và chuẩn hóa phong bì dữ liệu `/api/admin/monitoring`; không tự tạo số liệu giả. */
export function assertEnvelope<T>(raw: unknown): MonitoringEnvelope<T> {
  if (!isDict(raw) || !("data" in raw)) {
    throw new Error("Invalid monitoring envelope response");
  }
  const rawStatus = typeof raw.status === "string" ? raw.status : "DISCONNECTED";
  const status: MonitoringSourceStatus = VALID_STATUSES.has(rawStatus as MonitoringSourceStatus)
    ? (rawStatus as MonitoringSourceStatus)
    : "DISCONNECTED";

  const dataCoverage =
    typeof raw.dataCoverage === "number" && Number.isFinite(raw.dataCoverage)
      ? Math.min(1, Math.max(0, raw.dataCoverage))
      : null;

  return {
    data: (raw.data ?? null) as T | null,
    source: typeof raw.source === "string" ? raw.source : "",
    status,
    collectedAt: typeof raw.collectedAt === "string" ? raw.collectedAt : null,
    lastSuccessfulAt: typeof raw.lastSuccessfulAt === "string" ? raw.lastSuccessfulAt : null,
    isStale: raw.isStale === true || status === "STALE_DATA",
    dataCoverage,
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings.filter((w): w is string => typeof w === "string" && w.length > 0)
      : [],
    errorCode: typeof raw.errorCode === "string" ? raw.errorCode : null,
  };
}

function cleanLogParams(params: LogsQueryParams): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (params.serviceId && params.serviceId !== "ALL") out.serviceId = params.serviceId;
  if (params.level && params.level !== "ALL") out.level = params.level;
  if (params.query && params.query.trim()) out.query = params.query.trim();
  if (params.correlationId && params.correlationId.trim()) out.correlationId = params.correlationId.trim();
  if (params.requestId && params.requestId.trim()) out.requestId = params.requestId.trim();
  if (typeof params.httpStatus === "number" && Number.isFinite(params.httpStatus)) {
    out.httpStatus = params.httpStatus;
  }
  if (params.source && params.source !== "ALL") out.source = params.source;
  if (params.range) out.range = params.range;
  if (params.start) out.start = params.start;
  if (params.end) out.end = params.end;
  if (typeof params.limit === "number" && Number.isFinite(params.limit)) out.limit = params.limit;
  if (params.cursor) out.cursor = params.cursor;
  return out;
}

export const monitoringIssuesChanged = "monitoring-issues-changed";

export interface MonitoringControl {
  enabled: boolean;
  canChange: boolean;
  pausedAt?: string;
  restart: { available: boolean; serviceIds: string[]; supportedServiceIds?: string[] };
  power?: { serviceIds: string[]; supportedServiceIds: string[] };
}

export type MonitoringPowerAction = "start" | "stop";
export type MonitoringServiceAction = MonitoringPowerAction | "restart";

export interface MonitoringRestart {
  id: string;
  serviceId: string;
  action?: MonitoringServiceAction;
  code?: string | null;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "EXPIRED";
}

export function createMonitoringApi(demoScenario?: string) {
  const apiPath = (path: string) => demoScenario
    ? BASE + path + "?demoScenario=" + encodeURIComponent(demoScenario)
    : BASE + path;

  return {
    getDemoAvailability: async (signal?: AbortSignal): Promise<{ enabled: boolean; scenarios: string[] }> =>
      await axiosClient.get(BASE + "/demo-availability", { signal }),

    getControl: (signal?: AbortSignal): Promise<MonitoringControl> =>
      axiosClient.get(BASE + "/control", { signal }),

    setEnabled: (enabled: boolean): Promise<MonitoringControl> =>
      axiosClient.put(BASE + "/control", { enabled }),

    getIssueCount: (signal?: AbortSignal): Promise<{ count: number }> =>
      axiosClient.get(BASE + "/issue-count", { signal }),

    refresh: (): Promise<{ refreshed: boolean }> => axiosClient.post(BASE + "/refresh"),

    restartService: (serviceId: string): Promise<MonitoringRestart> =>
      axiosClient.post(apiPath(`/services/${encodeURIComponent(serviceId)}/restart`), { confirmed: true }),

    setServicePower: (serviceId: string, action: MonitoringPowerAction): Promise<MonitoringRestart> =>
      axiosClient.post(apiPath(`/services/${encodeURIComponent(serviceId)}/${action}`), { confirmed: true }),

    getRestart: (requestId: string, signal?: AbortSignal): Promise<MonitoringRestart> =>
      axiosClient.get(BASE + `/restart-requests/${encodeURIComponent(requestId)}`, { signal }),

    getOverview: async (signal?: AbortSignal): Promise<MonitoringEnvelope<MonitoringOverviewData>> => {
      const raw = await axiosClient.get(apiPath(`/overview`), { signal });
      return assertEnvelope<MonitoringOverviewData>(raw);
    },

    getObservability: async (signal?: AbortSignal): Promise<MonitoringEnvelope<ObservabilityComponentRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/observability`), { signal });
      return assertEnvelope<ObservabilityComponentRow[]>(raw);
    },

    getUptime: async (range: UptimeRange, signal?: AbortSignal): Promise<MonitoringEnvelope<UptimeSeriesData>> => {
      const raw = await axiosClient.get(apiPath(`/uptime`), { params: { range }, signal });
      return assertEnvelope<UptimeSeriesData>(raw);
    },

    getServices: async (signal?: AbortSignal): Promise<MonitoringEnvelope<MonitoredServiceRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/services`), { signal });
      return assertEnvelope<MonitoredServiceRow[]>(raw);
    },

    getService: async (serviceId: string, signal?: AbortSignal): Promise<MonitoringEnvelope<MonitoredServiceRow>> => {
      const raw = await axiosClient.get(apiPath(`/services/${encodeURIComponent(serviceId)}`), { signal });
      return assertEnvelope<MonitoredServiceRow>(raw);
    },

    getServiceMetrics: async (
      serviceId: string,
      range: PerformanceRange,
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<PerformanceData>> => {
      const raw = await axiosClient.get(apiPath(`/services/${encodeURIComponent(serviceId)}/metrics`), {
        params: { range },
        signal,
      });
      return assertEnvelope<PerformanceData>(raw);
    },

    getServiceHistory: async (
      serviceId: string,
      range: UptimeRange,
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<UptimeSeriesData>> => {
      const raw = await axiosClient.get(apiPath(`/services/${encodeURIComponent(serviceId)}/history`), {
        params: { range },
        signal,
      });
      return assertEnvelope<UptimeSeriesData>(raw);
    },

    getPerformance: async (
      params: { serviceId?: string; range: PerformanceRange; start?: string; end?: string },
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<PerformanceData>> => {
      const query: Record<string, string> = { range: params.range };
      if (params.serviceId && params.serviceId !== "ALL") query.serviceId = params.serviceId;
      if (params.start) query.start = params.start;
      if (params.end) query.end = params.end;
      const raw = await axiosClient.get(apiPath(`/performance`), { params: query, signal });
      return assertEnvelope<PerformanceData>(raw);
    },

    getEndpoints: async (
      params: { serviceId?: string; range: PerformanceRange },
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<SlowEndpointRow[]>> => {
      const query: Record<string, string> = { range: params.range };
      if (params.serviceId && params.serviceId !== "ALL") query.serviceId = params.serviceId;
      const raw = await axiosClient.get(apiPath(`/endpoints`), { params: query, signal });
      return assertEnvelope<SlowEndpointRow[]>(raw);
    },

    getLogs: async (params: LogsQueryParams, signal?: AbortSignal): Promise<MonitoringEnvelope<LogsPageData>> => {
      const raw = await axiosClient.get(apiPath(`/logs`), { params: cleanLogParams(params), signal });
      return assertEnvelope<LogsPageData>(raw);
    },

    getLogStatistics: async (
      params: { serviceId?: string; range?: string; source?: string },
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<LogStatisticsData>> => {
      const query: Record<string, string> = {};
      if (params.serviceId && params.serviceId !== "ALL") query.serviceId = params.serviceId;
      if (params.range) query.range = params.range;
      if (params.source && params.source !== "ALL") query.source = params.source;
      const raw = await axiosClient.get(apiPath(`/logs/statistics`), { params: query, signal });
      return assertEnvelope<LogStatisticsData>(raw);
    },

    getCorrelatedLogs: async (
      correlationId: string,
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<LogsPageData>> => {
      const raw = await axiosClient.get(apiPath(`/logs/correlation/${encodeURIComponent(correlationId)}`), { signal });
      return assertEnvelope<LogsPageData>(raw);
    },

    exportLogsCsv: async (params: LogsQueryParams, signal?: AbortSignal): Promise<Blob> => {
      const raw = (await axiosClient.get(apiPath(`/logs/export`), {
        params: cleanLogParams(params),
        responseType: "blob",
        signal,
      })) as unknown;
      if (raw instanceof Blob) return raw;
      if (typeof raw === "string") return new Blob([raw], { type: "text/csv;charset=utf-8;" });
      throw new Error("Invalid CSV export response");
    },

    getSslCertificates: async (signal?: AbortSignal): Promise<MonitoringEnvelope<SslCertificateRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/ssl`), { signal });
      return assertEnvelope<SslCertificateRow[]>(raw);
    },

    getSslHistory: async (signal?: AbortSignal): Promise<MonitoringEnvelope<SslCertificateRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/ssl/history`), { signal });
      return assertEnvelope<SslCertificateRow[]>(raw);
    },

    checkSslDomain: async (
      domain: string,
      signal?: AbortSignal,
    ): Promise<MonitoringEnvelope<SslCertificateRow>> => {
      const raw = await axiosClient.post(apiPath(`/ssl/check`), { domain: domain.trim() }, { signal });
      return assertEnvelope<SslCertificateRow>(raw);
    },

    getAlerts: async (signal?: AbortSignal): Promise<MonitoringEnvelope<MonitoringAlertRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/alerts`), { signal });
      return assertEnvelope<MonitoringAlertRow[]>(raw);
    },

    getAlertsHistory: async (signal?: AbortSignal): Promise<MonitoringEnvelope<MonitoringAlertRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/alerts/history`), { signal });
      return assertEnvelope<MonitoringAlertRow[]>(raw);
    },

    acknowledgeAlert: async (id: string): Promise<MonitoringEnvelope<MonitoringAlertRow>> => {
      const raw = await axiosClient.post(apiPath(`/alerts/${encodeURIComponent(id)}/acknowledge`), {});
      return assertEnvelope<MonitoringAlertRow>(raw);
    },

    getAlertRules: async (signal?: AbortSignal): Promise<MonitoringEnvelope<AlertRuleRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/alert-rules`), { signal });
      return assertEnvelope<AlertRuleRow[]>(raw);
    },

    createAlertRule: async (input: AlertRuleInput): Promise<MonitoringEnvelope<AlertRuleRow>> => {
      const raw = await axiosClient.post(apiPath(`/alert-rules`), input);
      return assertEnvelope<AlertRuleRow>(raw);
    },

    updateAlertRule: async (id: string, input: AlertRuleInput): Promise<MonitoringEnvelope<AlertRuleRow>> => {
      const raw = await axiosClient.put(apiPath(`/alert-rules/${encodeURIComponent(id)}`), input);
      return assertEnvelope<AlertRuleRow>(raw);
    },

    deleteAlertRule: async (id: string): Promise<void> => {
      await axiosClient.delete(apiPath(`/alert-rules/${encodeURIComponent(id)}`));
    },

    getAlertChannels: async (signal?: AbortSignal): Promise<MonitoringEnvelope<AlertChannelRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/alert-channels`), { signal });
      return assertEnvelope<AlertChannelRow[]>(raw);
    },

    updateAlertChannels: async (
      channels: AlertChannelInput[],
    ): Promise<MonitoringEnvelope<AlertChannelRow[]>> => {
      const raw = await axiosClient.put(apiPath(`/alert-channels`), { channels });
      return assertEnvelope<AlertChannelRow[]>(raw);
    },

    testAlertChannel: async (channelId: string): Promise<MonitoringEnvelope<AlertDeliveryRow>> => {
      const raw = await axiosClient.post(apiPath(`/alert-channels/test`), { channelId });
      return assertEnvelope<AlertDeliveryRow>(raw);
    },

    getAlertDeliveries: async (signal?: AbortSignal): Promise<MonitoringEnvelope<AlertDeliveryRow[]>> => {
      const raw = await axiosClient.get(apiPath(`/alert-deliveries`), { signal });
      return assertEnvelope<AlertDeliveryRow[]>(raw);
    },
  };
}

export const monitoringApi = createMonitoringApi();
