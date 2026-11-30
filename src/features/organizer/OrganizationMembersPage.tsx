import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AdminModal } from "@/components/admin/AdminModal";
import { TablePagination } from "@/components/common/TablePagination";
import { PATHS } from "@/routes/paths";
import { getInteractionErrorMessage } from "@/services/interactionApi";
import { organizerProfileApi as api, type OrganizationEventAssignment } from "@/services/organizerProfileApi";
import { getCachedUserProfile } from "@/services/userApi";
import type { MyOrganizationItem, OrganizerInvitationItem, OrganizerMemberItem } from "@/types/interaction";

const roleLabels: Record<string, string> = {
  OWNER: "Chủ sở hữu", ADMIN: "Quản trị viên", MANAGER: "Quản lý", STAFF: "Nhân viên",
  PLATFORM_ADMIN: "Quản trị nền tảng", CHECKIN_STAFF: "Nhân viên check-in",
};
const statusLabels: Record<string, string> = {
  ACTIVE: "Đang hoạt động", SUSPENDED: "Tạm ngưng", REVOKED: "Đã thu hồi", PENDING: "Đang chờ",
  ACCEPTED: "Đã chấp nhận", DECLINED: "Đã từ chối", EXPIRED: "Hết hạn", CANCELLED: "Đã hủy",
};
const field = "blog-management-control w-full";
const btn = "blog-management-control blog-management-button";
const primary = "inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
type Tab = "members" | "invitations";
type Confirmation = { text: string; run: () => Promise<unknown> };

