import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { FiArrowLeft, FiUser, FiCheckCircle, FiXCircle, FiLock, FiUnlock, FiRefreshCw, FiEdit2, FiClock, FiShield } from "react-icons/fi";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminDataState } from "@/components/admin/AdminDataState";
import { useTranslation } from "react-i18next";
import { adminUserApi } from "@/services/adminUserApi";
import type { AdminUserDetailResponse } from "@/types";
import { PATHS } from "@/routes/paths";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { Badge } from "@/components/common/Badge";
import { EditUserProfileModal } from "./users/EditUserProfileModal";
import { accountRoleLabel, accountStatusLabel, formatAccountDate, isAccountStatus } from "./users/adminAccountLabels";
import { adminUserErrorMessage } from "./users/adminUserErrors";
import "@/components/blog/management/blogManagement.css";

const kycLabels: Record<string, string> = {
  UNVERIFIED: "Chưa có KYC",
  NOT_STARTED: "Chưa thực hiện KYC",
  PENDING: "KYC Chờ duyệt",
  APPROVED: "Đã xác minh KYC",
  REJECTED: "KYC bị từ chối",
  REQUIRES_UPDATE: "KYC cần bổ sung",
  REVOKED: "KYC bị thu hồi",
  EXPIRED: "KYC đã hết hạn",
};

const genderLabels: Record<string, string> = {
  MALE: "Nam",
  FEMALE: "Nữ",
  OTHER: "Khác",
  PREFER_NOT_TO_SAY: "Không muốn tiết lộ",
};

