import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSelect } from "@/components/admin/AdminSelect";
import {
  FiCheckCircle,
  FiEdit2,
  FiExternalLink,
  FiPlus,
  FiUploadCloud,
  FiTrash2,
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
import type { MyOrganizationItem, OrganizerMemberItem } from "@/types/interaction";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Chủ sở hữu",
  ADMIN: "Quản trị viên",
  MANAGER: "Quản lý",
  STAFF: "Nhân viên",
  PLATFORM_ADMIN: "Quản trị nền tảng",
};

const MEMBER_ROLES = ["OWNER", "ADMIN", "MANAGER", "STAFF"];

function OrganizationImageField({ label, asset, image, disabled, onChange }: {
  label: string;
  asset: string;
  image?: string;
  disabled: boolean;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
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
        <span className="text-xs font-semibold app-text-main">{image ? "Thay" : "Chọn"} {asset}</span>
      </button>
    </div>
  );
}

export const MyOrganizationsPage: React.FC = () => {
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

  const [membersOrg, setMembersOrg] = useState<MyOrganizationItem | null>(null);
  const [members, setMembers] = useState<OrganizerMemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberRole, setNewMemberRole] = useState<string>("MANAGER");
  const [addingMember, setAddingMember] = useState(false);
  const [changingMember, setChangingMember] = useState(false);
  const memberRequest = useRef(0);

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await organizerProfileApi.getMyOrganizations();
      setOrganizations(list);
    } catch (err) {
      setError(getInteractionErrorMessage(err, "Không thể tải danh sách Ban tổ chức."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadOrganizations());
  }, [loadOrganizations]);

  const openCreateModal = () => {
    setEditingOrg(null);
    setForm({ name: "", description: "", contactInformation: "", logo: "", coverImage: "", profileKind: "ORGANIZER" });
    setFormOpen(true);
  };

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
      toast.error("Không thể tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim() || savingOrg || uploadingImage) return;
    setSavingOrg(true);
    try {
      if (editingOrg) {
        await organizerProfileApi.updateOrganization(editingOrg.id, {
          name: form.name.trim(),
          profileKind: form.profileKind,
          description: form.description?.trim(),
          contactInformation: form.contactInformation?.trim(),
          logo: form.logo?.trim() || undefined,
          coverImage: form.coverImage?.trim() || undefined,
        });
        toast.success("Đã cập nhật hồ sơ Ban tổ chức.");
      } else {
        await organizerProfileApi.createOrganization({
          name: form.name.trim(),
          profileKind: form.profileKind,
          description: form.description?.trim(),
          contactInformation: form.contactInformation?.trim(),
          logo: form.logo?.trim() || undefined,
          coverImage: form.coverImage?.trim() || undefined,
        });
        toast.success("Đã tạo Ban tổ chức mới.");
      }
      setFormOpen(false);
      await loadOrganizations();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, "Không thể lưu Ban tổ chức."));
    } finally {
      setSavingOrg(false);
    }
  };

  const openMembersModal = async (org: MyOrganizationItem) => {
    const request = ++memberRequest.current;
    setMembersOrg(org);
    setMembers([]);
    setNewMemberEmail("");
    setNewMemberName("");
    setNewMemberRole("MANAGER");
    setLoadingMembers(true);
    try {
      const list = await organizerProfileApi.getOrganizationMembers(org.id);
      if (request === memberRequest.current) setMembers(list);
    } catch (err) {
      if (request === memberRequest.current) {
        toast.error(getInteractionErrorMessage(err, "Không thể tải danh sách thành viên."));
      }
    } finally {
      if (request === memberRequest.current) setLoadingMembers(false);
    }
  };

  const closeMembersModal = () => {
    memberRequest.current++;
    setMembersOrg(null);
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membersOrg || !newMemberEmail.trim() || loadingMembers || addingMember || changingMember) return;
    setAddingMember(true);
    try {
      await organizerProfileApi.addOrganizationMember(membersOrg.id, {
        email: newMemberEmail.trim(),
        name: newMemberName.trim() || undefined,
        role: newMemberRole,
      });
      toast.success("Đã thêm thành viên vào Ban tổ chức.");
      setNewMemberEmail("");
      setNewMemberName("");
      const list = await organizerProfileApi.getOrganizationMembers(membersOrg.id);
      setMembers(list);
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, "Không thể thêm thành viên."));
    } finally {
      setAddingMember(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: string) => {
    if (!membersOrg || changingMember || addingMember) return;
    setChangingMember(true);
    try {
      await organizerProfileApi.updateOrganizationMember(membersOrg.id, memberId, { role });
      toast.success("Đã cập nhật vai trò thành viên.");
      setMembers(await organizerProfileApi.getOrganizationMembers(membersOrg.id));
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, "Không thể cập nhật vai trò."));
    } finally {
      setChangingMember(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!membersOrg || changingMember || addingMember) return;
    setChangingMember(true);
    try {
      await organizerProfileApi.removeOrganizationMember(membersOrg.id, memberId);
      toast.success("Đã thu hồi quyền thành viên.");
      setMembers(await organizerProfileApi.getOrganizationMembers(membersOrg.id));
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, "Không thể thu hồi thành viên."));
    } finally {
      setChangingMember(false);
    }
  };

  const canManageMembers = Boolean(
    membersOrg?.permissions?.includes("ORGANIZER_MEMBER_MANAGE"),
  );

  const isOwner = membersOrg?.role === "OWNER" || membersOrg?.role === "PLATFORM_ADMIN";
  const roleOptions = MEMBER_ROLES
    .filter((role) => role !== "OWNER" || isOwner)
    .map((value) => ({ value, label: ROLE_LABELS[value] }));
  const activeOwners = members.filter((member) => member.role === "OWNER" && member.membershipStatus === "ACTIVE");
  const visibleMembers = members.filter((member) => member.membershipStatus !== "REVOKED");

  return (
    <div className="min-w-0 space-y-5 px-4 py-5 md:px-8 md:py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm app-text-muted">
          Quản lý hồ sơ, sự kiện và người có quyền truy cập từng Ban tổ chức.
        </p>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer self-start"
        >
          <FiPlus className="w-4 h-4" />
          <span>Tạo Ban tổ chức mới</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
          Đang tải danh sách Ban tổ chức...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadOrganizations()}
            className="px-4 py-2 rounded-xl border border-rose-400 text-xs font-bold text-rose-700 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : organizations.length === 0 ? (
        <div className="rounded-2xl border app-border app-bg-card p-10 text-center space-y-3">
          <h2 className="text-lg font-bold app-text-main">Bạn chưa thuộc Ban tổ chức nào</h2>
          <p className="text-sm app-text-muted">
            Hãy tạo Ban tổ chức mới sau khi hoàn tất xác minh eKYC để quản lý sự kiện chuyên nghiệp.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {organizations.map((org) => {
            const canEdit = org.permissions?.includes("ORGANIZER_UPDATE");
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
                            title="Đã xác minh"
                          />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                          {ROLE_LABELS[org.role] ?? org.role}
                        </span>
                        <span className="app-text-muted">
                          {org.manageableEventCount} sự kiện quản lý
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm app-text-sub line-clamp-2">
                  {hasSameName && <span className="mb-1 block break-all app-text-muted">/{org.slug || org.id}</span>}
                  {org.description || "Chưa cập nhật mô tả Ban tổ chức."}
                </p>

                <div className="pt-3 border-t app-border flex flex-wrap items-center gap-2">
                  <Link
                    to={PATHS.ORGANIZER_PROFILE(org.slug || org.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FiExternalLink className="w-3.5 h-3.5 text-blue-500" />
                    <span>Trang công khai</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => void openMembersModal(org)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FiUsers className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Thành viên</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditModal(org)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold app-text-main hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <FiEdit2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Chỉnh sửa</span>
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
          title={editingOrg ? "Cập nhật Ban tổ chức" : "Tạo Ban tổ chức mới"}
          subtitle="Thông tin hiển thị trên hồ sơ công khai của Ban tổ chức."
          maxWidth="lg"
          pending={savingOrg || uploadingImage}
          onClose={() => setFormOpen(false)}
        >
          <form onSubmit={handleSaveOrg} className="mt-4 space-y-4">
            <div>
              <label htmlFor="org-name-input" className="block text-xs font-bold app-text-sub mb-1">
                Tên Ban tổ chức *
              </label>
              <input
                id="org-name-input"
                required
                value={form.name || ""}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ví dụ: GenZania Entertainment"
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

            <div>
              <label htmlFor="org-desc-input" className="block text-xs font-bold app-text-sub mb-1">
                Giới thiệu
              </label>
              <textarea
                id="org-desc-input"
                rows={3}
                value={form.description || ""}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Mô tả về đội ngũ, các chương trình tiêu biểu..."
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

            <div>
              <label htmlFor="org-contact-input" className="block text-xs font-bold app-text-sub mb-1">
                Thông tin liên hệ
              </label>
              <input
                id="org-contact-input"
                value={form.contactInformation || ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactInformation: e.target.value }))
                }
                placeholder="Email, hotline hoặc website..."
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main"
              />
            </div>

              <div className="space-y-1">
                <p className="text-xs font-bold app-text-sub">Loại hồ sơ công khai</p>
                <AdminSelect value={form.profileKind ?? "ORGANIZER"} ariaLabel="Loại hồ sơ công khai"
                  className="w-full" options={[{ value: "ORGANIZER", label: "Ban tổ chức" }, { value: "ARTIST", label: "Nghệ sĩ" }]}
                  onChange={(value) => setForm((previous) => ({ ...previous, profileKind: value === "ARTIST" ? "ARTIST" : "ORGANIZER" }))} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OrganizationImageField label="Logo BTC" asset="logo" image={form.logo}
                disabled={savingOrg || uploadingImage} onChange={(e) => void handleImageUpload(e, "logo")} />
              <OrganizationImageField label="Ảnh bìa" asset="ảnh bìa" image={form.coverImage}
                disabled={savingOrg || uploadingImage} onChange={(e) => void handleImageUpload(e, "coverImage")} />
            </div>
            {uploadingImage && <p role="status" className="text-xs app-text-muted">Đang tải ảnh lên…</p>}

            <div className="flex justify-end gap-2 pt-2 border-t app-border">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={savingOrg || uploadingImage}
                className="px-4 py-2 rounded-xl border app-border text-xs font-bold app-text-sub cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingOrg || uploadingImage || !form.name?.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {savingOrg ? "Đang lưu..." : editingOrg ? "Lưu thay đổi" : "Tạo Ban tổ chức"}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {membersOrg && (
        <AdminModal
          title={`Thành viên — ${membersOrg.name}`}
          subtitle="Quyền ở đây áp dụng cho Ban tổ chức. Quyền của từng sự kiện được quản lý riêng."
          maxWidth="2xl"
          pending={addingMember || changingMember}
          onClose={closeMembersModal}
        >
          <div className="space-y-4">
            {canManageMembers && (
              <form
                onSubmit={handleAddMember}
                className="grid items-end gap-3 rounded-xl border app-border app-bg-page p-3 sm:grid-cols-2"
              >
                <label className="min-w-0 space-y-1 text-xs font-semibold app-text-sub">
                  <span>Email thành viên</span>
                  <input required type="email" value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)} placeholder="name@example.com"
                    className="block min-h-11 w-full rounded-lg border app-border app-bg-card px-3 text-sm app-text-main" />
                </label>
                <label className="min-w-0 space-y-1 text-xs font-semibold app-text-sub">
                  <span>Họ tên (tùy chọn)</span>
                  <input value={newMemberName} onChange={(e) => setNewMemberName(e.target.value)}
                    className="block min-h-11 w-full rounded-lg border app-border app-bg-card px-3 text-sm app-text-main" />
                </label>
                <div className="space-y-1">
                  <p className="text-xs font-semibold app-text-sub">Vai trò</p>
                  <AdminSelect value={newMemberRole} onChange={setNewMemberRole} options={roleOptions}
                    ariaLabel="Vai trò thành viên mới" className="w-full" />
                </div>
                <button type="submit" disabled={addingMember || changingMember || loadingMembers}
                  className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 sm:justify-self-end">
                  {addingMember ? "Đang thêm…" : "Thêm thành viên"}
                </button>
              </form>
            )}

            {loadingMembers ? (
              <p className="text-center text-xs app-text-muted py-6">Đang tải thành viên...</p>
            ) : visibleMembers.length === 0 ? (
              <p className="text-center text-xs app-text-muted py-6">Chưa có thành viên nào.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleMembers.map((m) => {
                  const isLastOwner = activeOwners.length === 1 && activeOwners[0].id === m.id;
                  const editable = canManageMembers && !isLastOwner;
                  return (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold app-text-main truncate">
                          {m.name || m.email || m.userId}
                        </p>
                        {m.email && (
                          <p className="text-xs app-text-muted truncate">{m.email}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {editable && !changingMember && !addingMember ? (
                          <>
                            <AdminSelect value={m.role} options={roleOptions} placeholder={ROLE_LABELS[m.role] ?? m.role}
                              ariaLabel={`Vai trò của ${m.name || m.email || m.userId}`}
                              onChange={(role) => void handleRoleChange(m.id, role)} />
                            <button
                              type="button"
                              onClick={() => void handleRemoveMember(m.id)}
                              aria-label="Thu hồi thành viên"
                              className="grid size-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 focus-visible:outline-2 focus-visible:outline-blue-500"
                            >
                              <FiTrash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <span className="rounded-full border app-border app-bg-page px-2.5 py-1 text-xs font-bold app-text-main">
                            {ROLE_LABELS[m.role] ?? m.role}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AdminModal>
      )}
    </div>
  );
};

export default MyOrganizationsPage;
