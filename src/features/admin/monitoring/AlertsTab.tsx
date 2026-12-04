import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiLayers,
  FiAlertTriangle,
  FiBell,
  FiCheck,
  FiEdit2,
  FiInfo,
  FiLock,
  FiMail,
  FiPlus,
  FiSave,
  FiSend,
  FiTrash2,
} from "react-icons/fi";
import { SiZalo } from "react-icons/si";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { BlogPagination } from "@/components/blog/management/BlogManagementTable";
import { useMonitoringApi } from "./monitoringClientContext";
import { isAbortError, resolveMonitoringError, type MonitoringErrorInfo } from "@/services/monitoringApi";
import type {
  AlertChannelInput,
  AlertChannelRow,
  AlertDeliveryRow,
  AlertRuleInput,
  AlertRuleRow,
  MonitoredServiceRow,
  MonitoringAlertRow,
  MonitoringEnvelope,
} from "@/types/monitoring";
import { AlertRuleModal } from "./AlertRuleModal";
import { MonitoringSparkline, MonitoringStatusBanner } from "./MonitoringStatusBanner";
import { MonitoringTable } from "./MonitoringTable";
import { useMonitoringPagination } from "./useMonitoringPagination";
import { formatTimestamp, useMonitoringLabel } from "./monitoringUtils";

interface AlertsTabProps {
  refreshKey: number;
  servicesCatalog: MonitoredServiceRow[];
}