/** Trang chi tiết một người dùng cho quản trị viên: thông tin tài khoản, trạng thái và thao tác khóa hoặc mở khóa. */
export default function AdminUserDetail() {
  const { t } = useTranslation();
  const { userId } = useParams<{ userId: string }>();
  const [result, setResult] = useState<{ routeId: string; user: AdminUserDetailResponse } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState<{ routeId: string; message: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ id: string; status: "ACTIVE" | "INACTIVE" } | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const user = result && result.routeId === userId ? result.user : null;
  const refresh = () => setRefreshKey(key => key + 1);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await adminUserApi.getUserDetail(userId);
        if (active) setResult({ routeId: userId, user: data });
      } catch {
        if (active) setError({ routeId: userId, message: t("Lỗi tải thông tin người dùng.") });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [userId, refreshKey, t]);

  const handleUpdateStatus = async () => {
    if (!statusTarget || savingStatus) return;
    const { id, status } = statusTarget;
    setSavingStatus(true);
    try {
      await adminUserApi.updateUserStatus(id, status);
      toast.success(t(status === "ACTIVE" ? "Đã mở khóa tài khoản thành công!" : "Đã khóa tài khoản thành công!"));
      setStatusTarget(null);
      refresh();
    } catch (cause) {
      toast.error(adminUserErrorMessage(cause, t, t("Không thể cập nhật trạng thái tài khoản.")));
    } finally {
      setSavingStatus(false);
    }
  };

  const backBtn = (
    <Link to={PATHS.ADMIN_USER_MANAGEMENT} className="inline-flex min-h-9 items-center gap-2 rounded-md border app-border app-bg-card px-4 text-sm font-semibold app-text-main transition-colors hover:bg-slate-50 dark:hover:bg-slate-800">
      <FiArrowLeft /> {t("Quay lại")}
    </Link>
  );

  if (loading && !user) return <div className="space-y-6"><AdminPageHeader title={t("Chi tiết người dùng")} actions={backBtn} /><AdminDataState state="loading" /></div>;
  if (error && error.routeId === userId) return <div className="space-y-6"><AdminPageHeader title={t("Chi tiết người dùng")} actions={backBtn} /><AdminDataState state="error" message={error.message} onRetry={refresh} /></div>;
  if (!user) return <div className="space-y-6"><AdminPageHeader title={t("Chi tiết người dùng")} actions={backBtn} /><AdminDataState state="empty" message={t("Không tìm thấy người dùng này.")} /></div>;

  const nextStatus = user.status === "ACTIVE" ? "INACTIVE" : isAccountStatus(user.status) ? "ACTIVE" : null;
  const statusAction = t(statusTarget?.status === "INACTIVE" ? "Khóa tài khoản" : "Mở khóa");
  const kycLabel = t(kycLabels[user.ekycStatus] ?? (user.ekycStatus || "—"));

  return (
    <div className="space-y-6">
      <AdminPageHeader 
        title={t("Chi tiết người dùng")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {backBtn}
            <button type="button" onClick={refresh} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-md border app-border app-bg-card px-4 text-sm font-semibold app-text-main transition-colors hover:bg-slate-50 dark:hover:bg-slate-800">
              <FiRefreshCw /> {t("Làm mới")}
            </button>
            <button type="button" onClick={() => setEditingId(user.id)} className="blog-management-control blog-management-button">
              <FiEdit2 aria-hidden="true" /> {t("Sửa thông tin")}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          {/* Thẻ thông tin chính */}
          <section className="rounded-xl shadow-xs border app-border app-bg-card p-6 flex flex-col items-center text-center">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="w-24 h-24 rounded-full object-cover border-4 app-border mb-4" />
            ) : (
              <div className="w-24 h-24 rounded-full app-bg-subnav flex items-center justify-center text-slate-400 mb-4 border-4 app-border">
                <FiUser className="w-10 h-10" />
              </div>
            )}
            <h2 className="text-xl font-bold app-text-main">{user.fullName || t("Người dùng")}</h2>
            <p className="text-slate-500 dark:text-slate-400 mt-1">{user.email}</p>
            
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Badge variant={user.status === "ACTIVE" ? "success" : isAccountStatus(user.status) ? "danger" : "secondary"}>
                {t(accountStatusLabel(user.status))}
              </Badge>
            </div>
            {nextStatus && (
              <div className="mt-6 w-full border-t app-border pt-6">
                <button type="button" onClick={() => setStatusTarget({ id: user.id, status: nextStatus })}
                  className={nextStatus === "INACTIVE"
                    ? "inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rose-600 bg-rose-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:border-rose-700 hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:border-rose-500 dark:bg-rose-600 dark:hover:bg-rose-500"
                    : "blog-management-control blog-management-button w-full justify-center"}>
                  {nextStatus === "INACTIVE" ? <FiLock aria-hidden="true" /> : <FiUnlock aria-hidden="true" />}
                  {t(nextStatus === "INACTIVE" ? "Khóa tài khoản" : "Mở khóa")}
                </button>
              </div>
            )}
          </section>

          {/* Thông tin bổ sung */}
          <section className="rounded-xl shadow-xs border app-border app-bg-card p-5 space-y-4">
            <h3 className="font-bold app-text-main text-sm uppercase tracking-wider">{t("Thông tin tài khoản")}</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between border-b app-border pb-2">
                <span className="app-text-muted">{t("Vai trò")}</span>
                <div className="flex flex-col items-end gap-1">
                  {user.roles?.length ? user.roles.map(role => <span key={role} className="font-medium app-text-main">{t(accountRoleLabel(role))}</span>) : "—"}
                </div>
              </div>
              <div className="flex justify-between border-b app-border pb-2">
                <span className="app-text-muted">{t("Tham gia lúc")}</span>
                <span className="font-medium app-text-main flex items-center gap-1">
                  <FiClock className="w-3 h-3" />
                  {formatAccountDate(user.createdAt)}
                </span>
              </div>
              <div className="flex justify-between pb-1">
                <span className="app-text-muted">{t("Lần đăng nhập cuối")}</span>
                <span className="font-medium app-text-main">
                  {formatAccountDate(user.lastLoginAt)}
                </span>
              </div>
            </div>
          </section>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {/* Thông tin chung */}
          <section className="rounded-xl shadow-xs border app-border app-bg-card overflow-hidden">
            <div className="app-bg-subnav border-b app-border p-4">
              <h3 className="font-bold app-text-main">{t("Thông tin liên hệ & Cá nhân")}</h3>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8 text-sm">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Email")}</span>
                <p className="font-medium app-text-main">{user.email || "-"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Số điện thoại")}</span>
                <p className="font-medium app-text-main">{user.phoneNumber || "-"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Giới tính")}</span>
                <p className="font-medium app-text-main">
                  {t(genderLabels[user.gender] ?? (user.gender || "—"))}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("ID người dùng")}</span>
                <p className="break-all font-mono text-xs font-medium app-text-main">{user.id}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Keycloak ID")}</span>
                <p className="font-medium app-text-main break-all font-mono text-xs">{user.keycloakId || "—"}</p>
              </div>
            </div>
          </section>

          {/* Thông tin eKYC */}
          <section className="rounded-xl shadow-xs border app-border app-bg-card overflow-hidden">
            <div className="app-bg-subnav border-b app-border p-4 flex items-center justify-between">
              <h3 className="font-bold app-text-main flex items-center gap-2">
                <FiShield /> {t("Hồ sơ eKYC")}
              </h3>
              <Badge variant={user.ekycStatus === "APPROVED" ? "success" : user.ekycStatus === "PENDING" ? "warning" : "secondary"}>
                {kycLabel}
              </Badge>
            </div>
            {user.ekycStatus && user.ekycStatus !== "UNVERIFIED" && user.ekycStatus !== "NOT_STARTED" ? (
              <div className="p-5 space-y-6 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Tên hợp pháp (Legal Name)")}</span>
                    <p className="font-medium app-text-main">{user.ekycLegalName || "-"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Ngày sinh")}</span>
                    <p className="font-medium app-text-main">{user.ekycBirthDate || "-"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Loại giấy tờ")}</span>
                    <p className="font-medium app-text-main">{user.ekycDocumentType || "-"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Số giấy tờ")}</span>
                    <p className="font-medium app-text-main font-mono">{user.ekycDocumentNumber || "-"}</p>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Địa chỉ thường trú")}</span>
                    <p className="font-medium app-text-main">{user.ekycAddress || "-"}</p>
                  </div>
                  {user.ekycApprovedAt && (
                    <div className="space-y-1 sm:col-span-2 border-t app-border pt-4 mt-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Thời gian duyệt KYC")}</span>
                      <p className="font-medium app-text-main flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <FiCheckCircle className="w-4 h-4" />
                        {formatAccountDate(user.ekycApprovedAt, "dd/MM/yyyy HH:mm:ss")}
                      </p>
                    </div>
                  )}
                </div>

                <div className="border-t app-border pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">{t("Ảnh mặt trước")}</span>
                    {user.ekycFrontImageUrl ? (
                      <div className="aspect-[3/2] w-full max-w-[300px] rounded-lg border app-border overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img src={user.ekycFrontImageUrl} alt="Front" className="w-full h-full object-cover" />
                      </div>
                    ) : <span className="app-text-muted italic">{t("Không có dữ liệu")}</span>}
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">{t("Ảnh mặt sau")}</span>
                    {user.ekycBackImageUrl ? (
                      <div className="aspect-[3/2] w-full max-w-[300px] rounded-lg border app-border overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img src={user.ekycBackImageUrl} alt="Back" className="w-full h-full object-cover" />
                      </div>
                    ) : <span className="app-text-muted italic">{t("Không có dữ liệu")}</span>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 flex flex-col items-center">
                <FiXCircle className="w-8 h-8 mb-3 opacity-20" />
                <p>{t("Người dùng này chưa thực hiện định danh KYC.")}</p>
              </div>
            )}
          </section>

          {/* Thông tin tài chính và kinh doanh (nếu có) */}
          {(user.bankName || user.bankBranch || user.bankAccountName || user.bankAccountNumber || user.businessType || user.taxCode || user.taxName || user.taxAddress) && (
            <section className="rounded-xl shadow-xs border app-border app-bg-card overflow-hidden">
              <div className="app-bg-subnav border-b app-border p-4">
                <h3 className="font-bold app-text-main">{t("Thông tin tài chính & Doanh nghiệp")}</h3>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8 text-sm">
                {(user.bankName || user.bankBranch) && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Ngân hàng")}</span>
                    <p className="font-medium app-text-main">{[user.bankName, user.bankBranch].filter(Boolean).join(" – ")}</p>
                  </div>
                )}
                {user.bankAccountNumber && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Số tài khoản")}</span>
                    <p className="font-medium app-text-main font-mono">{user.bankAccountNumber}</p>
                  </div>
                )}
                {user.bankAccountName && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Chủ tài khoản")}</span>
                    <p className="font-medium app-text-main">{user.bankAccountName}</p>
                  </div>
                )}
                <div className="sm:col-span-2 border-t app-border my-2"></div>
                {user.businessType && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Loại hình kinh doanh")}</span>
                    <p className="font-medium app-text-main">{user.businessType}</p>
                  </div>
                )}
                {user.taxCode && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Mã số thuế")}</span>
                    <p className="font-medium app-text-main font-mono">{user.taxCode}</p>
                  </div>
                )}
                {user.taxName && (
                  <div className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Tên đơn vị nộp thuế")}</span>
                    <p className="font-medium app-text-main">{user.taxName}</p>
                  </div>
                )}
                {user.taxAddress && (
                  <div className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("Địa chỉ đăng ký kinh doanh")}</span>
                    <p className="font-medium app-text-main">{user.taxAddress}</p>
                  </div>
                )}
              </div>
            </section>
          )}

        </div>
      </div>
      {editingId === user.id && (
        <EditUserProfileModal user={user} onClose={() => setEditingId(null)}
          onSaved={() => { setEditingId(null); refresh(); }} />
      )}
      {statusTarget?.id === user.id && (
        <AdminConfirmModal title={statusAction} subtitle={user.email} confirmText={statusAction}
          cancelText={t("Hủy")} isDanger={statusTarget.status === "INACTIVE"} pending={savingStatus}
          onClose={() => setStatusTarget(null)} onConfirm={handleUpdateStatus} />
      )}
    </div>
  );
}
