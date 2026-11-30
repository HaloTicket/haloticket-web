import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AdminModal } from "@/components/admin/AdminModal";
import {
  FiCheckCircle,
  FiEdit2,
  FiExternalLink,
  FiUploadCloud,
  FiUsers,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage } from "@/services/interactionApi";
import {
  organizerProfileApi,
  type OrganizationPayload,
} from "@/services/organizerProfileApi";
import { mediaApi } from "@/services/mediaApi";
import { PATHS } from "@/routes/paths";
import type { MyOrganizationItem } from "@/types/interaction";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Chủ sở hữu",
  ADMIN: "Quản trị viên",
  MANAGER: "Quản lý",
  STAFF: "Nhân viên",
  PLATFORM_ADMIN: "Quản trị nền tảng",
};

function OrganizationImageField({ label, asset, image, disabled, onChange }: {
  label: string;
  asset: string;
  image?: string;
  disabled: boolean;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-bold app-text-sub">{label}</p>
      <input ref={input} type="file" hidden aria-label={label} accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={onChange} />
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-dashed app-border app-bg-page p-2.5 text-left hover:border-brand-primary focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-60"
      >
        {image ? (
          <img src={image} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
        ) : (
          <FiUploadCloud className="size-5 shrink-0 app-text-brand" aria-hidden="true" />
        )}
        <span className="text-xs font-semibold app-text-main">{t(image ? "Thay {{asset}}" : "Chọn {{asset}}", { asset })}</span>
      </button>
    </div>
  );
}