export function OrganizationMembersPage() {
  const { t, i18n } = useTranslation();
  const { organizerId = "" } = useParams();
  const [org, setOrg] = useState<MyOrganizationItem | null>(null);
  const [members, setMembers] = useState<OrganizerMemberItem[]>([]);
  const [invites, setInvites] = useState<OrganizerInvitationItem[]>([]);
  const [tab, setTab] = useState<Tab>("members");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [viewing, setViewing] = useState<OrganizerMemberItem | null>(null);
  const [assigned, setAssigned] = useState<{ member: OrganizerMemberItem; events: OrganizationEventAssignment[] } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  const load = useCallback(async () => {
    const profile = await api.getOrganization(organizerId);
    const canManage = profile.permissions.includes("ORGANIZER_MEMBER_MANAGE");
    const [people, invitations] = await Promise.all([
      api.getOrganizationMembers(organizerId),
      canManage ? api.listOrganizationInvitations(organizerId) : Promise.resolve([]),
    ]);
    return { profile, people, invitations };
  }, [organizerId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError("");
      try {
        const data = await load();
        if (active) {
          setOrg(data.profile);
          setMembers(data.people);
          setInvites(data.invitations);
        }
      } catch (err) {
        if (active) setError(getInteractionErrorMessage(err, t("Không thể tải danh sách thành viên.")));
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; };
  }, [load, t]);

  const canManage = org?.permissions.includes("ORGANIZER_MEMBER_MANAGE") ?? false;
  const owner = org?.role === "OWNER" || org?.role === "PLATFORM_ADMIN";
  const ownerCount = members.filter((item) => item.role === "OWNER" && item.membershipStatus === "ACTIVE").length;
  const myId = getCachedUserProfile()?.id;
  const editable = (item: OrganizerMemberItem | OrganizerInvitationItem) =>
    canManage && (owner || (item.role !== "OWNER" && item.role !== "ADMIN" && (!("userId" in item) || item.userId !== myId)));
  const invitationRoles = owner ? ["ADMIN", "MANAGER", "STAFF"] : ["MANAGER", "STAFF"];
  const format = (date?: string | null) => date ? new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(date)) : "—";
  const nameOf = (value: string) => t(roleLabels[value] || value);
  const statusOf = (value: string) => t(statusLabels[value] || value);

  const run = async (action: () => Promise<unknown>, done?: () => void) => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await action();
      const next = await load();
      setMembers(next.people);
      setInvites(next.invitations);
      done?.();
    } catch (err) {
      setError(getInteractionErrorMessage(err, t("Không thể lưu thay đổi.")));
    } finally {
      setPending(false);
    }
  };

  const formSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    void run(() => api.addOrganizationMember(organizerId, {
      email: String(values.get("email")).trim(),
      role: String(values.get("role")),
      message: String(values.get("message")).trim() || undefined,
    }), () => setInviteOpen(false));
  };

  const openAssignments = async (member: OrganizerMemberItem) => {
    setPending(true);
    setError("");
    try {
      setAssigned({ member, events: await api.getOrganizationAssignments(organizerId, member.id) });
    } catch (err) {
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách sự kiện.")));
    } finally {
      setPending(false);
    }
  };

  const switchTab = (next: Tab) => {
    setTab(next);
    setQuery("");
    setRole("");
    setStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const filtered = (tab === "members" ? members : invites).filter((item) => {
    const person = "name" in item ? item.name : "";
    const itemStatus = "membershipStatus" in item ? item.membershipStatus : item.status;
    const date = ("membershipStatus" in item ? item.joinedAt : item.sentAt)?.slice(0, 10) || "";
    return (person + " " + (item.email || "")).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
      && (!role || item.role === role) && (!status || itemStatus === status)
      && (!from || Boolean(date && date >= from)) && (!to || Boolean(date && date <= to));
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * size;
  const columns = tab === "members"
    ? ["STT", "Họ và tên", "Email", "Vai trò", "Ngày tham gia", "Trạng thái", "Thao tác"]
    : ["STT", "Email", "Vai trò", "Người gửi", "Ngày gửi", "Ngày hết hạn", "Trạng thái", "Thao tác"];

  return (
    <div className="min-w-0 space-y-5 px-4 py-5 md:px-8">
      <Link className="font-semibold app-text-brand" to={PATHS.ORGANIZER_ORGANIZATIONS}>{t("Quay lại Ban tổ chức của tôi")}</Link>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold app-text-main">{t("Thành viên Ban tổ chức")}</h1>
          {org && <div className="mt-3 flex items-center gap-3">
            {org.logo && <img src={org.logo} alt="" className="size-10 rounded-lg object-cover" />}
            <div><p className="font-bold app-text-main">{org.name}</p>
              <p className="text-sm app-text-muted">{nameOf(org.role)} · {members.length} {t("thành viên")}</p></div>
          </div>}
        </div>
        {canManage && <button className={primary} type="button" onClick={() => setInviteOpen(true)}>{t("Mời thành viên")}</button>}
      </div>
      {error && <p className="rounded-lg border border-rose-500/40 px-4 py-3 text-rose-600 dark:text-rose-300" role="alert">{error}</p>}
      {loading && <div role="status" className="h-24 animate-pulse rounded-2xl app-surface-soft p-5">{t("Đang tải")}</div>}
      {org && !loading && <>
        <div className="flex gap-5 border-b app-border">
          {(["members", ...(canManage ? ["invitations"] : [])] as Tab[]).map((item) => (
            <button key={item} type="button" aria-pressed={tab === item} onClick={() => switchTab(item)}
              className={tab === item ? "border-b-2 border-blue-600 py-2 font-bold app-text-brand" : "py-2 font-semibold app-text-muted"}>
              {item === "members" ? t("Thành viên") : t("Lời mời")}
            </button>
          ))}
        </div>
        <section className="blog-management-panel space-y-3 p-3">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]">
            <input type="search" className={field} aria-label={t("Tìm kiếm")} value={query}
              placeholder={tab === "members" ? t("Tìm theo họ tên hoặc email") : t("Tìm theo email")}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
            <select className={field} aria-label={t("Vai trò")} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              <option value="">{t("Tất cả vai trò")}</option>
              {["OWNER", "ADMIN", "MANAGER", "STAFF"].map((item) => <option key={item} value={item}>{nameOf(item)}</option>)}
            </select>
            <select className={field} aria-label={t("Trạng thái")} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">{t("Tất cả trạng thái")}</option>
              {(tab === "members" ? ["ACTIVE", "SUSPENDED", "REVOKED"] : ["PENDING", "ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED"])
                .map((item) => <option key={item} value={item}>{statusOf(item)}</option>)}
            </select>
            <button type="button" className={btn} aria-expanded={dateOpen} onClick={() => setDateOpen(!dateOpen)}>{t("Bộ lọc")}</button>
          </div>
          {dateOpen && <div className="grid sm:grid-cols-2 gap-3">
            <label>{t("Từ ngày")}<input type="date" className={field} value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
            <label>{t("Đến ngày")}<input type="date" className={field} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
          </div>}
        </section>
        <div className="blog-management-panel space-y-3 p-3">
          <div className="overflow-x-auto">
            <table className="blog-management-table min-w-[740px]">
              <thead><tr>{columns.map((column) => <th key={column} scope="col" className="p-3 text-left">{t(column)}</th>)}</tr></thead>
              <tbody>
                {filtered.slice(start, start + size).map((item, index) => (
                  <tr key={item.id}>
                    <td className="p-3">{start + index + 1}</td>
                    {"membershipStatus" in item ? <>
                      <td className="p-3">{item.name || "—"}</td><td className="p-3">{item.email || "—"}</td>
                      <td className="p-3">{nameOf(item.role)}</td><td className="p-3">{format(item.joinedAt)}</td>
                      <td className="p-3">{statusOf(item.membershipStatus)}</td>
                      <td className="p-3"><div className="flex gap-2 flex-wrap">
                        <button type="button" className={btn} onClick={() => setViewing(item)}>{t("Xem")}</button>
                        {editable(item) && item.membershipStatus === "ACTIVE" && <>
                          {!(item.role === "OWNER" && ownerCount <= 1) && <select className={btn} aria-label={t("Thay đổi vai trò")} value={item.role} disabled={pending}
                            onChange={(e) => { const next = e.target.value; setConfirm({ text: t("Xác nhận thay đổi vai trò?"), run: () => api.updateOrganizationMember(organizerId, item.id, { role: next }) }); }}>
                            {(owner ? ["OWNER", ...invitationRoles] : invitationRoles).map((value) => <option key={value} value={value}>{nameOf(value)}</option>)}
                          </select>}
                          {(item.role === "STAFF" || item.role === "MANAGER") && <button type="button" className={btn} disabled={pending} onClick={() => void openAssignments(item)}>{t("Phân công sự kiện")}</button>}
                          {!(item.role === "OWNER" && ownerCount <= 1) && <button type="button" className={btn} onClick={() => setConfirm({ text: t("Xác nhận thu hồi tư cách thành viên?"), run: () => api.removeOrganizationMember(organizerId, item.id) })}>{t("Thu hồi")}</button>}
                        </>}
                      </div></td>
                    </> : <>
                      <td className="p-3">{item.email}</td><td className="p-3">{nameOf(item.role)}</td>
                      <td className="p-3">{members.find((person) => person.userId === item.invitedBy)?.name || item.invitedBy || "—"}</td>
                      <td className="p-3">{format(item.sentAt)}</td><td className="p-3">{format(item.expiresAt)}</td><td className="p-3">{statusOf(item.status)}</td>
                      <td className="p-3"><div className="flex gap-2 flex-wrap">
                        {editable(item) && (item.status === "PENDING" || item.status === "EXPIRED") && (
                          <button className={btn} type="button" disabled={pending} onClick={() => void run(() => api.manageOrganizationInvitation(organizerId, item.id, true))}>{t("Gửi lại")}</button>
                        )}
                        {editable(item) && item.status === "PENDING" && (
                          <button className={btn} type="button" onClick={() => setConfirm({
                            text: t("Xác nhận hủy lời mời?"), run: () => api.manageOrganizationInvitation(organizerId, item.id, false),
                          })}>{t("Hủy lời mời")}</button>
                        )}
                      </div></td>
                    </>}
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={columns.length} className="p-8 text-center app-text-muted">{t("Không có dữ liệu phù hợp.")}</td></tr>}
              </tbody>
            </table>
          </div>
          <TablePagination currentPage={currentPage} totalPages={totalPages} totalItems={filtered.length} pageSize={size}
            onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1); }} />
        </div>
      </>}
      {inviteOpen && <AdminModal title={t("Mời thành viên")} onClose={() => setInviteOpen(false)} pending={pending} maxWidth="md">
        <form className="space-y-3" onSubmit={formSubmit}>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <label className="block">{t("Email")}<input className={field} name="email" type="email" required /></label>
          <label className="block">{t("Vai trò")}<select className={field} name="role" defaultValue="STAFF">
            {invitationRoles.map((item) => <option key={item} value={item}>{nameOf(item)}</option>)}
          </select></label>
          <label className="block">{t("Lời nhắn")}<textarea className={field} name="message" maxLength={500} /></label>
          <button type="submit" className={primary} disabled={pending}>{t("Gửi lời mời")}</button>
        </form>
      </AdminModal>}
      {viewing && <AdminModal title={viewing.name || viewing.email || t("Thành viên")} onClose={() => setViewing(null)} maxWidth="md">
        <dl className="space-y-2"><dt>{t("Email")}</dt><dd>{viewing.email || "—"}</dd><dt>{t("Vai trò")}</dt><dd>{nameOf(viewing.role)}</dd>
          <dt>{t("Ngày tham gia")}</dt><dd>{format(viewing.joinedAt)}</dd><dt>{t("Trạng thái")}</dt><dd>{statusOf(viewing.membershipStatus)}</dd>
        </dl>
      </AdminModal>}
      {assigned && <AdminModal title={t("Phân công sự kiện")} subtitle={assigned.member.name || assigned.member.email || ""} onClose={() => setAssigned(null)} pending={pending}>
        <div className="space-y-3">
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          {!assigned.events.length && <p>{t("Ban tổ chức chưa có sự kiện.")}</p>}
          {assigned.events.map((item) => <label key={item.eventId} className="grid grid-cols-2 gap-3 items-center">
            <span>{item.eventTitle}</span>
            <select className={field} disabled={item.independent || pending} value={item.role || ""}
              onChange={(e) => {
                const role = e.target.value || null;
                const member = assigned.member;
                void run(async () => {
                  await api.setOrganizationAssignment(organizerId, member.id, item.eventId, role);
                  setAssigned({ member, events: await api.getOrganizationAssignments(organizerId, member.id) });
                });
              }}>
              <option value="">{t("Chưa phân công")}</option>
              {(item.independent && item.role ? [item.role] : ["MANAGER", "CHECKIN_STAFF"]).map((value) => <option key={value} value={value}>{nameOf(value)}</option>)}
            </select>
          </label>)}
        </div>
      </AdminModal>}
      {confirm && <AdminModal title={confirm.text} onClose={() => setConfirm(null)} pending={pending} maxWidth="sm">
        {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
        <div className="flex gap-2"><button type="button" className={btn} disabled={pending} onClick={() => setConfirm(null)}>{t("Hủy")}</button>
          <button type="button" className={primary} disabled={pending} onClick={() => void run(confirm.run, () => setConfirm(null))}>{t("Xác nhận")}</button></div>
      </AdminModal>}
    </div>
  );
}

export function OrganizationInvitationPage() {
  const { t } = useTranslation();
  const { organizerId = "", inviteId = "" } = useParams();
  const [invite, setInvite] = useState<OrganizerInvitationItem | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    void api.getOrganizationInvitation(organizerId, inviteId)
      .then((result) => { if (active) setInvite(result); })
      .catch((failure: unknown) => { if (active) setError(getInteractionErrorMessage(failure, t("Lời mời không khả dụng."))); });
    return () => { active = false; };
  }, [organizerId, inviteId, t]);

  const respond = async (accept: boolean) => {
    setPending(true);
    setError("");
    try {
      setInvite(await api.respondToOrganizationInvitation(organizerId, inviteId, accept));
      if (accept) window.dispatchEvent(new Event("organizer-membership-changed"));
    } catch (failure) {
      setError(getInteractionErrorMessage(failure, t("Không thể xử lý lời mời.")));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="max-w-xl px-4 py-6 md:px-8">
      <section className="blog-management-panel space-y-4 p-5">
        <h1 className="text-xl font-extrabold app-text-main">{t("Lời mời tham gia Ban tổ chức")}</h1>
        {error && <p className="text-rose-600" role="alert">{error}</p>}
        {!invite && !error && <p role="status">{t("Đang tải")}</p>}
        {invite && <>
          <p className="font-bold">{invite.organizerName}</p>
          <p>{t(roleLabels[invite.role] || invite.role)} · {t(statusLabels[invite.status] || invite.status)}</p>
          {invite.message && <p className="whitespace-pre-wrap break-words">{invite.message}</p>}
          {invite.status === "PENDING" && <div className="flex gap-3">
            <button type="button" className={primary} disabled={pending} onClick={() => void respond(true)}>{t("Chấp nhận")}</button>
            <button type="button" className={btn} disabled={pending} onClick={() => void respond(false)}>{t("Từ chối")}</button>
          </div>}
          {invite.status === "ACCEPTED" && <Link className="app-text-brand" to={PATHS.ORGANIZER_ORGANIZATIONS}>{t("Ban tổ chức của tôi")}</Link>}
        </>}
      </section>
    </div>
  );
}
