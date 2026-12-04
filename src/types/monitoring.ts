/** Trạng thái nguồn dữ liệu giám sát theo hợp đồng API `/api/admin/monitoring`. */
export type MonitoringSourceStatus =
  | "CONNECTED"
  | "DISCONNECTED"
  | "NOT_CONFIGURED"
  | "STARTING"
  | "NO_DATA"
  | "PARTIAL_DATA"
  | "STALE_DATA";

/** Phong bì dữ liệu chuẩn cho các endpoint đọc của `/api/admin/monitoring`. */
export interface MonitoringEnvelope<T> {
  data: T | null;
  source: string;
  status: MonitoringSourceStatus;
  collectedAt: string | null;
  lastSuccessfulAt: string | null;
  isStale: boolean;
  dataCoverage: number | null;
  warnings: string[];
  errorCode: string | null;
}

/** Trạng thái từng thành phần trong hạ tầng PLG (Prometheus, Loki, Grafana, Alloy, Blackbox). */
export interface ObservabilityComponentRow {
  id: string;
  name: string;
  status: MonitoringSourceStatus;
  checkedAt: string | null;
}

export type ServiceRuntimeStatus = "UP" | "DOWN" | "DEGRADED" | "UNKNOWN";
export type EurekaRegistrationStatus =
  | "REGISTERED"
  | "NOT_REGISTERED"
  | "NOT_APPLICABLE"
  | "UNKNOWN";
export type ProbeStatus = "UP" | "DOWN" | "UNKNOWN";

/** Một dòng dịch vụ hoặc thành phần hạ tầng trong danh mục giám sát. */
export interface MonitoredServiceRow {
  id: string;
  name: string;
  kind: string;
  status: ServiceRuntimeStatus;
  eurekaStatus: EurekaRegistrationStatus;
  scrapeStatus: ProbeStatus;
  endpointStatus: ProbeStatus;
  port: number | null;
  instance: string | null;
  cpuPct: number | null;
  memoryBytes: number | null;
  memoryMaxBytes?: number | null;
  memorySource?: "PROCESS_RSS" | "JVM_USED" | null;
  latencyMs: number | null;
  uptimeSeconds: number | null;
  updatedAt: string | null;
}

/** Dữ liệu tổng quan cho tab Tổng quan và header giám sát. */
export interface MonitoringOverviewData {
  health: string | null;
  servicesTotal: number | null;
  servicesUp: number | null;
  servicesDown: number | null;
  servicesDegraded: number | null;
  servicesUnknown?: number | null;
  avgLatencyMs: number | null;
  avgCpuPct: number | null;
  uptimePct: number | null;
  historyCoverage30d?: number | null;
  sslValid: number | null;
  errorCount: number | null;
  alertsOpen: number | null;
  services: MonitoredServiceRow[];
  observability: ObservabilityComponentRow[];
  alerts: MonitoringAlertRow[];
  grafanaUrl: string | null;
}

export type UptimeRange = "24h" | "7d" | "30d";

export interface UptimeSeriesPoint {
  timestamp: string;
  uptimePct: number | null;
  latencyMs: number | null;
  cpuPct?: number | null;
}

export interface UptimeSeriesData {
  uptimePct: number | null;
  coverage: number | null;
  series: UptimeSeriesPoint[];
}

export type PerformanceRange = "1h" | "6h" | "24h" | "7d" | "30d";

export interface PerformanceSeriesPoint {
  timestamp: string;
  requestRatePerMinute?: number | null;
  errorRatePct?: number | null;
  avgLatencyMs?: number | null;
  p50LatencyMs?: number | null;
  p95LatencyMs?: number | null;
  p99LatencyMs?: number | null;
  jvmHeapPct?: number | null;
}

export interface JvmMetrics {
  heapUsedBytes: number | null;
  heapMaxBytes: number | null;
  nonHeapUsedBytes: number | null;
  threadCount: number | null;
  gcCount: number | null;
}

