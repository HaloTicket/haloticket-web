import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";

const DEFAULT_REASON_PRESETS = [
  "Nội dung chưa phù hợp với chính sách nền tảng HaloTicket",
  "Thông tin sự kiện chưa chính xác hoặc gây hiểu nhầm",
  "Hình ảnh không đạt chất lượng hoặc vi phạm bản quyền",
  "Chứa liên kết không an toàn hoặc nội dung spam",
];

export interface BlogRejectionDialogProps {
  title: string;
  subtitle?: string;
  confirmText?: string;
  presets?: string[];
  pending?: boolean;
  isDanger?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

/**
 * Hộp thoại nhập lý do bắt buộc (tối thiểu 3 ký tự) dùng cho Admin từ chối bài viết
 * hoặc ngừng công khai bài viết vi phạm.
 */
export const BlogRejectionDialog: React.FC<BlogRejectionDialogProps> = ({
  title,
  subtitle,
  confirmText,
  presets = DEFAULT_REASON_PRESETS,
  pending = false,
  isDanger = true,
  onClose,
  onConfirm,
}) => {
  const { t } = useTranslation();
  const [selectedPreset, setSelectedPreset] = useState<string>("");
  const [detail, setDetail] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const combinedReason = [selectedPreset, detail.trim()].filter(Boolean).join(" — ").trim();

  const handleConfirm = () => {
    if (combinedReason.length < 3) {
      setError(t("Vui lòng chọn nhóm lý do hoặc nhập chi tiết tối thiểu 3 ký tự."));
      return;
    }
    if (combinedReason.length > 2000) {
      setError(t("Lý do không được vượt quá 2000 ký tự."));
      return;
    }
    setError(null);
    onConfirm(combinedReason);
  };

  return (
    <AdminConfirmModal
      title={title}
      subtitle={subtitle}
      confirmText={confirmText ?? t("Xác nhận từ chối")}
      cancelText={t("Hủy bỏ")}
      isDanger={isDanger}
      pending={pending}
      onClose={onClose}
      onConfirm={handleConfirm}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <span className="block text-xs font-bold uppercase tracking-wider app-text-muted">
            {t("Nhóm lý do phổ biến")}
          </span>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => {
              const active = selectedPreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setSelectedPreset(active ? "" : preset);
                    setError(null);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? isDanger
                        ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                        : "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                      : isDanger
                        ? "app-border app-bg-subnav app-text-main hover:border-rose-400"
                        : "app-border app-bg-subnav app-text-main hover:border-blue-400"
                  }`}
                >
                  {t(preset)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="blog-rejection-reason"
            className="block text-xs font-bold app-text-main"
          >
            {t("Giải thích chi tiết")} <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="blog-rejection-reason"
            rows={4}
            maxLength={1800}
            disabled={pending}
            value={detail}
            onChange={(e) => {
              setDetail(e.target.value);
              setError(null);
            }}
            placeholder={t("Nhập lý do cụ thể để Ban tổ chức nắm rõ và chỉnh sửa lại bài viết...")}
            className="w-full rounded-xl border app-border app-bg-card px-3 py-2.5 text-sm app-text-main focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
      </div>
    </AdminConfirmModal>
  );
};

export default BlogRejectionDialog;
