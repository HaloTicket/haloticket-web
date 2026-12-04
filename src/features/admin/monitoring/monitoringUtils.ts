import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { CONFIG, sanitizeHttpUrl } from "@/config";
import type { AlertSignal, MonitoringSourceStatus } from "@/types/monitoring";

export type MonitoringLabelFn = (vi: string, en: string) => string;

/** Trả về hàm chọn nhãn theo ngôn ngữ hiện tại và mã locale tương ứng. */
export function useMonitoringLabel(): { label: MonitoringLabelFn; locale: string } {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language.startsWith("en");
  const label = useCallback(
    (vi: string, en: string) => t(vi, { defaultValue: isEn ? en : vi }),
    [t, isEn],
  );
  return { label, locale: isEn ? "en-US" : "vi-VN" };
}

/** Định dạng độ trễ ms; không bao giờ thay null/NaN bằng 0. */
export function formatMs(value: number | null | undefined, emptyLabel: string): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return emptyLabel;
  return `${Math.round(value)} ms`;
}

/** Định dạng phần trăm; không bao giờ thay null/NaN bằng 0. */
export function formatPercent(
  value: number | null | undefined,
  emptyLabel: string,
  digits = 1,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return emptyLabel;
  return `${value.toFixed(digits)}%`;
}