export interface SlowEndpointRow {
  serviceId: string;
  method: string;
  endpoint: string;
  requestCount: number | null;
  p95LatencyMs: number | null;
  errorRatePct: number | null;
}

export interface InfrastructureMetrics {
  postgresConnections: number | null;
  dbPoolActive: number | null;
  dbPoolPending: number | null;
  redisMemoryBytes: number | null;
  redisHitRatePct: number | null;
  mongoOperationsPerSecond: number | null;
  kafkaMaxConsumerLag: number | null;
}

export interface PerformanceData {
  requestRatePerMinute: number | null;
  errorRatePct: number | null;
  avgLatencyMs: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  jvmHeapPct: number | null;
  series: PerformanceSeriesPoint[];
  resources: MonitoredServiceRow[];
  jvm: JvmMetrics | null;
  endpoints: SlowEndpointRow[];
  infrastructure?: InfrastructureMetrics | null;
}

export interface MonitoringLogEntry {
  id: string;
  timestamp: string | null;
  service: string | null;
  level: string | null;
  correlationId: string | null;
  requestId: string | null;
  message: string;
  source: string | null;
  endpoint: string | null;
  method: string | null;
  httpStatus: number | null;
  logger: string | null;
  operator: string | null;
  ipAddress: string | null;
  raw: string | Record<string, unknown> | null;
}

export interface LogsPageData {
  entries: MonitoringLogEntry[];
  nextCursor: string | null;
}

export interface LogStatisticsData {
  total: number | null;
  levels: Record<string, number>;
}

export interface LogsQueryParams {
  serviceId?: string;
  level?: string;
  query?: string;
  correlationId?: string;
  requestId?: string;
  httpStatus?: number;
  source?: string;
  range?: string;
  start?: string;
  end?: string;
  limit?: number;
  cursor?: string;
}

export interface SslCertificateRow {
  domain: string;
  status: string;
  issuer: string | null;
  protocol: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  checkedAt: string | null;
}

export interface MonitoringAlertRow {
  id: string;
  name: string;
  serviceId: string | null;
  severity: string;
  status: string;
  message: string | null;
  value: number | string | null;
  startedAt: string | null;
  updatedAt: string | null;
  acknowledgedAt: string | null;
  canAcknowledge?: boolean;
}

export type AlertSignal =
  | "CPU_HIGH"
  | "MEMORY_HIGH"
  | "ERROR_RATE_HIGH"
  | "P95_LATENCY_HIGH"
  | "SERVICE_DOWN"
  | "SSL_EXPIRY"
  | "KAFKA_LAG"
  | "DB_POOL"
  | "LOG_ERROR_SPIKE"
  | "DATASOURCE_DOWN";

export interface AlertRuleRow {
  id: string;
  name: string;
  signal: AlertSignal;
  serviceId: string | null;
  threshold: number;
  durationSeconds: number;
  intervalSeconds: number;
  cooldownSeconds: number;
  severity: string;
  enabled: boolean;
  managed: boolean;
  channelIds: string[];
  datasource?: string | null;
  comparison?: string | null;
}

export type AlertRuleInput = Omit<AlertRuleRow, "id" | "managed" | "datasource" | "comparison">;

export type AlertChannelType = "EMAIL" | "TELEGRAM" | "ZALO";

export interface AlertChannelRow {
  id: string;
  type: AlertChannelType;
  label: string;
  recipients: string[];
  enabled: boolean;
  status: string;
}

export interface AlertChannelInput {
  id: string;
  type: AlertChannelType;
  label: string;
  recipients: string[];
  enabled: boolean;
}

export interface AlertDeliveryRow {
  id: string;
  channelId: string;
  channelType: string;
  status: string;
  message: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type MonitoringTabId =
  | "overview"
  | "services"
  | "performance"
  | "logs"
  | "ssl"
  | "alerts";
