import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { BlogRejectionDialog } from "@/components/blog/management/BlogRejectionDialog";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { mapBlogErrorMessage } from "@/utils/blogManagement";

export interface BlogDecision {
  revisionId: string;
  version: number;
  title: string;
  approve: boolean;
  featuredRequested?: boolean | null;
}

export function BlogFeaturedApproval({ checked, disabled, onChange }: {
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

export function AdminBlogModerationDecision({ decision, onClose, onRefresh }: {
  decision: BlogDecision;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [approveFeatured, setApproveFeatured] = useState(false);

  const moderate = async (reason?: string) => {
    if (pending) return;
    setPending(true);
    const { revisionId, version: expectedVersion, approve } = decision;
    try {
      if (approve) {
        await blogManagementApi.adminApproveRevision(revisionId, {
          expectedVersion,
          ...(decision.featuredRequested && approveFeatured ? { featured: true } : {}),
        });
      } else {
        await blogManagementApi.adminRejectRevision(revisionId, { expectedVersion, reason });
      }
      toast.success(t(approve ? "Đã phê duyệt và xuất bản phiên bản bài viết." : "Đã từ chối phiên bản bài viết và gửi thông báo cho Ban tổ chức."));
      onClose();
      onRefresh();
    } catch (error) {
      const info = extractBlogApiError(error);
      toast.error(mapBlogErrorMessage(info.code, info.message));
      if (info.isConflict) {
        onClose();
        onRefresh();
      }
    } finally {
      setPending(false);
    }
  };

  if (decision.approve) {
    return (
      <AdminConfirmModal title={t("Phê duyệt và xuất bản phiên bản này?")} subtitle={decision.title}
        confirmText={t("Duyệt và xuất bản")} cancelText={t("Hủy bỏ")} isDanger={false} pending={pending}
        onClose={onClose} onConfirm={() => void moderate()}>
        {decision.featuredRequested && <BlogFeaturedApproval checked={approveFeatured} disabled={pending} onChange={setApproveFeatured} />}
      </AdminConfirmModal>
    );
  }

  return (
    <BlogRejectionDialog title={t("Từ chối phiên bản bài viết")} subtitle={decision.title}
      confirmText={t("Xác nhận từ chối")} pending={pending}
      onClose={onClose} onConfirm={(reason) => void moderate(reason)} />
  );
}
