import { useEffect, useId, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Link, useLocation } from "react-router-dom";
import { FiChevronDown, FiClock, FiLogOut, FiMenu, FiMoon, FiShield, FiSun } from "react-icons/fi";
import { AccountAvatar } from "@/components/common/AccountDropdownMenu";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import type { UserProfile } from "@/types";
import { preferenceIdentity, useAdminPreferences } from "@/utils/adminPreferences";
import { AdminGlobalSearch } from "./AdminGlobalSearch";
import { AdminWorkBadge } from "./AdminSidebar";
import { adminAccountGroups, resolveAdminNavigation, type AdminCounts, type AdminLabel } from "./adminNavigation";

const clockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", hourCycle: "h23",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  day: "2-digit", month: "2-digit", year: "numeric",
});

function SystemClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const parts = Object.fromEntries(clockFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  return <time dateTime={now.toISOString()} className="admin-shell-clock">
    <FiClock aria-hidden="true" />{parts.hour}:{parts.minute}:{parts.second} – {parts.day}/{parts.month}/{parts.year}
  </time>;
}

function AdminAccountDropdown({ label, profile, counts, onLogout }: {
  label: AdminLabel; profile: UserProfile | null; counts: AdminCounts; onLogout: () => void;
}) {
  const { pathname } = useLocation();
  const activePath = resolveAdminNavigation(pathname)?.item.path;
  const { preferences } = useAdminPreferences(preferenceIdentity(profile));
  const displayName = profile?.fullName && (!preferences.hideEmail || !profile.fullName.includes("@"))
    ? profile.fullName : label("Quản trị viên", "Administrator");
  const initial = displayName.charAt(0).toLocaleUpperCase();
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={root} className="admin-shell-account">
    <button type="button" ref={trigger} className="admin-shell-account-trigger" aria-label={label("Tài khoản quản trị", "Admin account")}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
      <AccountAvatar avatarUrl={profile?.avatarUrl} initial={initial} />
      <span className="admin-shell-account-name">{displayName}</span><FiChevronDown aria-hidden="true" className={open ? "rotate-180" : ""} />
    </button>
    {open && <div id={id} className="admin-shell-account-panel app-bg-card" data-dashboard-surface="elevated">
      <div className="admin-shell-profile">
        <AccountAvatar avatarUrl={profile?.avatarUrl} initial={initial} />
        <div>
          <strong>{displayName}</strong>
          {!preferences.hideEmail && profile?.email && <span className="admin-shell-profile-email" title={profile.email}>{profile.email}</span>}
          <span className="admin-shell-profile-role"><FiShield aria-hidden="true" />{label("Toàn quyền quản trị", "Full administrator")}</span>
        </div>
        <span className="admin-shell-profile-badge">ADMIN</span>
      </div>
      {adminAccountGroups.map((section) => (
        <nav key={section.english} aria-label={label(section.label, section.english)}>
          <p className="admin-shell-account-heading">{label(section.label, section.english)}</p>
          {section.items.map((item) => {
            const selected = activePath === item.path;
            return <Link key={item.path} to={item.path} className="admin-shell-account-item" data-tone={item.path}
              aria-current={selected ? "page" : undefined} onClick={() => { setOpen(false); trigger.current?.focus(); }}>
              <item.icon aria-hidden="true" /><span>{label(item.label, item.english)}</span><AdminWorkBadge value={counts[item.path]} />
            </Link>;
          })}
        </nav>
      ))}
      <div className="admin-shell-account-logout">
        <button className="admin-shell-account-item" type="button" onClick={() => { setOpen(false); onLogout(); }}>
          <FiLogOut aria-hidden="true" />{label("Đăng xuất quản trị", "Log out of Admin")}
        </button>
      </div>
    </div>}
  </div>;
}

interface HeaderProps {
  label: AdminLabel;
  sidebarExpanded: boolean;
  sidebarButton: RefObject<HTMLButtonElement | null>;
  onToggleSidebar: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  profile: UserProfile | null;
  admin: boolean;
  counts: AdminCounts;
  notifications: ComponentProps<typeof NotificationDropdown>;
  onLogout: () => void;
}

export function AdminHeader({ label, sidebarExpanded, sidebarButton, onToggleSidebar, isDark, onToggleTheme, profile, admin, counts, notifications, onLogout }: HeaderProps) {
  const toggleLabel = sidebarExpanded ? label("Thu gọn thanh bên", "Collapse sidebar") : label("Mở rộng thanh bên", "Expand sidebar");
  const themeLabel = isDark ? label("Chuyển sang Chế độ Sáng", "Switch to light mode") : label("Chuyển sang Chế độ Tối", "Switch to dark mode");
  return <header data-dashboard-surface="topbar" className="admin-shell-header app-bg-header">
    <button ref={sidebarButton} className="admin-shell-control admin-shell-toggle" type="button" onClick={onToggleSidebar}
      aria-label={toggleLabel} title={toggleLabel} aria-controls="admin-sidebar"
      aria-expanded={sidebarExpanded}><FiMenu aria-hidden="true" /></button>
    {admin && <AdminGlobalSearch label={label} />}
    <div className="admin-shell-header-actions">
      <SystemClock />
      <button className="admin-shell-control" type="button" aria-label={themeLabel} title={themeLabel} onClick={onToggleTheme}>
        {isDark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
      </button>
      <NotificationDropdown {...notifications} />
      {admin && <AdminAccountDropdown label={label} profile={profile} counts={counts} onLogout={onLogout} />}
    </div>
  </header>;
}
