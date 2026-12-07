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
  FiRotateCcw,
  FiSave,
  FiSend,
  FiTrash2,
} from "react-icons/fi";
import { SiZalo } from "react-icons/si";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { AdminModal } from "@/components/admin/AdminModal";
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
  demoMode: boolean;
  readOnly?: boolean;
}

const legacyRecipientKeys = {
  EMAIL: "haloticket_alert_emails",
  TELEGRAM: "haloticket_alert_telegram_chat_id",
  ZALO: "haloticket_alert_zalo_user_id",
};

export function AlertsTab({ refreshKey, servicesCatalog, demoMode, readOnly = false }: AlertsTabProps) {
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

  const [channelDrafts, setChannelDrafts] = useState<Record<string, { recipientsText: string; enabled: boolean }>>({});
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);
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
      } else {
        captureError(cRes.reason);
      }

      if (dRes.status === "fulfilled") setDeliveriesEnv(dRes.value);
      else captureError(dRes.reason);

      setLoadError(firstErr);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [monitoringApi]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAll(controller.signal));
    return () => controller.abort();
  }, [refreshKey, loadAll]);

  const activeAlerts = useMemo(() => alertsEnv?.data ?? [], [alertsEnv?.data]);
  const alertHistory = useMemo(() => historyEnv?.data ?? [], [historyEnv?.data]);
  const rules = useMemo(() => rulesEnv?.data ?? [], [rulesEnv?.data]);
  const channels = useMemo(() => channelsEnv?.data ?? [], [channelsEnv?.data]);
  const canEditChannels = !readOnly && channels.length > 0 && channelsEnv?.isStale === false;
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

  const channelDraft = (channel: AlertChannelRow) => channelDrafts[channel.id] ?? {
    recipientsText: channel.recipients.join(", "),
    enabled: channel.enabled,
  };

  const openChannelSettings = () => {
    setChannelDrafts({});
    setChannelSettingsOpen(true);
  };

  const restoreLegacyRecipients = () => {
    const restored = { ...channelDrafts };
    let count = 0;
    try {
      for (const channel of channels) {
        const draft = channelDraft(channel);
        if (channel.recipients.length || draft.recipientsText.trim()) continue;
        const key = legacyRecipientKeys[channel.type];
        const recipientsText = key ? localStorage.getItem(key)?.trim() : "";
        if (!recipientsText) continue;
        restored[channel.id] = { ...draft, recipientsText };
        count++;
      }
    } catch {
      toast.error(label("Không đọc được cài đặt cũ trên trình duyệt.", "Could not read previous settings from this browser."));
      return;
    }
    if (!count) {
      toast.info(label("Không có người nhận cũ cho các kênh đang trống.", "No previous recipients found for empty channels."));
      return;
    }
    setChannelDrafts(restored);
    toast.info(label("Đã điền người nhận cũ. Kiểm tra lại rồi bấm Lưu cấu hình.", "Previous recipients filled in. Review them before saving."));
  };

  const handleSaveChannels = async () => {
    if (savingChannels || !canEditChannels) return;
    setSavingChannels(true);
    try {
      const payload: AlertChannelInput[] = channels.filter((ch) => channelDrafts[ch.id]).map((ch) => {
        const draft = channelDraft(ch);
        const recipients = draft.recipientsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          id: ch.id,
          type: ch.type,
          label: ch.label,
          recipients,
          enabled: draft.enabled,
        };
      });
      const res = await monitoringApi.updateAlertChannels(payload);
      if (!res.data) throw new Error("Channel settings unavailable");
      setChannelsEnv(res);
      setChannelSettingsOpen(false);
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
    if (readOnly) return;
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
              disabled={readOnly}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border app-border app-bg-card hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer disabled:opacity-50"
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
                          disabled={readOnly || rule.managed}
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
                            disabled={readOnly || rule.managed}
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
                            disabled={readOnly || rule.managed}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold app-text-main">
                {label("Kênh nhận cảnh báo", "Notification Channels")}
              </h2>
              <button type="button" onClick={openChannelSettings} disabled={!channels.length || (!readOnly && !canEditChannels)}
                className="inline-flex items-center gap-1.5 rounded-md border app-border px-2.5 py-1.5 text-xs font-bold app-text-brand cursor-pointer disabled:cursor-not-allowed disabled:opacity-45">
                <FiEdit2 className="size-3.5" aria-hidden="true" />
                {readOnly ? label("Xem cài đặt kênh", "View channel settings") : label("Cài đặt kênh", "Channel settings")}
              </button>
            </div>
            {channels.length === 0 ? (
              <AdminDataState state="empty" message={label("Chưa tải được cấu hình kênh từ máy chủ.", "Channel settings unavailable from the server.")} />
            ) : (
              <ul className="divide-y app-border text-xs">
                {channels.map((ch) => (
                  <li key={ch.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="inline-flex min-w-[5.5rem] items-center gap-2 font-bold app-text-main">
                      {channelIcon(ch.type)}
                      {ch.label}
                    </span>
                    <span className="min-w-0 flex-1 break-all app-text-muted">
                      {ch.recipients.length
                        ? <span title={ch.recipients.join(", ")}>{ch.recipients[0]}{ch.recipients.length > 1 ? ` +${ch.recipients.length - 1}` : ""}</span>
                        : label("Chưa có người nhận", "No recipients")}
                    </span>
                    {ch.enabled ? channelStatusBadge(ch.status) : <span className="app-text-muted">{label("Đã tắt", "Disabled")}</span>}
                  </li>
                ))}
              </ul>
            )}
            {lastTestResult && (
              <div className="flex items-center justify-between gap-2 rounded-md border app-border app-bg-subnav px-3 py-2 text-[11px]">
                <span className="app-text-muted">
                  {label("Kết quả gửi thử:", "Test result:")} {lastTestResult.channelType}
                </span>
                <span className={`rounded border px-2 py-0.5 font-bold ${deliveryStatusLabel(lastTestResult.status).cls}`}>
                  {deliveryStatusLabel(lastTestResult.status).text}
                </span>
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
                          disabled={readOnly || acknowledgingId === alert.id || alert.canAcknowledge === false}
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

      {channelSettingsOpen && (
        <AdminModal
          title={label("Cài đặt kênh nhận cảnh báo", "Notification channel settings")}
          subtitle={label("Chọn kênh và nhập người nhận cảnh báo.", "Choose channels and enter alert recipients.")}
          icon={<FiBell className="size-5" aria-hidden="true" />}
          onClose={() => setChannelSettingsOpen(false)}
          maxWidth="xl"
          pending={savingChannels || testingChannelId !== null}
        >
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            void handleSaveChannels();
          }}>
            {channels.map((ch) => {
              const draft = channelDraft(ch);
              const recipientLabel = {
                EMAIL: label("Email nhận cảnh báo", "Recipient email addresses"),
                TELEGRAM: label("Telegram Chat ID", "Telegram Chat ID"),
                ZALO: label("Zalo User ID", "Zalo User ID"),
              }[ch.type];
              const canTest = ch.recipients.length > 0 && ["CONFIGURED", "CONNECTED", "READY"].includes(ch.status.toUpperCase());
              return (
                <fieldset key={ch.id} disabled={readOnly || savingChannels || testingChannelId !== null}
                  className="space-y-2 rounded-lg border app-border app-bg-subnav px-3 pb-3 text-xs">
                  <legend className="px-1">
                    <span className="inline-flex items-center gap-2 font-bold app-text-main">{channelIcon(ch.type)}{ch.label}</span>
                  </legend>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-semibold app-text-main">
                      <input type="checkbox" checked={draft.enabled} className="accent-blue-600"
                        onChange={(event) => setChannelDrafts({ ...channelDrafts, [ch.id]: { ...draft, enabled: event.target.checked } })} />
                      {label("Bật kênh", "Enable channel")}
                    </label>
                    {channelStatusBadge(ch.status)}
                  </div>
                  <label className="block space-y-1 app-text-main">
                    <span className="font-semibold">{recipientLabel}</span>
                    <input value={draft.recipientsText}
                      onChange={(event) => setChannelDrafts({ ...channelDrafts, [ch.id]: { ...draft, recipientsText: event.target.value } })}
                      placeholder={label("Phân cách bằng dấu phẩy", "Separate recipients with commas")}
                      className="block w-full rounded-md border app-border app-bg-card px-3 py-2 font-mono text-xs app-text-main focus:outline-blue-500" />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="app-text-muted">{ch.type === "ZALO"
                      ? label("Có thể lưu người nhận. Máy chủ chưa hỗ trợ gửi qua Zalo.", "Recipients can be saved. The server does not support Zalo delivery yet.")
                      : label("Gửi thử dùng danh sách người nhận đã lưu.", "Testing uses saved recipients.")}</p>
                    <button type="button" disabled={!canTest} onClick={() => void handleTestChannel(ch.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border app-border app-bg-card px-2.5 py-1.5 font-semibold app-text-brand cursor-pointer disabled:cursor-not-allowed disabled:opacity-45">
                      <FiSend className="size-3.5" aria-hidden="true" />
                      {testingChannelId === ch.id ? label("Đang gửi thử...", "Testing...") : label(`Gửi thử ${ch.type}`, `Test ${ch.type}`)}
                    </button>
                  </div>
                </fieldset>
              );
            })}
            <div className="flex flex-wrap justify-between gap-2 border-t app-border pt-3">
              {!readOnly && !demoMode && (
                <button type="button" onClick={restoreLegacyRecipients} disabled={savingChannels || testingChannelId !== null}
                  className="inline-flex items-center gap-1.5 rounded-md border app-border px-3 py-2 text-xs font-bold app-text-brand cursor-pointer disabled:opacity-45">
                  <FiRotateCcw className="size-3.5" aria-hidden="true" />
                  {label("Lấy lại người nhận cũ", "Restore previous recipients")}
                </button>
              )}
              <button type="submit" disabled={!canEditChannels || !Object.keys(channelDrafts).length || savingChannels || testingChannelId !== null}
                className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45">
                <FiSave className="size-3.5" aria-hidden="true" />
                {savingChannels ? label("Đang lưu...", "Saving...") : label("Lưu cấu hình", "Save configuration")}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {ruleModalOpen && !readOnly && (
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

      {deletingRule && !readOnly && (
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