export const MyOrganizationsPage: React.FC = () => {
  const { t } = useTranslation();
  const [organizations, setOrganizations] = useState<MyOrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<MyOrganizationItem | null>(null);
  const [form, setForm] = useState<OrganizationPayload>({
    name: "",
    description: "",
    contactInformation: "",
    logo: "",
    coverImage: "",
  });
  const [savingOrg, setSavingOrg] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await organizerProfileApi.getMyOrganizations();
      setOrganizations(list);
    } catch (err) {
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách Ban tổ chức.")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadOrganizations());
  }, [loadOrganizations]);

  const openEditModal = (org: MyOrganizationItem) => {
    setEditingOrg(org);
    setForm({
      name: org.name,
      profileKind: org.profileKind === "ARTIST" ? "ARTIST" : "ORGANIZER",
      description: org.description || "",
      contactInformation: org.contactInformation || "",
      logo: org.logo || "",
      coverImage: org.coverImage || "",
    });
    setFormOpen(true);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logo" | "coverImage",
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await mediaApi.uploadImage(file, "organizers");
      if (!res?.imageUrl) throw new Error("Upload ảnh thất bại");
      setForm((prev) => ({ ...prev, [field]: res.imageUrl }));
    } catch {
      toast.error(t("Không thể tải ảnh lên. Vui lòng thử lại."));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg || savingOrg || uploadingImage) return;
    setSavingOrg(true);
    try {
      await organizerProfileApi.updateOrganization(editingOrg.id, {
        description: form.description?.trim(),
        contactInformation: form.contactInformation?.trim(),
        logo: form.logo?.trim(),
        coverImage: form.coverImage?.trim(),
      });
      toast.success(t("Đã cập nhật hồ sơ Ban tổ chức."));
      setFormOpen(false);
      await loadOrganizations();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể lưu Ban tổ chức.")));
    } finally {
      setSavingOrg(false);
    }
  };

  return (
    <div className="min-w-0 space-y-5 px-4 py-5 md:px-8 md:py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm app-text-muted">
          {t("Quản lý hồ sơ, sự kiện và người có quyền truy cập từng Ban tổ chức.")}
        </p>

      </div>

      {loading ? (
        <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
          {t("Đang tải danh sách Ban tổ chức...")}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadOrganizations()}
            className="px-4 py-2 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 cursor-pointer"
          >
            {t("Thử lại")}
          </button>
        </div>
      ) : organizations.length === 0 ? (
        <div className="rounded-2xl border app-border app-bg-card p-10 text-center space-y-3">
          <h2 className="text-lg font-bold app-text-main">{t("Bạn chưa có Ban tổ chức nào.")}</h2>
          <p className="text-sm app-text-muted">
            {t("Hãy tạo sự kiện và khai báo thông tin Ban tổ chức để gửi kiểm duyệt.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {organizations.map((org) => {
            const canEdit = org.permissions?.includes("ORGANIZER_UPDATE");
            const canManageMembers = org.permissions?.includes("ORGANIZER_MEMBER_MANAGE");
            const hasSameName = organizations.some((other) => other.id !== org.id && other.name === org.name);
            return (
              <article
                key={org.id}
                className="rounded-2xl border app-border app-bg-card p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-2xl border app-border bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center font-black text-lg app-text-brand">
                      {org.logo ? (
                        <img
                          src={org.logo}
                          alt={org.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{org.name[0]?.toUpperCase() || "O"}</span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="text-base font-extrabold app-text-main truncate">
                          {org.name}
                        </h2>
                        {org.verificationStatus === "VERIFIED" && (
                          <FiCheckCircle
                            className="w-4 h-4 text-emerald-600 shrink-0"
                            title={t("Đã xác minh")}
                          />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                          {t(ROLE_LABELS[org.role] ?? org.role)}
                        </span>
                        <span className="app-text-muted">
                          {t("{{count}} sự kiện quản lý", { count: org.manageableEventCount })}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm app-text-sub line-clamp-2">
                  {hasSameName && <span className="mb-1 block break-all app-text-muted">/{org.slug || org.id}</span>}
                  {org.description || t("Chưa cập nhật mô tả Ban tổ chức.")}
                </p>

                <div className="pt-3 border-t app-border flex flex-wrap items-center gap-2">
                  <Link
                    to={PATHS.ORGANIZER_PROFILE(org.slug || org.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FiExternalLink className="w-3.5 h-3.5 text-blue-500" />
                    <span>{t("Trang công khai")}</span>
                  </Link>

                  {canManageMembers && <Link
                    to={PATHS.ORGANIZER_ORGANIZATION_MEMBERS(org.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FiUsers className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{t("Thành viên")}</span>
                  </Link>}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditModal(org)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <FiEdit2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t("Chỉnh sửa")}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <AdminModal
          title={t("Cập nhật Ban tổ chức")}
          subtitle={t("Thông tin hiển thị trên hồ sơ công khai của Ban tổ chức.")}
          maxWidth="lg"
          pending={savingOrg || uploadingImage}
          onClose={() => setFormOpen(false)}
        >
          <form onSubmit={handleSaveOrg} className="mt-4 space-y-4">
            <div>
              <label htmlFor="org-name-input" className="block text-xs font-bold app-text-sub mb-1">
                {t("Tên Ban tổ chức *")}
              </label>
              <input
                id="org-name-input"
                readOnly
                value={form.name || ""}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

            <div>
              <label htmlFor="org-desc-input" className="block text-xs font-bold app-text-sub mb-1">
                {t("Giới thiệu")}
              </label>
              <textarea
                id="org-desc-input"
                rows={3}
                value={form.description || ""}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder={t("Mô tả về đội ngũ, các chương trình tiêu biểu...")}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

            <div>
              <label htmlFor="org-contact-input" className="block text-xs font-bold app-text-sub mb-1">
                {t("Thông tin liên hệ")}
              </label>
              <input
                id="org-contact-input"
                value={form.contactInformation || ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactInformation: e.target.value }))
                }
                placeholder={t("Email, hotline hoặc website...")}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

              <div className="space-y-1">
                <p className="text-xs font-bold app-text-sub">{t("Loại hồ sơ công khai")}</p>
                <p className="text-sm app-text-main">{t(form.profileKind === "ARTIST" ? "Nghệ sĩ" : "Ban tổ chức")}</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OrganizationImageField label={t("Logo BTC")} asset={t("logo")} image={form.logo}
                disabled={savingOrg || uploadingImage} onChange={(e) => void handleImageUpload(e, "logo")} />
              <OrganizationImageField label={t("Ảnh bìa")} asset={t("ảnh bìa")} image={form.coverImage}
                disabled={savingOrg || uploadingImage} onChange={(e) => void handleImageUpload(e, "coverImage")} />
            </div>
            {uploadingImage && <p role="status" className="text-xs app-text-muted">{t("Đang tải ảnh lên…")}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t app-border">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={savingOrg || uploadingImage}
                className="px-4 py-2 rounded-xl border app-border text-xs font-bold app-text-sub cursor-pointer"
              >
                {t("Hủy")}
              </button>
              <button
                type="submit"
                disabled={savingOrg || uploadingImage || !form.name?.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {savingOrg ? t("Đang lưu...") : t("Lưu thay đổi")}
              </button>
            </div>
          </form>
        </AdminModal>
      )}


    </div>
  );
};

export default MyOrganizationsPage;
