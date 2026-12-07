import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiGlobe,
  FiLink,
  FiLock,
  FiRefreshCw,
  FiShield,
} from "react-icons/fi";
import { toast } from "sonner";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { BlogPagination } from "@/components/blog/management/BlogManagementTable";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type { MonitoringEnvelope, SslCertificateRow } from "@/types/monitoring";
import { MonitoringSparkline, MonitoringStatusBanner } from "./MonitoringStatusBanner";
import { MonitoringTable } from "./MonitoringTable";
import { useMonitoringPagination } from "./useMonitoringPagination";
import { formatTimestamp, useMonitoringLabel } from "./monitoringUtils";

interface SslTabProps {
  refreshKey: number;
  readOnly?: boolean;
  onCertificateStatus?: (result: MonitoringEnvelope<SslCertificateRow[]>) => void;
}

export function SslTab({ refreshKey, onCertificateStatus, readOnly = false }: SslTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [certsEnv, setCertsEnv] = useState<MonitoringEnvelope<SslCertificateRow[]> | null>(null);
  const [historyEnv, setHistoryEnv] = useState<MonitoringEnvelope<SslCertificateRow[]> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MonitoringErrorInfo | null>(null);

  const [domainInput, setDomainInput] = useState("");
  const [checkingDomain, setCheckingDomain] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<MonitoringErrorInfo | null>(null);
  const [lastCheckResult, setLastCheckResult] = useState<SslCertificateRow | null>(null);
  const [showFullHistory, setShowFullHistory] = useState(false);

  const loadSsl = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [certsRes, historyRes] = await Promise.allSettled([
        monitoringApi.getSslCertificates(signal),
        monitoringApi.getSslHistory(signal),
      ]);
      if (signal?.aborted) return;

      if (certsRes.status === "fulfilled") {
        setCertsEnv(certsRes.value);
        onCertificateStatus?.(certsRes.value);
        setError(null);
      } else if (!isAbortError(certsRes.reason)) {
        setCertsEnv(null);
        setError(resolveMonitoringError(certsRes.reason));
      }

      if (historyRes.status === "fulfilled") {
        setHistoryEnv(historyRes.value);
      } else if (!isAbortError(historyRes.reason)) {
        setHistoryEnv(null);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [monitoringApi, onCertificateStatus]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadSsl(controller.signal));
    return () => controller.abort();
  }, [refreshKey, loadSsl]);

  const handleCheckDomain = async (targetDomain: string) => {
    if (readOnly) return;
    const clean = targetDomain
      .trim()
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .split(":")[0]
      .trim();
    if (!clean) {
      toast.error(label("Vui lòng nhập tên miền cần kiểm tra.", "Please enter a domain to check."));
      return;
    }
    setCheckingDomain(clean);
    setCheckError(null);
    setLastCheckResult(null);
    try {
      const res = await monitoringApi.checkSslDomain(clean);
      if (res.data) {
        setLastCheckResult(res.data);
        toast.success(label(`Đã kiểm tra chứng chỉ SSL cho ${res.data.domain}.`, `Checked SSL certificate for ${res.data.domain}.`));
        void loadSsl();
      } else {
        toast.warning(label("Không nhận được dữ liệu chứng chỉ từ máy chủ.", "No certificate data returned by server."));
      }
    } catch (err) {
      const info = resolveMonitoringError(err);
      setCheckError(info);
      if (info.kind === "domain_not_allowed") {
        toast.error(label("Tên miền không nằm trong danh sách được phép kiểm tra.", "Domain is not in the allowed SSL check list."));
      } else {
        toast.error(label("Kiểm tra SSL thất bại.", "SSL check failed."));
      }
    } finally {
      setCheckingDomain(null);
    }
  };

  const certs = useMemo(() => certsEnv?.data ?? [], [certsEnv?.data]);
  const history = useMemo(() => historyEnv?.data ?? [], [historyEnv?.data]);
  const { rows: visibleCerts, ...pagination } = useMonitoringPagination(certs);
  const certificatesLabel = label("Trạng thái chứng chỉ", "Certificate Status");

  const validCount = certs.filter((c) => c.status === "ACTIVE_VALID" || c.status === "VALID").length;
  const warningOrExpiredCount = certs.filter(
    (c) =>
      c.status === "EXPIRING_SOON" ||
      c.status === "EXPIRED" ||
      c.status === "INVALID" ||
      c.status === "NO_SSL_OR_UNREACHABLE" ||
      (typeof c.daysRemaining === "number" && c.daysRemaining < 30),
  ).length;

  const statusBadge = (row: SslCertificateRow) => {
    const s = row.status.toUpperCase();
    if (s === "ACTIVE_VALID" || s === "VALID") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <FiCheckCircle className="w-3 h-3" aria-hidden="true" />
          {row.status}
        </span>
      );
    }
    if (s === "EXPIRING_SOON" || (typeof row.daysRemaining === "number" && row.daysRemaining >= 0 && row.daysRemaining < 30)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <FiClock className="w-3 h-3" aria-hidden="true" />
          {row.status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
        <FiAlertTriangle className="w-3 h-3" aria-hidden="true" />
        {row.status}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <MonitoringStatusBanner error={error} envelope={certsEnv} onRetry={() => void loadSsl()} />

      {/* Bốn thẻ chỉ số SSL/TLS */}
      <div className="monitoring-metrics grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiGlobe className="w-4 h-4 text-blue-500" aria-hidden="true" />
            {label("Domain đang theo dõi", "Monitored Domains")}
          </span>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
              {certs.length}
            </span>
            <MonitoringSparkline values={certs.map((c) => c.daysRemaining)} stroke="#2563eb" />
          </div>
          <p className="text-[11px] app-text-muted">{label("Danh sách tên miền được giám sát", "Configured monitored domains")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiShield className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            {label("Chứng chỉ hợp lệ", "Valid Certificates")}
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {validCount}
          </div>
          <p className="text-[11px] app-text-muted">{label("Hoạt động HTTPS bình thường", "Active HTTPS valid")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiAlertTriangle className="w-4 h-4 text-amber-500" aria-hidden="true" />
            {label("Cảnh báo hết hạn / lỗi", "Expiring / Invalid")}
          </span>
          <div className={`text-2xl font-extrabold tabular-nums ${warningOrExpiredCount > 0 ? "text-amber-600 dark:text-amber-400" : "app-text-main"}`}>
            {warningOrExpiredCount}
          </div>
          <p className="text-[11px] app-text-muted">{label("Ngưỡng cảnh báo < 30 / 14 / 7 ngày", "Thresholds < 30 / 14 / 7 days")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiLock className="w-4 h-4 text-blue-500" aria-hidden="true" />
            Whitelist
          </span>
          <div className="text-sm font-extrabold font-mono text-blue-600 dark:text-blue-400 pt-1">
            ALERT_SSL_DOMAINS
          </div>
          <p className="text-[11px] app-text-muted">{label("Chỉ kiểm tra domain được phê duyệt", "Allowlisted domains only")}</p>
        </div>
      </div>

      {/* Bảng chứng chỉ, kiểm tra nhanh và lịch sử kiểm tra */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="min-w-0 xl:col-span-2 app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {certificatesLabel}
            </h2>
            <button
              type="button"
              onClick={() => void loadSsl()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold app-text-main cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
              <span>{label("Làm mới", "Refresh")}</span>
            </button>
          </div>

          {loading && certs.length === 0 ? (
            <AdminDataState state="loading" />
          ) : certs.length === 0 ? (
            <AdminDataState
              state="empty"
              message={label("Chưa có chứng chỉ SSL/TLS nào được báo cáo.", "No SSL/TLS certificates reported.")}
            />
          ) : (
            <>
              <MonitoringTable columns={[
                { label: label("Tên miền", "Domain"), minWidth: 132 },
                { label: label("Trạng thái", "Status"), minWidth: 148 },
                { label: label("Giao thức", "Protocol"), minWidth: 86 },
                { label: label("Đơn vị cấp", "Issuer"), minWidth: 104 },
                { label: label("Còn lại", "Remaining"), minWidth: 84 },
                { label: label("Hết hạn", "Expires"), minWidth: 100 },
                { label: label("Kiểm tra cuối", "Checked"), minWidth: 108 },
                { label: label("Thao tác", "Action"), minWidth: 108, className: "text-right", resizable: false },
              ]} label={certificatesLabel} loading={loading}>
                <tbody>
                  {visibleCerts.map((cert) => (
                    <tr key={cert.domain} data-blog-data-row="">
                      <td className="font-mono font-bold text-blue-600 dark:text-blue-400 truncate" title={cert.domain}>
                        {cert.domain}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">{statusBadge(cert)}</td>
                      <td className="py-2.5 px-2 font-mono app-text-main whitespace-nowrap">{cert.protocol || "—"}</td>
                      <td className="py-2.5 px-2 app-text-main max-w-[160px] truncate" title={cert.issuer || undefined}>{cert.issuer || "—"}</td>
                      <td className="py-2.5 px-2 whitespace-nowrap font-bold tabular-nums">
                        {typeof cert.daysRemaining === "number" ? (
                          <span
                            className={
                              cert.daysRemaining < 7
                                ? "text-rose-600 dark:text-rose-400"
                                : cert.daysRemaining < 30
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {cert.daysRemaining} {label("ngày", "days")}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono app-text-muted whitespace-nowrap">
                        {formatTimestamp(cert.expiresAt, locale, "date")}
                      </td>
                      <td className="py-2.5 px-2 font-mono app-text-muted whitespace-nowrap">
                        {formatTimestamp(cert.checkedAt, locale, "time")}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleCheckDomain(cert.domain)}
                          disabled={readOnly || checkingDomain === cert.domain}
                          aria-label={label(`Kiểm tra lại ${cert.domain}`, `Re-check ${cert.domain}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border app-border app-bg-subnav hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-main cursor-pointer disabled:opacity-50"
                        >
                          <FiRefreshCw className={`w-3 h-3 ${checkingDomain === cert.domain ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
                          <span>{label("Kiểm tra", "Check")}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </MonitoringTable>
              <BlogPagination compact {...pagination} itemsLabel={label("chứng chỉ", "certificates")} />
            </>
          )}
        </section>

        <div className="space-y-4">
          <section className="app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold app-text-main">
              {label("Kiểm tra nhanh domain", "Quick Domain Check")}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleCheckDomain(domainInput);
              }}
              className="flex items-center gap-2"
            >
              <label className="relative flex-1 min-w-0">
                <FiLink className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 app-text-muted" aria-hidden="true" />
                <input
                type="text"
                value={domainInput}
                disabled={readOnly}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder={label("Nhập domain cần kiểm tra (vd: example.com)", "Enter domain (e.g. example.com)")}
                  className="w-full min-w-0 pl-8 pr-3 min-h-9 text-xs rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
                />
              </label>
              <button
                type="submit"
                disabled={readOnly || checkingDomain !== null}
                className="px-3.5 min-h-9 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {checkingDomain ? label("Đang quét...", "Checking...") : label("Kiểm tra SSL", "Check SSL")}
              </button>
            </form>

            {checkError?.kind === "domain_not_allowed" && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-center space-y-1.5"
              >
                <FiShield className="w-7 h-7 text-rose-500 mx-auto" aria-hidden="true" />
                <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                  {label("Domain không nằm trong whitelist", "Domain is not in whitelist")}
                </p>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  {label("Tên miền không nằm trong danh sách được phép kiểm tra.", "This domain is outside the monitoring allowlist.")}
                </p>
                <span className="inline-block px-2.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-[10px] font-mono font-bold text-rose-700 dark:text-rose-200">
                  DOMAIN_NOT_ALLOWED
                </span>
              </div>
            )}

            {checkError && checkError.kind !== "domain_not_allowed" && (
              <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                {label("Không kiểm tra được tên miền này. Vui lòng thử lại.", "Could not check this domain. Please try again.")}
              </div>
            )}

            {lastCheckResult && (
              <div className="rounded-lg border app-border app-bg-subnav p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold app-text-main">{lastCheckResult.domain}</span>
                  {statusBadge(lastCheckResult)}
                </div>
                <p className="text-[11px] app-text-muted">
                  {lastCheckResult.issuer || "—"} · {lastCheckResult.protocol || "—"} ·{" "}
                  {typeof lastCheckResult.daysRemaining === "number"
                    ? `${lastCheckResult.daysRemaining} ${label("ngày còn lại", "days left")}`
                    : "—"}
                </p>
              </div>
            )}
          </section>

          <section className="app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold app-text-main">{label("Lịch sử kiểm tra", "Check History")}</h2>
              {history.length > 3 && (
                <button type="button" aria-expanded={showFullHistory} onClick={() => setShowFullHistory(!showFullHistory)}
                  className="cursor-pointer text-xs font-bold text-blue-600 dark:text-blue-400">
                  {showFullHistory ? label("Thu gọn", "Show less") : label("Xem tất cả", "View all")}
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs app-text-muted">
                {label("Chưa có lịch sử kiểm tra chứng chỉ.", "No certificate check history yet.")}
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
              <ol className="ml-3 space-y-2.5 border-l app-border pl-4 pr-1">
                {(showFullHistory ? history : history.slice(0, 3)).map((item, idx) => (
                  <li
                    key={`${item.domain}-${item.checkedAt ?? idx}`}
                    className="relative border-b app-border pb-2.5 text-xs space-y-1 last:border-0"
                  >
                    <span className={`absolute -left-4 top-0 grid size-5 -translate-x-1/2 place-items-center rounded-full app-bg-card ${item.status === "ACTIVE_VALID" ? "text-emerald-600" : "text-amber-600"}`} aria-hidden="true">
                      {item.status === "ACTIVE_VALID" ? <FiCheckCircle className="size-4" /> : <FiAlertTriangle className="size-4" />}
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold app-text-main truncate">{item.domain}</span>
                      <span className="font-mono text-[10px] app-text-muted shrink-0">
                        {formatTimestamp(item.checkedAt, locale, "time")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] app-text-muted">
                      {statusBadge(item)}
                      <span>
                        {typeof item.daysRemaining === "number"
                          ? `${item.daysRemaining} ${label("ngày", "days")}`
                          : "—"}
                      </span>
                    </div>
                    {item.expiresAt && (
                      <p className="flex items-center gap-1 text-[11px] app-text-muted">
                        <FiClock className="size-3" aria-hidden="true" />
                        {label("Hết hạn", "Expires")} {formatTimestamp(item.expiresAt, locale, "date")}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
