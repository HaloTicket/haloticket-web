import { useState } from "react";
import { FiBell } from "react-icons/fi";
import { AdminModal } from "@/components/admin/AdminModal";
import { CustomSelect } from "@/components/common/CustomSelect";
import type {
  AlertChannelRow,
  AlertRuleInput,
  AlertRuleRow,
  AlertSignal,
  MonitoredServiceRow,
} from "@/types/monitoring";
import { ALERT_SIGNAL_OPTIONS, useMonitoringLabel } from "./monitoringUtils";

interface AlertRuleModalProps {
  rule: AlertRuleRow | null;
  servicesCatalog: MonitoredServiceRow[];
  channels: AlertChannelRow[];
  pending: boolean;
  onClose: () => void;
  onSubmit: (input: AlertRuleInput) => Promise<void>;
}

const ALLOWED_INTERVALS = ["30", "60", "120", "300"] as const;
const ALLOWED_SEVERITIES = ["critical", "high", "warning", "medium", "info"] as const;

function normalizeRuleInterval(raw?: number | null): string {
  const str = raw != null ? String(raw) : "60";
  return (ALLOWED_INTERVALS as readonly string[]).includes(str) ? str : "60";
}

function normalizeRuleSeverity(raw?: string | null): string {
  const lower = (raw ?? "").trim().toLowerCase();
  if (lower === "low") return "info";
  return (ALLOWED_SEVERITIES as readonly string[]).includes(lower) ? lower : "high";
}