/** Định dạng dung lượng byte sang KB/MB/GB. */
export function formatBytes(bytes: number | null | undefined, emptyLabel: string): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return emptyLabel;
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${Math.round(mb)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

/** Định dạng thời gian chạy (giây) thành chuỗi dễ đọc. */
export function formatUptimeSeconds(seconds: number | null | undefined, emptyLabel: string): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return emptyLabel;
  const totalMins = Math.floor(seconds / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return `${hours}h ${mins}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h`;
}

/** Định dạng mốc ISO UTC theo locale hiện tại; trả về `emptyLabel` nếu thiếu hoặc không hợp lệ. */
export function formatTimestamp(
  iso: string | null | undefined,
  locale: string,
  mode: "time" | "datetime" | "date" = "time",
  emptyLabel = "—",
): string {
  if (!iso) return emptyLabel;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (mode === "time") {
    return date.toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }
  if (mode === "date") {
    return date.toLocaleDateString(locale);
  }
  return date.toLocaleString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Chuyển phân số độ phủ [0, 1] thành chuỗi phần trăm. */
export function formatCoveragePct(coverage: number | null | undefined): string | null {
  if (typeof coverage !== "number" || !Number.isFinite(coverage)) return null;
  return `${Math.round(Math.min(1, Math.max(0, coverage)) * 100)}%`;
}

/** Lấy URL Grafana hợp lệ cho trình duyệt, ưu tiên phản hồi API rồi tới biến môi trường độc lập. */
export function resolveGrafanaUrl(apiGrafanaUrl?: string | null): string | null {
  return sanitizeHttpUrl(apiGrafanaUrl) ?? CONFIG.GRAFANA_URL;
}

/** Tạo URL Grafana Explore an toàn từ URL gốc của Grafana. */
export function buildGrafanaExploreUrl(baseUrl: string | null): string | null {
  const safeBase = sanitizeHttpUrl(baseUrl);
  if (!safeBase) return null;
  try {
    return new URL("explore", safeBase.endsWith("/") ? safeBase : `${safeBase}/`).toString();
  } catch {
    return null;
  }
}

const LOG_MASK_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, "[token]"],
  [/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [token]"],
  [
    /\b(token|access_token|refresh_token|password|passwd|secret|api[_-]?key|authorization)(\s*[=:]\s*)[^\s&,;"']+/gi,
    "$1$2[hidden]",
  ],
];

/** Lớp bảo vệ bổ sung phía trình duyệt: che token, Authorization header và secret trước khi hiển thị log. */
export function maskSensitiveLogText(value: string): string {
  let out = value;
  for (const [pattern, replacement] of LOG_MASK_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

const NON_JVM_KINDS = new Set(["database", "cache", "broker", "observability", "identity", "infrastructure"]);
const NON_JVM_SERVICES = new Set([
  "ai-assistant-service",
  "postgres",
  "mongodb",
  "redis",
  "kafka",
  "keycloak",
  "prometheus",
  "loki",
  "grafana",
  "alloy",
  "blackbox-exporter",
]);

/** Chỉ true cho dịch vụ JVM (Spring Boot); FastAPI và hạ tầng ngoài JVM trả về false. */
export function isJvmService(serviceId?: string | null, kind?: string | null): boolean {
  if (serviceId && NON_JVM_SERVICES.has(serviceId.toLowerCase())) return false;
  if (kind && NON_JVM_KINDS.has(kind.toLowerCase())) return false;
  return true;
}

export const ALERT_SIGNAL_OPTIONS: ReadonlyArray<{
  value: AlertSignal;
  vi: string;
  en: string;
  unit: string;
}> = [
  { value: "CPU_HIGH", vi: "CPU cao (%)", en: "High CPU (%)", unit: "%" },
  { value: "MEMORY_HIGH", vi: "RAM cao (%)", en: "High Memory (%)", unit: "%" },
  { value: "ERROR_RATE_HIGH", vi: "Tỷ lệ lỗi HTTP 5xx (%)", en: "High HTTP 5xx rate (%)", unit: "%" },
  { value: "P95_LATENCY_HIGH", vi: "Độ trễ P95 cao (ms)", en: "High P95 latency (ms)", unit: "ms" },
  { value: "SERVICE_DOWN", vi: "Dịch vụ ngừng hoạt động", en: "Service down", unit: "" },
  { value: "SSL_EXPIRY", vi: "Chứng chỉ SSL sắp hết hạn (ngày)", en: "SSL expiring soon (days)", unit: "d" },
  { value: "KAFKA_LAG", vi: "Độ trễ Kafka consumer lag", en: "Kafka consumer lag", unit: "msgs" },
  { value: "DB_POOL", vi: "Kết nối Database pool", en: "Database pool saturation", unit: "%" },
  { value: "LOG_ERROR_SPIKE", vi: "Log ERROR tăng đột biến", en: "Log ERROR spike", unit: "logs" },
  { value: "DATASOURCE_DOWN", vi: "Mất kết nối nguồn dữ liệu", en: "Datasource disconnected", unit: "" },
];

export function serviceKindLabel(kind: string, label: MonitoringLabelFn): string {
  switch (kind.toLowerCase()) {
    case "service":
      return label("Microservice", "Microservice");
    case "gateway":
      return label("Gateway", "Gateway");
    case "discovery":
      return label("Discovery", "Discovery");
    case "database":
      return label("Cơ sở dữ liệu", "Database");
    case "cache":
      return label("Bộ nhớ đệm", "Cache");
    case "broker":
      return label("Message Broker", "Message Broker");
    case "identity":
      return label("Xác thực", "Authentication");
    case "observability":
      return label("Observability", "Observability");
    default:
      return kind;
  }
}

export function sourceStatusBadge(
  status: MonitoringSourceStatus | string,
  label: MonitoringLabelFn,
): { text: string; className: string } {
  switch (status) {
    case "CONNECTED":
      return {
        text: label("Đã kết nối", "Connected"),
        className:
          "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      };
    case "PARTIAL_DATA":
      return {
        text: label("Dữ liệu một phần", "Partial data"),
        className:
          "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      };
    case "STALE_DATA":
      return {
        text: label("Dữ liệu cũ", "Stale data"),
        className:
          "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      };
    case "STARTING":
      return {
        text: label("Đang khởi động", "Starting"),
        className:
          "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
      };
    case "NO_DATA":
      return {
        text: label("Chưa có dữ liệu", "No data"),
        className:
          "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
      };
    case "NOT_CONFIGURED":
      return {
        text: label("Chưa cấu hình", "Not configured"),
        className:
          "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
      };
    case "DISCONNECTED":
    default:
      return {
        text: label("Mất kết nối", "Disconnected"),
        className:
          "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
      };
  }
}
