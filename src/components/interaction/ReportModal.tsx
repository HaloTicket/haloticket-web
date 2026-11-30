import { useTranslation } from "react-i18next";
import React, { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FiFlag, FiX } from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import type { ReportReason, ReportTargetType } from "@/types/interaction";
import { REPORT_REASON_OPTIONS } from "./interactionHelpers";

interface ReportModalProps {
  open: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetPreview?: string;
  onClose: () => void;
  onReported?: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  targetType,
  targetId,
  targetPreview,
  onClose,
  onReported,
}) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReportReason>("SPAM");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await interactionApi.createReport({
        targetType,
        targetId,
        reason,
        description: description.trim() || undefined,
      });
      toast.success(t("Đã gửi báo cáo vi phạm để quản trị viên xem xét."));
      setDescription("");
      setReason("SPAM");
      onReported?.();
      onClose();
    } catch (err) {
      const msg = getInteractionErrorMessage(err, t("Không thể gửi báo cáo lúc này."));
      setError(msg);
      toast.error(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border app-border app-bg-card p-5 sm:p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                <FiFlag className="w-4 h-4" />
              </div>
              <div>
                <Dialog.Title className="text-base font-extrabold app-text-main">
                  {t("Báo cáo vi phạm")}
                </Dialog.Title>
                <Dialog.Description className="text-xs app-text-muted">
                  {t("Chọn lý do phù hợp để đội ngũ HaloTicket kiểm duyệt.")}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("Đóng")}
                className="p-1.5 rounded-lg app-text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          {targetPreview && (
            <div className="mt-3 rounded-xl border app-border bg-slate-50 dark:bg-slate-800/50 px-3 py-2 text-xs app-text-sub line-clamp-2">
              {targetPreview}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {REPORT_REASON_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                    reason === opt.value
                      ? "border-blue-500 bg-blue-50/70 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                      : "app-border app-text-main hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={opt.value}
                    checked={reason === opt.value}
                    onChange={() => setReason(opt.value)}
                    className="accent-blue-600"
                  />
                  <span>{t(opt.label)}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold app-text-sub mb-1.5">
                {t("Mô tả chi tiết (không bắt buộc)")}
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={t("Cung cấp thêm thông tin giúp quản trị viên xử lý chính xác hơn...")}
                className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs sm:text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border app-border text-xs sm:text-sm font-bold app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t("Hủy")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {submitting ? t("Đang gửi...") : t("Gửi báo cáo")}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default ReportModal;
