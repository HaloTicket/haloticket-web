import { useId } from "react";
import { FiAlertTriangle, FiExternalLink, FiInfo, FiRefreshCw, FiShieldOff } from "react-icons/fi";
import type { MonitoringErrorInfo } from "@/services/monitoringApi";
import type { MonitoringEnvelope } from "@/types/monitoring";
import { formatCoveragePct, formatTimestamp, useMonitoringLabel } from "./monitoringUtils";

interface MonitoringStatusBannerProps {
  error?: MonitoringErrorInfo | null;
  envelope?: MonitoringEnvelope<unknown> | null;
  onRetry?: () => void;
  grafanaUrl?: string | null;
}

/** Hiển thị lỗi phân quyền, mất kết nối, dữ liệu cũ, dữ liệu thiếu hoặc nguồn chưa được cấu hình. */
export function MonitoringStatusBanner({
  error,
  envelope,
  onRetry,
  grafanaUrl,
}: MonitoringStatusBannerProps) {
  const { label, locale } = useMonitoringLabel();

  if (error) {
    if (error.kind === "forbidden" || error.kind === "unauthorized") {
      return (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <FiShieldOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {error.kind === "unauthorized"
                  ? label("Phiên đăng nhập đã hết hạn hoặc chưa xác thực.", "Session expired or unauthenticated.")
                  : label("Bạn không có quyền truy cập dữ liệu giám sát này.", "You do not have permission to access this monitoring data.")}
              </p>
              <p className="opacity-85 mt-0.5">
                {label("Vui lòng kiểm tra quyền quản trị tại Backend / Keycloak.", "Please verify administrator permissions in Backend / Keycloak.")}
              </p>
            </div>
          </div>
        </div>
      );
    }

    const message =
      error.kind === "rate_limited"
        ? label("Tần suất truy vấn đang bị giới hạn. Vui lòng thử lại sau ít phút.", "Rate limit exceeded. Please try again shortly.")
        : error.kind === "invalid_input" && error.code === "INVALID_METRIC_RANGE"
          ? label(
              "Khoảng thời gian tùy chỉnh không hợp lệ (hỗ trợ từ 1 phút đến 30 ngày).",
              "Invalid custom time range (must be between 1 minute and 30 days).",
            )
          : label("Không thể kết nối tới API giám sát qua Gateway.", "Could not connect to monitoring API via Gateway.");

    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
      >
        <div className="flex items-start gap-2.5">
          <FiAlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold">{message}</p>
            {grafanaUrl && (
              <p className="opacity-90 mt-0.5">
                {label(
                  "Nếu Gateway hoặc AI Assistant đang ngừng, bạn vẫn có thể mở Grafana độc lập để theo dõi.",
                  "If Gateway or AI Assistant is down, you can still open Grafana independently.",
                )}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {grafanaUrl && (
            <a
              href={grafanaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 dark:border-rose-800 bg-white/80 dark:bg-slate-900/60 px-3 py-1.5 font-semibold hover:bg-white dark:hover:bg-slate-900"
            >
              <span>{label("Mở Grafana", "Open Grafana")}</span>
              <FiExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
          {onRetry && error.retryable && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 dark:border-rose-800 px-3 py-1.5 font-bold hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
            >
              <FiRefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label("Thử lại", "Retry")}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!envelope) return null;

  const { status, isStale, lastSuccessfulAt, dataCoverage, warnings } = envelope;
  if (status === "CONNECTED" && !isStale && warnings.length === 0) return null;

  const isDisconnected = status === "DISCONNECTED";
  const isNotConfigured = status === "NOT_CONFIGURED";
  const coveragePct = formatCoveragePct(dataCoverage);

  let title = "";
  if (isDisconnected) {
    title = label("Mất kết nối tới nguồn dữ liệu giám sát.", "Disconnected from monitoring datasource.");
  } else if (isStale || status === "STALE_DATA") {
    title = lastSuccessfulAt
      ? label(
          `Dữ liệu chưa được cập nhật (lần thành công cuối: ${formatTimestamp(lastSuccessfulAt, locale, "datetime")}).`,
          `Data is stale (last successful at ${formatTimestamp(lastSuccessfulAt, locale, "datetime")}).`,
        )
      : label("Dữ liệu chưa được cập nhật mới nhất.", "Monitoring data may be stale.");
  } else if (status === "PARTIAL_DATA") {
    title = coveragePct
      ? label(`Dữ liệu một phần (độ phủ ${coveragePct}).`, `Partial data available (coverage ${coveragePct}).`)
      : label("Một số nguồn dữ liệu giám sát hiện chưa phản hồi.", "Some monitoring sources are currently unavailable.");
  } else if (isNotConfigured) {
    title = label("Nguồn dữ liệu giám sát chưa được cấu hình.", "Monitoring datasource is not configured.");
  } else if (status === "STARTING") {
    title = label("Hệ thống giám sát đang khởi động.", "Monitoring stack is starting up.");
  } else if (status === "NO_DATA") {
    title = label("Chưa đủ dữ liệu lịch sử thực tế từ nguồn thu thập.", "Not enough historical data collected yet.");
  } else if (warnings.length > 0) {
    title = label("Có cảnh báo từ nguồn dữ liệu giám sát.", "Monitoring source reported warnings.");
  }

  if (!title) return null;

  const tone = isDisconnected
    ? "border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
    : status === "NO_DATA" || isNotConfigured
      ? "app-border app-bg-subnav app-text-main"
      : "border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200";

  return (
    <div role={isDisconnected ? "alert" : "status"} className={`rounded-lg border px-4 py-2.5 text-xs ${tone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2">
          {isDisconnected || isStale || status === "PARTIAL_DATA" ? (
            <FiAlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <FiInfo className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div>
            <p className="font-semibold">{title}</p>
            {warnings.length > 0 && (
              <p className="opacity-80 mt-0.5 font-mono text-[11px]">{warnings.join(" · ")}</p>
            )}
          </div>
        </div>
        {onRetry && (isDisconnected || isStale || status === "PARTIAL_DATA") && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <FiRefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>{label("Thử lại", "Retry")}</span>
          </button>
        )}
      </div>
    </div>
  );
}

interface MonitoringSparklineProps {
  values: Array<number | null | undefined>;
  stroke: string;
  ariaLabel?: string;
}

/** Vẽ sparkline SVG từ chuỗi số thật; trả về `null` nếu có dưới 2 điểm dữ liệu hợp lệ. */
export function MonitoringSparkline({ values, stroke, ariaLabel }: MonitoringSparklineProps) {
  const gradId = useId();
  const clean = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (clean.length < 2) return null;

  const width = 96;
  const height = 28;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;

  const coords = clean.map((val, idx) => {
    const x = (idx / (clean.length - 1)) * width;
    const y = height - 4 - ((val - min) / span) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePoints = coords.join(" ");
  const areaPath = `M0,${height} L${coords.join(" L")} L${width},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="monitoring-sparkline w-16 2xl:w-24 h-7 shrink-0 overflow-visible"
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.25" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
}