export function AlertRuleModal({
  rule,
  servicesCatalog,
  channels,
  pending,
  onClose,
  onSubmit,
}: AlertRuleModalProps) {
  const { label } = useMonitoringLabel();
  const [name, setName] = useState(rule?.name ?? "");
  const [signal, setSignal] = useState<AlertSignal>(rule?.signal ?? "CPU_HIGH");
  const [serviceId, setServiceId] = useState<string>(rule?.serviceId ?? "ALL");
  const [threshold, setThreshold] = useState<string>(String(rule?.threshold ?? 85));
  const [durationSeconds, setDurationSeconds] = useState<string>(String(rule?.durationSeconds ?? 300));
  const [intervalSeconds, setIntervalSeconds] = useState<string>(() => normalizeRuleInterval(rule?.intervalSeconds));
  const [cooldownSeconds, setCooldownSeconds] = useState<string>(String(rule?.cooldownSeconds ?? 300));
  const [severity, setSeverity] = useState<string>(() => normalizeRuleSeverity(rule?.severity));
  const [enabled, setEnabled] = useState<boolean>(rule?.enabled ?? true);
  const [channelIds, setChannelIds] = useState<string[]>(rule?.channelIds ?? []);
  const [formError, setFormError] = useState<string | null>(null);

  const signalOptions = ALERT_SIGNAL_OPTIONS.map((item) => ({
    value: item.value,
    label: label(item.vi, item.en),
  }));

  const serviceOptions = [
    { value: "ALL", label: label("Toàn hệ thống", "All services") },
    ...servicesCatalog.map((s) => ({ value: s.id, label: s.name })),
  ];

  const toggleChannel = (id: string) => {
    setChannelIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const numThreshold = Number(threshold);
    const numDuration = Number(durationSeconds);
    const numInterval = Number(intervalSeconds);
    const numCooldown = Number(cooldownSeconds);
    if (!cleanName) {
      setFormError(label("Vui lòng nhập tên quy tắc.", "Please enter a rule name."));
      return;
    }
    if (!Number.isFinite(numThreshold) || !Number.isFinite(numDuration) || numDuration < 0) {
      setFormError(label("Ngưỡng hoặc thời gian duy trì không hợp lệ.", "Invalid threshold or duration."));
      return;
    }
    setFormError(null);
    await onSubmit({
      name: cleanName,
      signal,
      serviceId: serviceId === "ALL" ? null : serviceId,
      threshold: numThreshold,
      durationSeconds: Math.max(0, Math.round(numDuration)),
      intervalSeconds: (ALLOWED_INTERVALS as readonly string[]).includes(intervalSeconds) ? numInterval : 60,
      cooldownSeconds: Math.max(0, Math.round(Number.isFinite(numCooldown) ? numCooldown : 300)),
      severity: normalizeRuleSeverity(severity),
      enabled,
      channelIds,
    });
  };

  return (
    <AdminModal
      title={rule ? label("Chỉnh sửa quy tắc cảnh báo", "Edit Alert Rule") : label("Thêm quy tắc cảnh báo", "Create Alert Rule")}
      subtitle={label(
        "Quy tắc quản trị chỉ dùng tín hiệu cố định do máy chủ hỗ trợ (không dùng PromQL/LogQL tự do).",
        "Admin-owned rules use fixed server-supported signals only.",
      )}
      icon={<FiBell className="w-5 h-5" aria-hidden="true" />}
      onClose={onClose}
      pending={pending}
      maxWidth="lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {formError && (
          <p role="alert" className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-rose-700 dark:text-rose-300 font-semibold">
            {formError}
          </p>
        )}

        <div className="space-y-1">
          <label className="font-bold app-text-main block" htmlFor="alert-rule-name">
            {label("Tên quy tắc", "Rule Name")}
          </label>
          <input
            id="alert-rule-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={label("vd: CPU booking-service > 85%", "e.g. booking-service CPU > 85%")}
            className="w-full px-3 min-h-9 rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="font-bold app-text-main block">{label("Tín hiệu (Signal)", "Signal")}</span>
            <CustomSelect
              value={signal}
              onChange={(val) => setSignal(val as AlertSignal)}
              options={signalOptions}
            />
          </div>
          <div className="space-y-1">
            <span className="font-bold app-text-main block">{label("Dịch vụ áp dụng", "Target Service")}</span>
            <CustomSelect value={serviceId} onChange={setServiceId} options={serviceOptions} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="font-bold app-text-main block" htmlFor="alert-rule-threshold">
              {label("Ngưỡng", "Threshold")}
            </label>
            <input
              id="alert-rule-threshold"
              type="number"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full px-3 min-h-9 rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold app-text-main block" htmlFor="alert-rule-duration">
              {label("Duy trì (s)", "Duration (s)")}
            </label>
            <input
              id="alert-rule-duration"
              type="number"
              min={0}
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(e.target.value)}
              className="w-full px-3 min-h-9 rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
            />
          </div>
          <div className="space-y-1">
            <span className="font-bold app-text-main block">
              {label("Chu kỳ (s)", "Interval (s)")}
            </span>
            <CustomSelect
              value={intervalSeconds}
              onChange={setIntervalSeconds}
              options={ALLOWED_INTERVALS.map((val) => ({ value: val, label: `${val}s` }))}
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold app-text-main block" htmlFor="alert-rule-cooldown">
              {label("Cooldown (s)", "Cooldown (s)")}
            </label>
            <input
              id="alert-rule-cooldown"
              type="number"
              min={0}
              value={cooldownSeconds}
              onChange={(e) => setCooldownSeconds(e.target.value)}
              className="w-full px-3 min-h-9 rounded-md border app-border app-bg-subnav app-text-main outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div className="space-y-1">
            <span className="font-bold app-text-main block">{label("Mức độ", "Severity")}</span>
            <CustomSelect
              value={severity}
              onChange={setSeverity}
              options={[
                { value: "critical", label: label("Nghiêm trọng (critical)", "Critical (critical)") },
                { value: "high", label: label("Cao (high)", "High (high)") },
                { value: "warning", label: label("Cảnh báo (warning)", "Warning (warning)") },
                { value: "medium", label: label("Trung bình (medium)", "Medium (medium)") },
                { value: "info", label: label("Thông tin (info)", "Info (info)") },
              ]}
            />
          </div>
          <label className="inline-flex items-center gap-2 pt-4 font-semibold app-text-main cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            <span>{label("Bật quy tắc ngay", "Enable rule")}</span>
          </label>
        </div>

        {channels.length > 0 && (
          <div className="space-y-1.5">
            <span className="font-bold app-text-main block">{label("Kênh nhận cảnh báo", "Notification Channels")}</span>
            <div className="flex flex-wrap gap-2">
              {channels.map((ch) => (
                <label
                  key={ch.id}
                  className="inline-flex items-center gap-1.5 rounded-md border app-border app-bg-subnav px-2.5 py-1.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={channelIds.includes(ch.id)}
                    onChange={() => toggleChannel(ch.id)}
                    className="accent-blue-600"
                  />
                  <span className="font-semibold app-text-main">
                    {ch.type} ({ch.label})
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t app-border">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="px-4 min-h-9 rounded-md border app-border app-bg-subnav font-semibold app-text-main cursor-pointer"
          >
            {label("Hủy", "Cancel")}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="px-4 min-h-9 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {pending ? label("Đang lưu...", "Saving...") : label("Lưu quy tắc", "Save Rule")}
          </button>
        </div>
      </form>
    </AdminModal>
  );
}
