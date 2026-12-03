import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { FiEye, FiLock, FiUnlock, FiRefreshCw, FiUser, FiShield, FiX, FiCheck } from "react-icons/fi";
import { Pencil, Plus } from "lucide-react";
import {
  BlogColGroup, BlogExport, BlogFilterPanel, BlogFilterSearch, BlogFilterSelect,
  BlogPagination, BlogRefresh, BlogResizeHandle, BlogRowMenu, BlogSortHeader, BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { Badge } from "@/components/common/Badge";
import { FilterChipGroup, type FilterSemanticColor } from "@/components/common/FilterChip";
import { writeAdminExcel } from "@/utils/adminExcel";
import "@/components/blog/management/blogManagement.css";
import "./users/userManagement.css";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { useTranslation } from "react-i18next";
import { adminUserApi, type AdminUserListQuery, type AdminUserStats } from "@/services/adminUserApi";
import type { AdminUserListItem } from "@/types";
import { PATHS } from "@/routes/paths";
import { toast } from "sonner";

import { CreateUserModal } from "./users/CreateUserModal";
import { EditUserProfileModal } from "./users/EditUserProfileModal";
import { ACCOUNT_STATUS_LABELS, accountRoleLabel, accountStatusLabel, formatAccountDate, isAccountStatus } from "./users/adminAccountLabels";
import { adminUserErrorMessage } from "./users/adminUserErrors";
import { ASSIGNABLE_ROLES, ROLE_HINT, ROLE_LABEL, type AssignableRole } from "./users/roleOptions";

type RoleTab = "ALL" | AssignableRole;

const roleColors = {
  CUSTOMER: { badge: "primary", dot: "success" },
  ORGANIZER: { badge: "warning", dot: "pending" },
  STAFF: { badge: "purple", dot: "update" },
  ADMIN: { badge: "danger", dot: "failure" },
} as const satisfies Record<AssignableRole, { badge: string; dot: FilterSemanticColor }>;

const badgeClass = "inline-block! max-w-full truncate rounded-full! align-middle";
const columns = [
  { key: "index", label: "STT", fixed: true },
  { key: "user", label: "Người dùng", sort: ["name", "name-desc"] },
  { key: "contact", label: "Liên hệ" },
  { key: "roles", label: "Vai trò" },
  { key: "status", label: "Trạng thái", sort: ["status", "status-desc"] },
  { key: "joined", label: "Tham gia", sort: ["oldest", "newest"] },
  { key: "actions", label: "Thao tác", fixed: true },
] as const;

/** Trang quản lý người dùng: lọc, tìm kiếm, phân trang, khóa hoặc mở khóa tài khoản, tạo tài khoản và gán vai trò. */
export default function AdminUserManagement() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || "vi";
  const formatNumber = new Intl.NumberFormat(locale);
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [filters, setFilters] = useState<AdminUserListQuery>({});
  const [roleFilter, setRoleFilter] = useState<RoleTab>("ALL");
  const [sort, setSort] = useState("newest");
  const [stats, setStats] = useState<AdminUserStats | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(columns.length);

  // trạng thái gán vai trò
  const [editingRolesFor, setEditingRolesFor] = useState<AdminUserListItem | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [isUpdatingRoles, setIsUpdatingRoles] = useState(false);
  const [confirmingRoles, setConfirmingRoles] = useState(false);

  // xác nhận khóa hoặc mở khóa, và hộp thoại tạo tài khoản
  const [statusChange, setStatusChange] = useState<{ user: AdminUserListItem; next: "ACTIVE" | "INACTIVE" } | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editingProfile, setEditingProfile] = useState<AdminUserListItem | null>(null);

  const listQuery = useMemo(() => ({
    query: filters.query || undefined,
    status: filters.status || undefined,
    fromDate: filters.fromDate || undefined,
    toDate: filters.toDate || undefined,
    role: roleFilter === "ALL" ? undefined : roleFilter,
    sort,
  }), [filters, roleFilter, sort]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await adminUserApi.getUsers({ ...listQuery, page: page + 1, size: pageSize });
        if (!active) return;
        setUsers(result.content ?? []);
        setTotalItems(result.totalElements);
        const lastPage = Math.max(0, Math.ceil(result.totalElements / pageSize) - 1);
        if (page > lastPage) setPage(lastPage);
      } catch {
        if (active) setError(t("Lỗi tải danh sách người dùng."));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [listQuery, page, pageSize, refreshKey, t]);

  useEffect(() => {
    let active = true;
    void adminUserApi.getStats().then(result => {
      if (active) setStats(result);
    }).catch(() => {
      // Danh sách vẫn dùng được khi thống kê tạm thời không tải được.
    });
    return () => { active = false; };
  }, [refreshKey]);

  const refresh = () => setRefreshKey(key => key + 1);

  /** Mở hộp thoại xác nhận khóa hoặc mở khóa cho một tài khoản. */
  const askStatusChange = (user: AdminUserListItem, next: "ACTIVE" | "INACTIVE") => {
    setStatusReason("");
    setStatusChange({ user, next });
  };

  /** Gửi đổi trạng thái tài khoản (kèm lý do khi khóa), rồi tải lại danh sách và số liệu. */
  const confirmStatusChange = async () => {
    if (!statusChange) return;
    setIsUpdatingStatus(true);
    try {
      await adminUserApi.updateUserStatus(statusChange.user.id, statusChange.next, statusChange.next === "INACTIVE" ? statusReason.trim() || undefined : undefined);
      toast.success(statusChange.next === "ACTIVE" ? t("Đã mở khóa tài khoản thành công!") : t("Đã khóa tài khoản thành công!"));
      setStatusChange(null);
      refresh();
    } catch (err) {
      toast.error(adminUserErrorMessage(err, t, t("Không thể cập nhật trạng thái tài khoản.")));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  /** Lưu danh sách vai trò đã chọn cho tài khoản đang sửa, rồi tải lại danh sách và số liệu. */
  const handleSaveRoles = async () => {
    if (!editingRolesFor) return;
    setIsUpdatingRoles(true);
    try {
      await adminUserApi.updateUserRoles(editingRolesFor.id, selectedRoles);
      toast.success(t("Phân quyền tài khoản thành công!"));
      setConfirmingRoles(false);
      setEditingRolesFor(null);
      refresh();
    } catch (err) {
      console.error(err);
      setConfirmingRoles(false);
      toast.error(adminUserErrorMessage(err, t, t("Lỗi khi phân quyền tài khoản.")));
    } finally {
      setIsUpdatingRoles(false);
    }
  };

  /** Thêm hoặc bỏ một vai trò khỏi danh sách đang chọn. */
  const toggleRole = (role: string) => {
    setSelectedRoles(prev => 
      prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]
    );
  };

  const originalRoles = editingRolesFor?.roles ?? [];
  const rolesChanged = !!editingRolesFor
    && (selectedRoles.length !== originalRoles.length || selectedRoles.some((r) => !originalRoles.includes(r)));
  const removesAdmin = originalRoles.includes("ADMIN") && !selectedRoles.includes("ADMIN");

  const roleName = (role: string) => t(accountRoleLabel(role));
  const statusName = (status: string) => t(accountStatusLabel(status));

  const exportUsers = async () => {
    if (exporting || loading || error || !totalItems) return;
    setExporting(true);
    try {
      const rows: (string | number)[][] = [
        [t("STT"), t("Người dùng"), "ID", "Email", t("Số điện thoại"), t("Vai trò"), t("Trạng thái"), t("Tham gia")],
      ];
      for (let exportPage = 1; ; exportPage++) {
        const result = await adminUserApi.getUsers({ ...listQuery, page: exportPage, size: 100 });
        for (const user of result.content) {
          rows.push([rows.length, user.fullName || "", user.id, user.email || "", user.phoneNumber || "",
            user.roles?.map(roleName).join(", ") ?? "", statusName(user.status), formatAccountDate(user.createdAt)]);
        }
        if (result.content.length === 0 || exportPage >= result.totalPages) break;
      }
      await writeAdminExcel(rows, "Users", "HaloTicket-Users.xlsx");
    } catch {
      toast.error(t("Không thể xuất file Excel. Vui lòng thử lại."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="blog-management-workspace user-management-workspace min-w-0 space-y-3 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2.5">
          <nav aria-label={t("Đường dẫn điều hướng")} className="text-xs font-semibold">
            <span aria-current="page" className="text-brand-primary">{t("Quản lý người dùng")}</span>
          </nav>
          <div className="space-y-0.5">
            <h1 className="blog-management-page-title">{t("Quản lý người dùng")}</h1>
            <p className="text-sm app-text-muted">{t("Quản lý tài khoản, phân quyền và trạng thái người dùng trên hệ thống.")}</p>
          </div>
        </div>
        <button type="button" onClick={() => setShowCreate(true)} className="blog-management-button blog-management-create">
          <Plus size={16} aria-hidden="true" />{t("Thêm người dùng")}
        </button>
      </header>

      <BlogFilterPanel
        dateLabel={t("Tham gia")}
        dateRangeLabels={{ from: t("Tham gia từ ngày"), to: t("Tham gia đến ngày") }}
        onApply={form => {
          setFilters({
            query: String(form.get("keyword") ?? "").trim(),
            status: String(form.get("status") ?? ""),
            fromDate: String(form.get("fromDate") ?? ""),
            toDate: String(form.get("toDate") ?? ""),
          });
          setPage(0);
        }}
        onClear={() => {
          setFilters({});
          setRoleFilter("ALL");
          setSort("newest");
          setPage(0);
        }}
        chips={(
          <FilterChipGroup<RoleTab>
            label={t("Lọc theo vai trò người dùng")}
            options={[
              { value: "ALL", label: t("Tất cả"), count: stats ? formatNumber.format(stats.total) : undefined },
              ...ASSIGNABLE_ROLES.map(role => ({
                value: role,
                label: roleName(role),
                count: stats ? formatNumber.format(stats.byRole[role] ?? 0) : undefined,
                semanticColor: roleColors[role].dot,
              })),
            ]}
            value={roleFilter}
            onChange={role => { setRoleFilter(role); setPage(0); }}
          />
        )}
      >
        <BlogFilterSearch label={t("Tìm theo tên, email, sđt...")} />
        <BlogFilterSelect label={t("Trạng thái")} name="status">
          <option value="">{t("Tất cả")}</option>
          {Object.entries(ACCOUNT_STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{t(label)}</option>)}
        </BlogFilterSelect>
      </BlogFilterPanel>

      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
            {t("Danh sách người dùng")} ({formatNumber.format(totalItems)})
          </h2>
          <div className="flex flex-wrap gap-2">
            <BlogRefresh loading={loading} onRefresh={refresh} />
            <BlogExport loading={exporting} disabled={loading || !!error || totalItems === 0} onExport={() => void exportUsers()} />
          </div>
        </div>

        <div className="blog-management-table-scroll user-management-table-scroll" role="region" aria-label={t("Danh sách người dùng")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`blog-management-table user-management-table ${tableClassName}`} aria-busy={loading}>
            {widths ? <BlogColGroup widths={widths} /> : (
              <colgroup>
                {columns.map(({ key }) => <col key={key} className={`user-col-${key}`} />)}
              </colgroup>
            )}
            <thead>
              <tr>
                {columns.map((column, index) => {
                  const label = t(column.label);
                  const headerClass = `user-col-${column.key}`;
                  const resizeHandle = "fixed" in column ? undefined : <BlogResizeHandle {...resizeHandleProps(index, label)} />;
                  if ("sort" in column) {
                    const [asc, desc] = column.sort;
                    const direction = sort === asc ? "asc" : sort === desc ? "desc" : undefined;
                    return <BlogSortHeader key={column.key} className={headerClass} direction={direction}
                      onSort={() => {
                        setSort(direction === "asc" ? desc : asc);
                        setPage(0);
                      }}
                      resizeHandle={resizeHandle}>{label}</BlogSortHeader>;
                  }
                  return <th key={column.key} className={headerClass} scope="col">{label}{resizeHandle}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {loading || error || users.length === 0 ? (
                <BlogTableState columns={columns.length} loading={loading} error={error} title={t("Không tìm thấy người dùng nào phù hợp.")}>
                  {error && <button type="button" className="blog-management-control blog-management-button" onClick={refresh}>{t("Thử lại")}</button>}
                </BlogTableState>
              ) : users.map((user, index) => {
                const fullName = user.fullName?.trim() || t("Người dùng");
                const status = statusName(user.status);
                const joinedAt = formatAccountDate(user.createdAt);
                const nextStatus = user.status === "ACTIVE" ? "INACTIVE"
                  : user.status === "INACTIVE" || user.status === "BANNED" ? "ACTIVE" : null;
                const actionLabel = t(nextStatus === "INACTIVE" ? "Khóa" : "Mở khóa");
                const StatusIcon = nextStatus === "INACTIVE" ? FiLock : FiUnlock;
                return (
                  <tr key={user.id}>
                    <td className="text-center tabular-nums">{page * pageSize + index + 1}</td>
                    <td>
                      <div className="truncate font-semibold" title={fullName}>{fullName}</div>
                      <div className="truncate font-mono text-xs app-text-muted" title={user.id}>ID: {user.id.slice(0, 8)}</div>
                    </td>
                    <td>
                      <div className="truncate font-medium" title={user.email || undefined}>{user.email || "—"}</div>
                      <div className="truncate text-xs app-text-muted" title={user.phoneNumber || undefined}>{user.phoneNumber || "—"}</div>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1">
                        {user.roles?.length ? user.roles.map(role => (
                          <Badge key={role} variant={Object.hasOwn(roleColors, role) ? roleColors[role as AssignableRole].badge : "secondary"}
                            className={badgeClass} title={roleName(role)}>{roleName(role)}</Badge>
                        )) : <span className="app-text-muted">—</span>}
                      </div>
                    </td>
                    <td>
                      <Badge variant={user.status === "ACTIVE" ? "success" : isAccountStatus(user.status) ? "danger" : "secondary"}
                        className={badgeClass} title={status}>{status}</Badge>
                    </td>
                    <td className="truncate whitespace-nowrap tabular-nums app-text-muted" title={joinedAt}>{joinedAt}</td>
                    <td>
                      <div className="user-row-actions flex items-center justify-end whitespace-nowrap">
                        <Link to={`${PATHS.ADMIN_USER_MANAGEMENT}/${user.id}`} title={t("Chi tiết")} aria-label={t("Chi tiết")}
                          className="blog-management-icon app-text-brand">
                          <FiEye size={15} aria-hidden="true" />
                        </Link>
                        <button type="button" title={t("Phân quyền")} aria-label={t("Phân quyền")}
                          onClick={() => { setEditingRolesFor(user); setSelectedRoles(user.roles ?? []); }}
                          className="blog-management-icon app-text-brand">
                          <FiShield size={15} aria-hidden="true" />
                        </button>
                        <BlogRowMenu>
                          <button type="button" onClick={() => setEditingProfile(user)} className="blog-management-action">
                            <Pencil size={15} aria-hidden="true" />{t("Sửa thông tin")}
                          </button>
                          {nextStatus && (
                            <button type="button" onClick={() => askStatusChange(user, nextStatus)}
                              className={`blog-management-action ${nextStatus === "INACTIVE" ? "text-(--color-danger)" : "text-(--color-success)"}`}>
                              <StatusIcon size={15} aria-hidden="true" />{actionLabel}
                            </button>
                          )}
                        </BlogRowMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && !error && (
          <BlogPagination compact page={page} size={pageSize} total={totalItems} itemsLabel={t("người dùng")}
            onPage={setPage} onSize={size => { setPageSize(size); setPage(0); }} />
        )}
      </section>

      {/* Hộp thoại gán vai trò */}
      {editingRolesFor && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="app-bg-card border app-border rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b app-border bg-slate-50/50 dark:bg-slate-900/30">
              <h3 className="font-bold text-sm app-text-main flex items-center gap-2"><FiShield className="text-blue-500"/> {t("Phân quyền tài khoản")}</h3>
              <button onClick={() => setEditingRolesFor(null)} className="app-text-muted hover:app-text-main transition-colors"><FiX className="w-5 h-5"/></button>
            </div>
            
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                 {editingRolesFor.avatarUrl ? (
                    <img src={editingRolesFor.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover border app-border" />
                  ) : (
                    <div className="w-10 h-10 rounded-full app-bg-subnav flex items-center justify-center text-slate-400">
                      <FiUser className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-[13px] app-text-main truncate">{editingRolesFor.fullName || t("Người dùng")}</div>
                    <div className="text-[11px] app-text-muted mt-0.5">{editingRolesFor.email}</div>
                  </div>
              </div>

              <div className="pt-2">
                <p className="text-xs font-semibold app-text-muted mb-3 uppercase tracking-wider">{t("Chọn vai trò")}</p>
                <div className="space-y-2">
                  {ASSIGNABLE_ROLES.map(role => (
                    <label key={role} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${selectedRoles.includes(role) ? "border-blue-500 bg-blue-50/50 dark:bg-blue-500/10" : "app-border hover:app-bg-subnav"}`}>
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 app-bg-card app-border cursor-pointer"
                        checked={selectedRoles.includes(role)}
                        onChange={() => toggleRole(role)}
                      />
                      <div className="flex-1">
                        <div className={`text-[13px] font-bold ${selectedRoles.includes(role) ? 'text-blue-600 dark:text-blue-400' : 'app-text-main'}`}>
                          {t(ROLE_LABEL[role])}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${selectedRoles.includes(role) ? 'text-blue-600/80 dark:text-blue-400/80' : 'app-text-muted'}`}>
                          {t(ROLE_HINT[role])}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t app-border bg-slate-50/50 dark:bg-slate-900/30 flex justify-end gap-2">
              <button onClick={() => setEditingRolesFor(null)} className="px-4 py-2 text-xs font-bold rounded-lg app-bg-card border app-border app-text-main hover:app-bg-subnav transition-colors">
                {t("Hủy")}
              </button>
              <button 
                onClick={() => setConfirmingRoles(true)} 
                disabled={isUpdatingRoles || selectedRoles.length === 0 || !rolesChanged}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {isUpdatingRoles ? <FiRefreshCw className="animate-spin" /> : <FiCheck />}
                {t("Lưu thay đổi")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setPage(0); refresh(); }}
        />
      )}

      {editingProfile && (
        <EditUserProfileModal
          key={editingProfile.id}
          user={editingProfile}
          onClose={() => setEditingProfile(null)}
          onSaved={() => { setEditingProfile(null); refresh(); }}
        />
      )}

      {statusChange && (
        <AdminConfirmModal
          title={statusChange.next === "ACTIVE" ? t("Mở khóa tài khoản?") : t("Khóa tài khoản?")}
          subtitle={statusChange.user.email}
          confirmText={statusChange.next === "ACTIVE" ? t("Mở khóa") : t("Khóa tài khoản")}
          cancelText={t("Hủy")}
          isDanger={statusChange.next === "INACTIVE"}
          pending={isUpdatingStatus}
          onClose={() => setStatusChange(null)}
          onConfirm={confirmStatusChange}
          maxWidth="max-w-md"
        >
          <p className="text-sm app-text-main">
            {statusChange.next === "ACTIVE"
              ? t("Người dùng này sẽ đăng nhập và sử dụng hệ thống trở lại.")
              : t("Người dùng này sẽ không dùng được tài khoản cho đến khi được mở khóa. Thao tác được ghi vào nhật ký quản trị.")}
          </p>
          {statusChange.next === "INACTIVE" && (
            <div className="mt-4">
              <label htmlFor="status-reason" className="mb-1 block text-xs font-bold app-text-main">{t("Lý do (không bắt buộc)")}</label>
              <textarea
                id="status-reason"
                value={statusReason}
                maxLength={500}
                onChange={(e) => setStatusReason(e.target.value)}
                rows={3}
                className="w-full rounded-md border app-border app-bg-card px-3 py-2 text-sm app-text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              />
            </div>
          )}
        </AdminConfirmModal>
      )}

      {editingRolesFor && confirmingRoles && (
        <AdminConfirmModal
          title={t("Xác nhận đổi vai trò?")}
          subtitle={editingRolesFor.email}
          confirmText={t("Lưu thay đổi")}
          cancelText={t("Hủy")}
          isDanger={removesAdmin}
          pending={isUpdatingRoles}
          onClose={() => setConfirmingRoles(false)}
          onConfirm={handleSaveRoles}
          maxWidth="max-w-md"
        >
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2"><dt className="w-16 shrink-0 app-text-muted">{t("Hiện tại")}</dt><dd className="font-semibold app-text-main">{originalRoles.map(roleName).join(", ") || "-"}</dd></div>
            <div className="flex gap-2"><dt className="w-16 shrink-0 app-text-muted">{t("Sau khi lưu")}</dt><dd className="font-semibold app-text-main">{selectedRoles.map(roleName).join(", ")}</dd></div>
          </dl>
          {removesAdmin && (
            <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{t("Tài khoản này sẽ mất quyền quản trị.")}</p>
          )}
        </AdminConfirmModal>
      )}
    </div>
  );
}