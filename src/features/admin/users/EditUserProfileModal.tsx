import { useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { adminUserApi } from "@/services/adminUserApi";
import type { AdminAccountStatus, AdminUserListItem } from "@/types";
import { accountRoleLabel, accountStatusLabel, ACCOUNT_STATUS_LABELS, isAccountStatus } from "./adminAccountLabels";
import { adminUserErrorMessage } from "./adminUserErrors";
import { ASSIGNABLE_ROLES, VN_PHONE_PATTERN } from "./roleOptions";

interface Props {
  user: Pick<AdminUserListItem, "id" | "email" | "fullName" | "phoneNumber" | "roles" | "status">;
  onClose: () => void;
  onSaved: () => void;
}

const compactPhone = (value: string) => value.replace(/[\s.\-()]/g, "");

export function EditUserProfileModal({ user, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const originalRoles = user.roles ?? [];
  const [fullName, setFullName] = useState(user.fullName ?? "");
  const [phoneNumber, setPhoneNumber] = useState(user.phoneNumber ?? "");
  const [roles, setRoles] = useState(originalRoles);
  const [status, setStatus] = useState<AdminAccountStatus | "">(() => isAccountStatus(user.status) ? user.status : "");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = fullName.trim();
  const phone = compactPhone(phoneNumber);
  const nameChanged = name !== (user.fullName ?? "").trim();
  const phoneChanged = phone !== compactPhone(user.phoneNumber ?? "");
  const rolesChanged = roles.length !== originalRoles.length || roles.some(role => !originalRoles.includes(role));
  const statusChanged = Boolean(status && status !== user.status);
  const changed = nameChanged || phoneChanged || rolesChanged || statusChanged;
  const showLockReason = statusChanged && status !== "ACTIVE";
  const roleOptions = [...new Set([...ASSIGNABLE_ROLES, ...originalRoles])];
  const roleNames = (values: string[]) => values.map(value => t(accountRoleLabel(value))).join(", ") || "—";

  const save = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await adminUserApi.updateUserProfile(user.id, {
        ...(nameChanged ? { fullName: name } : {}),
        ...(phoneChanged ? { phoneNumber: phone } : {}),
        ...(rolesChanged ? { roles } : {}),
        ...(statusChanged && status ? { status } : {}),
        ...(showLockReason && reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success(t("Đã cập nhật thông tin người dùng."));
      onSaved();
    } catch (cause) {
      setConfirming(false);
      setError(adminUserErrorMessage(cause, t, t("Không thể cập nhật thông tin người dùng.")));
    } finally {
      setPending(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || confirming || !changed) return;
    if (nameChanged && (name.length < 2 || name.length > 100)) {
      setError(t("Họ tên phải từ 2 đến 100 ký tự."));
      return;
    }
    if (phoneChanged && phone && !VN_PHONE_PATTERN.test(phone)) {
      setError(t("Số điện thoại không hợp lệ (ví dụ 0912345678)."));
      return;
    }
    if (rolesChanged && roles.length === 0) {
      setError(t("Cần chọn ít nhất một vai trò."));
      return;
    }
    if (rolesChanged || statusChanged) {
      setConfirming(true);
    } else {
      void save();
    }
  };

  return (
    <>
      <AdminModal title={t("Sửa thông tin người dùng")} subtitle={user.email} onClose={onClose} pending={pending} maxWidth="md">
        <form onSubmit={submit} className="space-y-4">
          <label className="grid gap-1.5 text-xs font-semibold app-text-main">
            {t("Họ và tên")}
            <input autoComplete="off" value={fullName} maxLength={100} disabled={pending}
              className="blog-management-control w-full" onChange={event => { setFullName(event.target.value); setError(null); }} />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold app-text-main">
            {t("Số điện thoại")}
            <input type="tel" autoComplete="off" value={phoneNumber} maxLength={40} disabled={pending}
              className="blog-management-control w-full" onChange={event => { setPhoneNumber(event.target.value); setError(null); }} />
          </label>
          <fieldset disabled={pending} className="grid gap-1.5">
            <legend className="mb-1.5 text-xs font-semibold app-text-main">{t("Vai trò")}</legend>
            <details className="group">
              <summary className="blog-management-control flex cursor-pointer list-none items-center justify-between gap-2 app-text-main">
                <span className="truncate" title={roleNames(roles)}>{roles.length ? roleNames(roles) : t("Chọn vai trò")}</span>
                <ChevronDown size={14} className="shrink-0 app-text-muted group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="blog-management-panel mt-1 grid gap-2 p-2.5">
                {roleOptions.map(role => (
                  <label key={role} className="flex items-center gap-2 text-sm app-text-main">
                    <input type="checkbox" className="accent-(--color-brand-primary)" checked={roles.includes(role)}
                      disabled={!ASSIGNABLE_ROLES.some(option => option === role) && !roles.includes(role)}
                      onChange={() => {
                        setRoles(current => current.includes(role) ? current.filter(value => value !== role) : [...current, role]);
                        setError(null);
                      }} />
                    {t(accountRoleLabel(role))}
                  </label>
                ))}
              </div>
            </details>
          </fieldset>
          <label className="grid gap-1.5 text-xs font-semibold app-text-main">
            {t("Trạng thái")}
            <select value={status} disabled={pending} className="blog-management-control w-full"
              onChange={event => {
                if (isAccountStatus(event.target.value)) setStatus(event.target.value);
                setError(null);
              }}>
              {status === "" && <option value="" disabled>{t(accountStatusLabel(user.status))}</option>}
              {Object.entries(ACCOUNT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          {error && <p role="alert" className="text-xs font-medium text-(--color-danger)">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={onClose} className="blog-management-control blog-management-button">{t("Hủy")}</button>
            <button type="submit" disabled={pending || !changed} className="blog-management-control blog-management-button blog-management-create">
              {t("Lưu thay đổi")}
            </button>
          </div>
        </form>
      </AdminModal>
      {confirming && (
        <AdminConfirmModal title={t("Xác nhận thay đổi tài khoản?")} subtitle={user.email}
          confirmText={t("Lưu thay đổi")} cancelText={t("Hủy")} pending={pending}
          isDanger={showLockReason || (originalRoles.includes("ADMIN") && !roles.includes("ADMIN"))}
          onClose={() => setConfirming(false)} onConfirm={save} maxWidth="max-w-md">
          <dl className="space-y-2 text-sm app-text-main">
            {rolesChanged && <div><dt className="font-semibold">{t("Vai trò")}</dt><dd>{roleNames(originalRoles)} → {roleNames(roles)}</dd></div>}
            {statusChanged && <div><dt className="font-semibold">{t("Trạng thái")}</dt><dd>{t(accountStatusLabel(user.status))} → {t(accountStatusLabel(status))}</dd></div>}
          </dl>
          {showLockReason && (
            <label className="mt-4 grid gap-1.5 text-xs font-semibold app-text-main">
              {t("Lý do (không bắt buộc)")}
              <textarea value={reason} maxLength={500} rows={3} disabled={pending} onChange={event => setReason(event.target.value)}
                className="w-full rounded-lg border app-border app-bg-card px-3 py-2 text-sm" />
            </label>
          )}
        </AdminConfirmModal>
      )}
    </>
  );
}
