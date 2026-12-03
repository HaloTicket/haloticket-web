import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import type { BlogModerationRequest } from "@/types/blog";

function BlogFeaturedApproval({ checked, disabled, onChange }: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2 rounded-xl border app-border app-bg-page p-3 text-sm">
      <p className="app-text-muted">{t("Ban tổ chức đã yêu cầu hiển thị bài viết nổi bật.")}</p>
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" checked={checked} disabled={disabled}
          className="size-4 accent-brand-primary" onChange={(event) => onChange(event.target.checked)} />
        {t("Đưa bài vào mục nổi bật")}
      </label>
    </div>
  );
}

type ApprovalOptions = Pick<BlogModerationRequest, "featured" | "confirmHighRisk" | "overrideReason">;

export function BlogApprovalDialog({ subtitle, confirmText, featuredRequested, highRisk, pending, onClose, onConfirm }: {
  subtitle: string;
  confirmText: string;
  featuredRequested?: boolean | null;
  highRisk?: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (options: ApprovalOptions) => void;
}) {
  const { t } = useTranslation();
  const [featured, setFeatured] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const trimmedReason = overrideReason.trim();

  return (
    <AdminConfirmModal title={t("Phê duyệt và xuất bản phiên bản này?")} subtitle={subtitle}
      confirmText={confirmText} cancelText={t("Hủy bỏ")} isDanger={Boolean(highRisk)} pending={pending}
      confirmDisabled={highRisk && (!confirmed || !trimmedReason)} onClose={onClose}
      onConfirm={() => onConfirm({
        ...(featuredRequested && featured ? { featured: true } : {}),
        ...(highRisk ? { confirmHighRisk: true, overrideReason: trimmedReason } : {}),
      })}>
      <div className="space-y-3">
        {featuredRequested && <BlogFeaturedApproval checked={featured} disabled={pending} onChange={setFeatured} />}
        {highRisk && (
          <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50/80 p-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-bold">{t("blog.risk.highWarning")}</p>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand-primary" checked={confirmed}
                disabled={pending} onChange={(event) => setConfirmed(event.target.checked)} />
              {t("blog.risk.confirmHigh")}
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">{t("blog.risk.overrideReason")}</span>
              <textarea required rows={3} maxLength={2000} disabled={pending} value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
                className="w-full rounded-lg border app-border app-bg-card px-2.5 py-2 app-text-main" />
            </label>
          </div>
        )}
      </div>
    </AdminConfirmModal>
  );
}