export function AlertsTab({ refreshKey, servicesCatalog }: AlertsTabProps) {
  const monitoringApi = useMonitoringApi();
  const { label, locale } = useMonitoringLabel();
  const [alertView, setAlertView] = useState<"active" | "history">("active");

  const [alertsEnv, setAlertsEnv] = useState<MonitoringEnvelope<MonitoringAlertRow[]> | null>(null);
  const [historyEnv, setHistoryEnv] = useState<MonitoringEnvelope<MonitoringAlertRow[]> | null>(null);
  const [rulesEnv, setRulesEnv] = useState<MonitoringEnvelope<AlertRuleRow[]> | null>(null);
  const [channelsEnv, setChannelsEnv] = useState<MonitoringEnvelope<AlertChannelRow[]> | null>(null);
  const [deliveriesEnv, setDeliveriesEnv] = useState<MonitoringEnvelope<AlertDeliveryRow[]> | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<MonitoringErrorInfo | null>(null);

  const [channelDrafts, setChannelDrafts] = useState<Record<string, { label: string; recipientsText: string; enabled: boolean }>>({});
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [showAllDeliveries, setShowAllDeliveries] = useState(false);
  const [savingChannels, setSavingChannels] = useState(false);
  const [testingChannelId, setTestingChannelId] = useState<string | null>(null);
  const [lastTestResult, setLastTestResult] = useState<AlertDeliveryRow | null>(null);

  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AlertRuleRow | null>(null);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingRule, setDeletingRule] = useState<AlertRuleRow | null>(null);
  const [deletingPending, setDeletingPending] = useState(false);

  const syncChannelDrafts = useCallback((rows: AlertChannelRow[]) => {
    const next: Record<string, { label: string; recipientsText: string; enabled: boolean }> = {};
    for (const row of rows) {
      next[row.id] = {
        label: row.label,
        recipientsText: row.recipients.join(", "),
        enabled: row.enabled,
      };
    }
    setChannelDrafts(next);
  }, []);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [aRes, hRes, rRes, cRes, dRes] = await Promise.allSettled([
        monitoringApi.getAlerts(signal),
        monitoringApi.getAlertsHistory(signal),
        monitoringApi.getAlertRules(signal),
        monitoringApi.getAlertChannels(signal),
        monitoringApi.getAlertDeliveries(signal),
      ]);
      if (signal?.aborted) return;

      let firstErr: MonitoringErrorInfo | null = null;
      const captureError = (reason: unknown) => {
        if (!isAbortError(reason) && !firstErr) firstErr = resolveMonitoringError(reason);
      };

      if (aRes.status === "fulfilled") setAlertsEnv(aRes.value);
      else captureError(aRes.reason);

      if (hRes.status === "fulfilled") setHistoryEnv(hRes.value);
      else captureError(hRes.reason);

      if (rRes.status === "fulfilled") setRulesEnv(rRes.value);
      else captureError(rRes.reason);

      if (cRes.status === "fulfilled") {
        setChannelsEnv(cRes.value);
        syncChannelDrafts(cRes.value.data ?? []);
      } else {
        captureError(cRes.reason);
      }

      if (dRes.status === "fulfilled") setDeliveriesEnv(dRes.value);
      else captureError(dRes.reason);

      setLoadError(firstErr);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [monitoringApi, syncChannelDrafts]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAll(controller.signal));
    return () => controller.abort();
  }, [refreshKey, loadAll]);

  const activeAlerts = useMemo(() => alertsEnv?.data ?? [], [alertsEnv?.data]);
  const alertHistory = useMemo(() => historyEnv?.data ?? [], [historyEnv?.data]);
  const rules = useMemo(() => rulesEnv?.data ?? [], [rulesEnv?.data]);
  const channels = useMemo(() => channelsEnv?.data ?? [], [channelsEnv?.data]);
  const deliveries = useMemo(() => deliveriesEnv?.data ?? [], [deliveriesEnv?.data]);

  const criticalOpenCount = activeAlerts.filter((a) => {
    const sev = a.severity.toLowerCase();
    return sev === "critical" || sev === "high";
  }).length;
  const enabledRulesCount = rules.filter((r) => r.enabled).length;
  const latestDelivery = deliveries[0] ?? null;

  const alertLifecycleBadgeClass = (status: string) => {
    switch (status.toUpperCase()) {
      case "FIRING":
      case "ERROR":
        return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20";
      case "PENDING":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20";
      case "RESOLVED":
        return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20";
      case "SILENCED":
        return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20";
      case "NO_DATA":
      default:
        return "bg-slate-500/10 app-text-muted border app-border";
    }
  };

  const handleAcknowledge = async (alert: MonitoringAlertRow) => {
    if (alert.canAcknowledge === false) return;
    setAcknowledgingId(alert.id);
    try {
      const res = await monitoringApi.acknowledgeAlert(alert.id);
      if (res.data) {
        setAlertsEnv((prev) =>
          prev && prev.data
            ? { ...prev, data: prev.data.map((a) => (a.id === alert.id ? res.data! : a)) }
            : prev,
        );
      }
      toast.success(label("Đã ghi nhận tiếp nhận cảnh báo.", "Alert acknowledged."));
    } catch {
      toast.error(label("Không ghi nhận được tiếp nhận cảnh báo.", "Failed to acknowledge alert."));
    } finally {
      setAcknowledgingId(null);
    }
  };

  const handleToggleRule = async (rule: AlertRuleRow) => {
    if (rule.managed) return;
    try {
      const res = await monitoringApi.updateAlertRule(rule.id, {
        name: rule.name,
        signal: rule.signal,
        serviceId: rule.serviceId,
        threshold: rule.threshold,
        durationSeconds: rule.durationSeconds,
        intervalSeconds: rule.intervalSeconds,
        cooldownSeconds: rule.cooldownSeconds,
        severity: rule.severity.toLowerCase() === "low" ? "info" : rule.severity.toLowerCase(),
        enabled: !rule.enabled,
        channelIds: rule.channelIds,
      });
      if (res.data) {
        setRulesEnv((prev) =>
          prev && prev.data
            ? { ...prev, data: prev.data.map((r) => (r.id === rule.id ? res.data! : r)) }
            : prev,
        );
      }
      toast.success(label("Đã cập nhật trạng thái quy tắc.", "Rule status updated."));
    } catch {
      toast.error(label("Không thể cập nhật quy tắc.", "Failed to update rule."));
    }
  };

  const handleSaveRuleModal = async (input: AlertRuleInput) => {
    setSavingRule(true);
    try {
      if (editingRule) {
        await monitoringApi.updateAlertRule(editingRule.id, input);
        toast.success(label("Đã cập nhật quy tắc cảnh báo.", "Alert rule updated."));
      } else {
        await monitoringApi.createAlertRule(input);
        toast.success(label("Đã tạo quy tắc cảnh báo mới.", "Alert rule created."));
      }
      setRuleModalOpen(false);
      setEditingRule(null);
      await loadAll();
    } catch {
      toast.error(label("Lưu quy tắc cảnh báo thất bại.", "Could not save alert rule."));
    } finally {
      setSavingRule(false);
    }
  };

  const handleConfirmDeleteRule = async () => {
    if (!deletingRule) return;
    setDeletingPending(true);
    try {
      await monitoringApi.deleteAlertRule(deletingRule.id);
      toast.success(label("Đã xóa quy tắc cảnh báo.", "Alert rule deleted."));
      setDeletingRule(null);
      await loadAll();
    } catch {
      toast.error(label("Không thể xóa quy tắc cảnh báo.", "Failed to delete alert rule."));
    } finally {
      setDeletingPending(false);
    }
  };

  const handleSaveChannels = async () => {
    setSavingChannels(true);
    try {
      const payload: AlertChannelInput[] = channels.map((ch) => {
        const draft = channelDrafts[ch.id];
        const recipients = (draft?.recipientsText ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          id: ch.id,
          type: ch.type,
          label: draft?.label.trim() || ch.label,
          recipients,
          enabled: draft?.enabled ?? ch.enabled,
        };
      });
      const res = await monitoringApi.updateAlertChannels(payload);
      setChannelsEnv(res);
      if (res.data) syncChannelDrafts(res.data);
      toast.success(label("Đã lưu cấu hình kênh thông báo trên máy chủ.", "Saved notification channels to backend."));
    } catch {
      toast.error(label("Lưu cấu hình kênh thông báo thất bại.", "Failed to save notification channels."));
    } finally {
      setSavingChannels(false);
    }
  };

  const deliveryStatusLabel = (status: string) => {
    switch (status.toUpperCase()) {
      case "SENT":
        return { text: label("Đã gửi mô phỏng", "Simulated send"), cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" };
      case "PROCESSING":
        return { text: label("Đang xử lý", "Processing"), cls: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20" };
      case "RETRYING":
        return { text: label("Đang thử lại", "Retrying"), cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20" };
      case "DELIVERED":
        return {
          text: label("Đã giao", "Delivered"),
          cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        };
      case "ACCEPTED":
        return {
          text: label("Provider đã chấp nhận", "Provider accepted"),
          cls: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
        };
      case "QUEUED":
        return {
          text: label("Đang hàng đợi", "Queued"),
          cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        };
      case "FAILED":
        return {
          text: label("Thất bại", "Failed"),
          cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
        };
      default:
        return { text: label("Chưa xác định", "Unknown"), cls: "app-bg-subnav app-text-muted app-border" };
    }
  };

  const handleTestChannel = async (channelId: string) => {
    setTestingChannelId(channelId);
    try {
      const res = await monitoringApi.testAlertChannel(channelId);
      const delivery = res.data;
      if (!delivery) {
        toast.warning(label("Máy chủ chưa trả về trạng thái gửi thử.", "Server did not return delivery status."));
        return;
      }
      setLastTestResult(delivery);
      const upper = delivery.status.toUpperCase();
      if (upper === "SENT" && res.source === "demo-db") {
        toast.success(label("Gửi thử mô phỏng thành công.", "Simulated test notification succeeded."));
      } else if (upper === "DELIVERED") {
        toast.success(label("Kênh thông báo đã giao thành công.", "Test notification delivered."));
      } else if (upper === "ACCEPTED" || upper === "QUEUED") {
        toast.info(
          upper === "ACCEPTED"
            ? label("Provider đã chấp nhận yêu cầu gửi thử (chưa xác nhận người nhận).", "Provider accepted test notification (recipient delivery unconfirmed).")
            : label("Yêu cầu gửi thử đang nằm trong hàng đợi xử lý.", "Test notification queued for delivery."),
        );
      } else {
        toast.error(
          delivery.message
            ? label(`Gửi thử thất bại: ${delivery.message}`, `Test failed: ${delivery.message}`)
            : label("Gửi cảnh báo thử nghiệm thất bại.", "Test notification failed."),
        );
      }
      const delivRes = await monitoringApi.getAlertDeliveries();
      setDeliveriesEnv(delivRes);
    } catch {
      toast.error(label("Không thể gửi thử cảnh báo qua máy chủ.", "Failed to send test alert via backend."));
    } finally {
      setTestingChannelId(null);
    }
  };

  const channelIcon = (type: string) => {
    if (type.toUpperCase() === "EMAIL") return <FiMail className="w-4 h-4 text-blue-500" aria-hidden="true" />;
    if (type.toUpperCase() === "TELEGRAM") return <FiSend className="w-4 h-4 text-sky-500" aria-hidden="true" />;
    return <SiZalo className="w-4 h-4 text-blue-500" aria-hidden="true" />;
  };

  const channelStatusBadge = (status: string) => {
    const s = status.toUpperCase();
    if (s === "CONNECTED" || s === "CONFIGURED" || s === "READY") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          {label("Đã kết nối", "Connected")}
        </span>
      );
    }
    if (s === "NOT_CONFIGURED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-500/10 app-text-muted">
          {label("Chưa cấu hình", "Not configured")}
        </span>
      );
    }
    if (s === "VERIFICATION_PENDING") {
      return <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">{label("Chờ xác minh", "Pending verification")}</span>;
    }
    if (s === "UNSUPPORTED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-500/10 app-text-muted">
          {label("Chưa hỗ trợ", "Unsupported")}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
        {status}
      </span>
    );
  };

  const shownAlerts = alertView === "active" ? activeAlerts : alertHistory;
  const { rows: visibleRules, ...rulePagination } = useMonitoringPagination(rules);
  const { rows: visibleAlerts, ...alertPagination } = useMonitoringPagination(shownAlerts, alertView);
  const rulesLabel = label("Quy tắc cảnh báo", "Alert Rules");
  const systemAlertsLabel = label("Cảnh báo hệ thống", "System Alerts");

  return (
    <div className="space-y-5">
      <MonitoringStatusBanner error={loadError} envelope={alertsEnv ?? rulesEnv} onRetry={() => void loadAll()} />

      {/* Bốn thẻ chỉ số cảnh báo */}
      <div className="monitoring-metrics grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiAlertTriangle className="w-4 h-4 text-amber-500" aria-hidden="true" />
            {label("Cảnh báo đang mở", "Open Alerts")}
          </span>
          <div className="flex items-end justify-between gap-2">
            <span className={`text-2xl font-extrabold tabular-nums ${activeAlerts.length > 0 ? "text-amber-600 dark:text-amber-400" : "app-text-main"}`}>
              {activeAlerts.length}
            </span>
            <MonitoringSparkline
              values={alertHistory.slice(0, 12).map((a) => (a.status === "FIRING" ? 1 : 0))}
              stroke="#d97706"
            />
          </div>
          <p className="text-[11px] app-text-muted">
            {label(`${criticalOpenCount} mức nghiêm trọng / cao`, `${criticalOpenCount} critical / high`)}
          </p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold app-text-muted">
            <FiLayers className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {label("Quy tắc đang bật", "Enabled Rules")}
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
            {enabledRulesCount} / {rules.length}
          </div>
          <p className="text-[11px] app-text-muted">{label("Grafana & quy tắc quản trị", "Grafana & admin-owned rules")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold app-text-muted flex items-center gap-1.5">
            <FiBell className="w-4 h-4 text-purple-500" aria-hidden="true" />
            {label("Kênh nhận thông báo", "Notification Channels")}
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-purple-600 dark:text-purple-400">
            {channels.filter((c) => c.enabled).length} / {channels.length}
          </div>
          <p className="text-[11px] app-text-muted">{label("Email, Telegram, Zalo", "Email, Telegram, Zalo")}</p>
        </div>

        <div className="app-bg-card border app-border rounded-xl p-4 shadow-xs space-y-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold app-text-muted">
            <FiSend className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {label("Gửi thử gần nhất", "Latest Delivery")}
          </span>
          <div className="pt-1">
            {latestDelivery ? (
              <span className={`inline-flex px-2.5 py-1 rounded text-xs font-bold border ${deliveryStatusLabel(latestDelivery.status).cls}`}>
                {deliveryStatusLabel(latestDelivery.status).text}
              </span>
            ) : (
              <span className="text-sm font-bold app-text-muted">{label("Chưa có dữ liệu", "No data")}</span>
            )}
          </div>
          <p className="text-[11px] app-text-muted">
            {latestDelivery
              ? `${latestDelivery.channelType} · ${formatTimestamp(latestDelivery.createdAt, locale, "time")}`
              : label("Chưa ghi nhận lượt gửi", "No deliveries recorded")}
          </p>
        </div>
      </div>

      {/* Quy tắc, kênh nhận và lịch sử gửi cảnh báo */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] gap-3.5">
        <section className="min-w-0 app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold app-text-main">
              {rulesLabel}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingRule(null);
                setRuleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label("Thêm quy tắc", "Add Rule")}</span>
            </button>
          </div>

          {rules.length === 0 ? (
            <AdminDataState state="empty" message={label("Chưa có quy tắc cảnh báo nào.", "No alert rules configured.")} />
          ) : (
            <>
              <MonitoringTable columns={[
                { label: label("Bật/Tắt", "Active"), minWidth: 76 },
                { label: label("Tên quy tắc", "Rule"), minWidth: 128 },
                { label: label("Tín hiệu / Ngưỡng", "Signal / Threshold"), minWidth: 124 },
                { label: label("Mức độ", "Severity"), minWidth: 80 },
                { label: label("Nguồn", "Source"), minWidth: 90 },
                { label: label("Hành động", "Actions"), minWidth: 86, className: "text-right", resizable: false },
              ]} label={rulesLabel} loading={loading}>
                <tbody>
                  {visibleRules.map((rule) => (
                    <tr key={rule.id} data-blog-data-row="">
                      <td className="py-2.5 px-2">
                        <input
                          type="checkbox"
                          aria-label={label(`Bật tắt ${rule.name}`, `Toggle ${rule.name}`)}
                          checked={rule.enabled}
                          disabled={rule.managed}
                          onChange={() => void handleToggleRule(rule)}
                          className="monitoring-switch cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="py-2.5 px-2 font-bold app-text-main">
                        <div>{rule.name}</div>
                        <div className="text-[10px] font-mono app-text-muted font-normal">
                          {rule.serviceId || label("Toàn hệ thống", "All services")}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] app-text-main">
                        {rule.threshold != null
                          ? `${rule.comparison === "lt" ? "< " : rule.comparison === "gt" ? "> " : ""}${rule.threshold}${rule.durationSeconds != null ? ` · ${rule.durationSeconds}s` : ""}`
                          : rule.signal || "—"}
                      </td>
                      <td className="py-2.5 px-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          {rule.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-[11px]">
                        {rule.managed ? (
                          <span className="inline-flex items-center gap-1 app-text-muted" title={label("Quy tắc provisioning của hệ thống không cho phép sửa trực tiếp", "Provisioned rule cannot be modified here")}>
                            <FiLock className="w-3 h-3" aria-hidden="true" />
                            {rule.datasource || "Grafana"}
                          </span>
                        ) : (
                          <span className="font-semibold capitalize app-text-main">{rule.datasource || "Admin"}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={rule.managed}
                            aria-label={label(`Chỉnh sửa ${rule.name}`, `Edit ${rule.name}`)}
                            onClick={() => {
                              setEditingRule(rule);
                              setRuleModalOpen(true);
                            }}
                            className="p-1.5 rounded border app-border hover:bg-slate-100 dark:hover:bg-slate-800 app-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={rule.managed}
                            aria-label={label(`Xóa ${rule.name}`, `Delete ${rule.name}`)}
                            onClick={() => setDeletingRule(rule)}
                            className="p-1.5 rounded border app-border hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <FiTrash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </MonitoringTable>
              <BlogPagination compact {...rulePagination} itemsLabel={label("quy tắc", "rules")} />
            </>
          )}
        </section>

        <div className="space-y-4">
          <section className="app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold app-text-main">
              {label("Kênh nhận cảnh báo", "Notification Channels")}
            </h2>
            {channels.length === 0 ? (
              <AdminDataState state="empty" message={label("Chưa có kênh thông báo từ máy chủ.", "No notification channels configured.")} />
            ) : (
              <div className="space-y-2">
                {channels.map((ch) => {
                  const draft = channelDrafts[ch.id] ?? {
                    label: ch.label,
                    recipientsText: ch.recipients.join(", "),
                    enabled: ch.enabled,
                  };
                  return (
                    <div
                      key={ch.id}
                      className="border-b app-border py-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex w-[5.5rem] shrink-0 items-center gap-2 font-bold app-text-main">
                          {channelIcon(ch.type)}
                          {ch.label}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
                          {ch.recipients.slice(0, 2).map((recipient, index) => (
                            <span key={`${recipient}-${index}`} title={recipient}
                              className="max-w-full truncate rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] app-text-main">
                              {recipient}
                            </span>
                          ))}
                          {ch.recipients.length > 2 && <span className="rounded-full app-bg-subnav px-2 py-0.5">+{ch.recipients.length - 2}</span>}
                        </span>
                        <span className="shrink-0">{channelStatusBadge(ch.status)}</span>
                        <button type="button" aria-expanded={editingChannelId === ch.id}
                          onClick={() => setEditingChannelId(editingChannelId === ch.id ? null : ch.id)}
                          aria-label={label(`Sửa kênh ${ch.type}`, `Edit ${ch.type} channel`)}
                          className="shrink-0 cursor-pointer rounded p-1.5 app-text-brand hover:bg-blue-500/10">
                          <FiEdit2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      {editingChannelId === ch.id && (
                        <div className="my-2 space-y-2 rounded-md app-bg-subnav p-2">
                        <label className="inline-flex items-center gap-2 font-bold app-text-main cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.enabled}
                            onChange={(e) =>
                              setChannelDrafts((prev) => ({
                                ...prev,
                                [ch.id]: { ...draft, enabled: e.target.checked },
                              }))
                            }
                            className="accent-blue-600"
                          />
                          <span>{label("Bật kênh", "Enable channel")}</span>
                        </label>

                      <input
                        type="text"
                        aria-label={label(`Người nhận ${ch.type}`, `${ch.type} recipients`)}
                        value={draft.recipientsText}
                        onChange={(e) =>
                          setChannelDrafts((prev) => ({
                            ...prev,
                            [ch.id]: { ...draft, recipientsText: e.target.value },
                          }))
                        }
                        placeholder={label("Người nhận (cách nhau dấu phẩy)", "Recipients (comma-separated)")}
                        className="w-full px-2.5 py-1.5 rounded border app-border app-bg-card font-mono text-[11px] app-text-main outline-none focus:border-blue-500"
                      />

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleTestChannel(ch.id)}
                          disabled={testingChannelId === ch.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border app-border app-bg-card hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-brand cursor-pointer disabled:opacity-50"
                        >
                          <FiSend className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {testingChannelId === ch.id
                              ? label("Đang gửi thử...", "Testing...")
                              : label(`Gửi thử ${ch.type}`, `Test ${ch.type}`)}
                          </span>
                        </button>
                      </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {lastTestResult && (
                  <div className="rounded-md border app-border app-bg-subnav px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                    <span className="app-text-muted">
                      {label("Kết quả gửi thử:", "Test result:")} {lastTestResult.channelType}
                    </span>
                    <span className={`px-2 py-0.5 rounded font-bold border ${deliveryStatusLabel(lastTestResult.status).cls}`}>
                      {deliveryStatusLabel(lastTestResult.status).text}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button type="button"
                    onClick={() => {
                      const channel = channels.find((item) => item.id === editingChannelId) ?? channels.find((item) => item.enabled);
                      if (channel) void handleTestChannel(channel.id);
                    }}
                    disabled={testingChannelId !== null || !channels.some((item) => item.enabled || item.id === editingChannelId)}
                    className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-blue-600 px-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                    <FiSend className="size-3.5" aria-hidden="true" />
                    {label("Gửi cảnh báo thử nghiệm", "Send test notification")}
                  </button>
                <button
                  type="button"
                  onClick={() => void handleSaveChannels()}
                  disabled={savingChannels}
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-9 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold app-text-main cursor-pointer disabled:opacity-50"
                >
                  <FiSave className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingChannels ? label("Đang lưu...", "Saving...") : label("Lưu cấu hình", "Save Configuration")}</span>
                </button>
                </div>
              </div>
            )}
          </section>

          <section className="app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold app-text-main">{label("Lịch sử gửi cảnh báo", "Alert Delivery History")}</h2>
              {deliveries.length > 5 && (
                <button type="button" aria-expanded={showAllDeliveries} onClick={() => setShowAllDeliveries(!showAllDeliveries)}
                  className="cursor-pointer text-xs font-bold text-blue-600 dark:text-blue-400">
                  {showAllDeliveries ? label("Thu gọn", "Show less") : label("Xem tất cả", "View all")}
                </button>
              )}
            </div>
            {deliveries.length === 0 ? (
              <p className="text-xs app-text-muted">
                {label("Chưa có bản ghi gửi thông báo nào.", "No delivery records yet.")}
              </p>
            ) : (
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead><tr>
                    <th className="p-1.5">{label("Thời gian", "Time")}</th>
                    <th className="p-1.5">{label("Kênh", "Channel")}</th>
                    <th className="p-1.5">{label("Nội dung", "Message")}</th>
                    <th className="p-1.5">{label("Trạng thái", "Status")}</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {(showAllDeliveries ? deliveries : deliveries.slice(0, 5)).map((del) => {
                      const badge = deliveryStatusLabel(del.status);
                      return (
                        <tr key={del.id}>
                          <td className="p-1.5 tabular-nums">{formatTimestamp(del.createdAt, locale, "datetime")}</td>
                          <td className="p-1.5"><span className="inline-flex items-center gap-1">{channelIcon(del.channelType)}{del.channelType}</span></td>
                          <td className="max-w-44 truncate p-1.5" title={del.message ?? undefined}>{del.message || "—"}</td>
                          <td className="p-1.5"><span className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${badge.cls}`}>{badge.text}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Cảnh báo đang mở và lịch sử */}
      <section className="app-bg-card border app-border rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold app-text-main">
            {systemAlertsLabel}
          </h2>
          <div className="inline-flex rounded-lg p-0.5 app-bg-subnav border app-border text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAlertView("active")}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                alertView === "active"
                  ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              {label(`Đang hoạt động (${activeAlerts.length})`, `Active (${activeAlerts.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setAlertView("history")}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                alertView === "history"
                  ? "app-bg-card text-blue-600 dark:text-blue-400 shadow-xs font-bold"
                  : "app-text-muted hover:app-text-main"
              }`}
            >
              {label(`Lịch sử cảnh báo (${alertHistory.length})`, `History (${alertHistory.length})`)}
            </button>
          </div>
        </div>

        {loading && shownAlerts.length === 0 ? (
          <AdminDataState state="loading" />
        ) : shownAlerts.length === 0 ? (
          <AdminDataState
            state="empty"
            message={
              alertView === "active"
                ? label("Hiện không có cảnh báo nào đang kích hoạt.", "No active firing alerts.")
                : label("Chưa có lịch sử cảnh báo.", "No alert history yet.")
            }
          />
        ) : (
          <>
            <MonitoringTable columns={[
              { label: label("Tên cảnh báo", "Alert Name"), minWidth: 144 },
              { label: label("Dịch vụ", "Service"), minWidth: 112 },
              { label: label("Mức độ", "Severity"), minWidth: 80 },
              { label: label("Trạng thái Grafana", "Grafana Status"), minWidth: 136 },
              { label: label("Giá trị / Chi tiết", "Value / Detail"), minWidth: 152 },
              { label: label("Tiếp nhận", "Acknowledged"), minWidth: 124 },
              { label: label("Thao tác", "Action"), minWidth: 112, className: "text-right", resizable: false },
            ]} label={systemAlertsLabel} loading={loading}>
              <tbody>
                {visibleAlerts.map((alert) => (
                  <tr key={alert.id} data-blog-data-row="">
                    <td className="py-2.5 px-3 font-bold app-text-main">{alert.name}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] app-text-muted">{alert.serviceId || "—"}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          alert.severity.toLowerCase() === "critical"
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${alertLifecycleBadgeClass(alert.status)}`}>
                        {alert.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 max-w-[240px] truncate app-text-muted" title={alert.message || undefined}>
                      {alert.value != null ? `${alert.value}` : ""} {alert.message || ""}
                    </td>
                    <td className="py-2.5 px-2 text-[11px]">
                      {alert.acknowledgedAt ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                          <FiCheck className="w-3 h-3" aria-hidden="true" />
                          {formatTimestamp(alert.acknowledgedAt, locale, "time")}
                        </span>
                      ) : alert.canAcknowledge === false ? (
                        <span className="app-text-muted">{label("Chỉ đánh giá Grafana", "Grafana only")}</span>
                      ) : (
                        <span className="app-text-muted">{label("Chưa tiếp nhận", "Unacknowledged")}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {!alert.acknowledgedAt && alertView === "active" && (
                        <button
                          type="button"
                          onClick={() => void handleAcknowledge(alert)}
                          disabled={acknowledgingId === alert.id || alert.canAcknowledge === false}
                          aria-label={label(`Tiếp nhận ${alert.name}`, `Acknowledge ${alert.name}`)}
                          title={
                            alert.canAcknowledge === false
                              ? label(
                                  "Cảnh báo đánh giá trực tiếp trên Grafana chưa có bản ghi tiếp nhận",
                                  "Grafana-only evaluation alert cannot be acknowledged",
                                )
                              : undefined
                          }
                          className="px-2.5 py-1 rounded border app-border app-bg-subnav hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold app-text-main cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {acknowledgingId === alert.id
                            ? label("Đang lưu...", "Saving...")
                            : label("Tiếp nhận", "Acknowledge")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </MonitoringTable>
            <BlogPagination compact {...alertPagination} itemsLabel={label("cảnh báo", "alerts")} />
          </>
        )}
      </section>

      {/* Thông tin về lưu cấu hình và khóa bí mật ở máy chủ */}
      <div className="rounded-xl border border-blue-500/20 bg-blue-500/7 px-4 py-3 text-xs flex items-center gap-2.5 app-text-muted">
        <FiInfo className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
        <span>
          <strong className="app-text-main">
            {label("Đã tích hợp cấu hình cảnh báo vào Backend", "Alert configuration persisted on Backend")}
          </strong>
          {" · "}
          {label(
            "Quy tắc, kênh nhận và lịch sử gửi được lưu trữ tập trung trên máy chủ; thông tin xác thực (SMTP/Bot token) không bao giờ gửi về trình duyệt.",
            "Rules, channels and delivery history are stored server-side; provider credentials never leave the server.",
          )}
        </span>
      </div>

      {ruleModalOpen && (
        <AlertRuleModal
          rule={editingRule}
          servicesCatalog={servicesCatalog}
          channels={channels}
          pending={savingRule}
          onClose={() => {
            setRuleModalOpen(false);
            setEditingRule(null);
          }}
          onSubmit={handleSaveRuleModal}
        />
      )}

      {deletingRule && (
        <AdminConfirmModal
          title={label("Xóa quy tắc cảnh báo", "Delete Alert Rule")}
          subtitle={label(
            `Bạn chắc chắn muốn xóa quy tắc "${deletingRule.name}"?`,
            `Are you sure you want to delete rule "${deletingRule.name}"?`,
          )}
          confirmText={label("Xóa quy tắc", "Delete")}
          cancelText={label("Hủy", "Cancel")}
          pending={deletingPending}
          onClose={() => setDeletingRule(null)}
          onConfirm={() => void handleConfirmDeleteRule()}
        />
      )}
    </div>
  );
}
