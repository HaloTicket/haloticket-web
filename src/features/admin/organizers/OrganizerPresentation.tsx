import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { Badge } from "@/components/common/Badge";
import { PATHS } from "@/routes/paths";
import { adminOrganizerApi, type AdminOrganizer, type AdminOrganizerDetail, type OrganizerStatus } from "@/services/adminOrganizerApi";

export function OrganizerHeader({ detail = false, children }: { detail?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <header className="space-y-2.5">
      <nav aria-label={t("Đường dẫn điều hướng")} className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className="text-brand-primary">{t("Quản lý người dùng")}</span>
        <span aria-hidden="true" className="app-text-muted">/</span>
        <span aria-current={pathname === PATHS.ADMIN_ORGANIZERS ? "page" : undefined}>{t("Quản lý Ban tổ chức")}</span>
        {detail && <><span aria-hidden="true" className="app-text-muted">/</span><span aria-current="page">{t("Chi tiết Ban tổ chức")}</span></>}
      </nav>
      <div className="space-y-0.5">
        <h1 className="blog-management-page-title">{t(detail ? "Chi tiết Ban tổ chức" : "Quản lý Ban tổ chức")}</h1>
        {!detail && <p className="text-sm app-text-muted">{t("Quản lý thông tin, thành viên và trạng thái hoạt động của các Ban tổ chức trên hệ thống.")}</p>}
        {children}
      </div>
    </header>
  );
}

export function OrganizerLogo({ logoUrl }: Pick<AdminOrganizer, "logoUrl">) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return <span className="organizer-logo" aria-hidden="true">
    {logoUrl && failedUrl !== logoUrl && <img src={logoUrl} alt="" loading="lazy" onError={() => setFailedUrl(logoUrl)} />}
  </span>;
}

export function OrganizerStatusBadge({ status }: { status: OrganizerStatus }) {
  const { t } = useTranslation();
  return <Badge variant={status === "SUSPENDED" ? "danger" : "success"} className="whitespace-nowrap">
    {t(status === "SUSPENDED" ? "Đình chỉ" : "Hoạt động")}
  </Badge>;
}

export function OrganizerDecisionDialog({ detail, onClose, onChanged }: {
  detail: AdminOrganizerDetail;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const suspend = detail.organizer.status === "ACTIVE";
  const action = suspend ? "suspend" : "restore";
  const title = t(suspend ? "Đình chỉ hoạt động" : "Khôi phục hoạt động");
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const disabled = !reason.trim() || (suspend && !acknowledged);

  async function confirm() {
    if (pending || disabled) return;
    setPending(true);
    setError(false);
    try {
      await adminOrganizerApi.decide(detail.organizer.id, action, reason.trim(), acknowledged);
      toast.success(t(suspend ? "Đã đình chỉ Ban tổ chức." : "Đã khôi phục hoạt động của Ban tổ chức."));
      onChanged();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <AdminConfirmModal title={title} subtitle={detail.organizer.name || "—"} confirmText={t(suspend ? "Xác nhận đình chỉ" : "Xác nhận khôi phục")}
      isDanger={suspend} cancelText={t("Hủy")} confirmDisabled={disabled} pending={pending} onClose={onClose} onConfirm={() => void confirm()}>
      <div className="space-y-3 text-sm">
        <p>{t("Chủ sở hữu")} · {detail.organizer.owner.name || detail.organizer.owner.email || "—"}</p>
        {suspend && <dl className="grid grid-cols-2 gap-2 rounded-lg border app-border app-bg-page p-3">
          {([
            ["Thành viên bị ảnh hưởng", detail.impact.members], ["Sự kiện đang mở bán", detail.impact.onSale],
            ["Sự kiện đang diễn ra", detail.impact.ongoing], ["Sự kiện chờ kiểm duyệt", detail.impact.pending],
          ] as const).map(([label, value]) => <div key={label}><dt className="app-text-muted">{t(label)}</dt><dd className="font-semibold">{value}</dd></div>)}
        </dl>}
        <p className="app-text-muted">{t(suspend
          ? "Đình chỉ sẽ chặn các thao tác vận hành và lượt mua vé mới của tổ chức này. Vé đã phát hành và các yêu cầu rút tiền hiện có vẫn được giữ."
          : "Khôi phục quyền vận hành của Ban tổ chức. Các sự kiện bị tạm dừng bán vé cần được mở lại riêng.")}</p>
        <label className="block space-y-1">
          <span className="font-semibold">{t(suspend ? "Lý do đình chỉ" : "Lý do khôi phục")} <span aria-hidden="true">*</span></span>
          <textarea className="blog-management-control w-full min-h-24 resize-y px-3 py-2" required maxLength={2000}
            value={reason} disabled={pending} onChange={event => setReason(event.target.value)} />
        </label>
        {suspend && <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={acknowledged} disabled={pending} onChange={event => setAcknowledged(event.target.checked)} />
          {t("Tôi đã kiểm tra và xác nhận phạm vi ảnh hưởng.")}
        </label>}
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{t("Không thể cập nhật trạng thái Ban tổ chức. Vui lòng thử lại.")}</p>}
      </div>
    </AdminConfirmModal>
  );
}
