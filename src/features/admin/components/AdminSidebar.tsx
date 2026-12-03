import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { BrandLogo } from "@/components/common/BrandLogo";
import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { OrganizerSidebarBackground } from "@/components/common/OrganizerSidebarBackground";
import { PATHS } from "@/routes/paths";
import { adminNavGroups, resolveAdminNavigation, type AdminCounts, type AdminLabel, type AdminNavGroup } from "./adminNavigation";

// eslint-disable-next-line react-refresh/only-export-components
export { adminNavGroups, resolveAdminNavigation } from "./adminNavigation";
export type AdminConnection = "online" | "offline" | "unknown";

export function AdminWorkBadge({ value }: { value?: number }) {
  return value && value > 0 ? <span className="admin-shell-badge">{value}</span> : null;
}

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onToggleCollapse: () => void;
  counts: AdminCounts;
  connection: AdminConnection;
  label: AdminLabel;
}

export function AdminSidebar({ collapsed, mobileOpen, onMobileClose, onToggleCollapse, counts, connection, label }: SidebarProps) {
  const { pathname } = useLocation();
  const active = resolveAdminNavigation(pathname);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [closedActivePath, setClosedActivePath] = useState("");
  const [flyout, setFlyout] = useState<{ group: AdminNavGroup; top: number; left: number; trigger: HTMLButtonElement } | null>(null);
  const sidebar = useRef<HTMLElement>(null);
  const popup = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const iconOnly = collapsed && !mobileOpen;

  useEffect(() => {
    if (!mobileOpen) return;
    const drawer = sidebar.current;
    const focusClose = () => {
      if (!drawer?.contains(document.activeElement)) closeButton.current?.focus({ preventScroll: true });
    };
    const frame = requestAnimationFrame(focusClose);
    const focusFallback = window.setTimeout(focusClose, 220);
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === drawer && event.propertyName === "transform") focusClose();
    };
    drawer?.addEventListener("transitionend", onTransitionEnd);
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") { event.preventDefault(); onMobileClose(); }
      if (event.key !== "Tab") return;
      const nodes = Array.from(sidebar.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])
        .filter((node) => !node.closest("[inert]") && node.getClientRects().length > 0);
      const first = nodes[0];
      const last = nodes.at(-1);
      if (!first || !last) return;
      if (!sidebar.current?.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(focusFallback);
      drawer?.removeEventListener("transitionend", onTransitionEnd);
      document.removeEventListener("keydown", keydown);
    };
  }, [mobileOpen, onMobileClose]);

  useEffect(() => {
    if (!flyout || !iconOnly) return;
    popup.current?.querySelector("a")?.focus();
    const outside = (event: PointerEvent) => {
      if (!popup.current?.contains(event.target as Node) && !flyout.trigger.contains(event.target as Node)) setFlyout(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFlyout(null);
      flyout.trigger.focus();
    };
    const close = () => setFlyout(null);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [flyout, iconOnly]);

  const status = connection === "online" ? label("Trực tuyến", "Online")
    : connection === "offline" ? label("Mất kết nối", "Offline") : label("Chưa rõ kết nối", "Connection unknown");
  const collapseLabel = collapsed ? label("Mở rộng thanh bên", "Expand sidebar") : label("Thu gọn thanh bên", "Collapse sidebar");

  const links = (group: AdminNavGroup) => group.items.map((item) => (
    <Link key={item.path} to={item.path} className="admin-shell-subitem" aria-current={active?.item.path === item.path ? "page" : undefined}
      onClick={() => { setFlyout(null); onMobileClose(); }}>
      <span>{label(item.label, item.english)}</span><AdminWorkBadge value={counts[item.path]} />
    </Link>
  ));

  return <>
    <aside id="admin-sidebar" ref={sidebar} data-dashboard-surface="sidebar" data-collapsed={iconOnly} data-drawer-open={mobileOpen}
      className="admin-shell-sidebar" role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen || undefined}
      aria-label={label("Điều hướng quản trị", "Admin navigation")}>
      <button type="button" className="admin-shell-control admin-shell-divider-toggle" aria-label={collapseLabel} title={collapseLabel}
        aria-expanded={!collapsed} aria-controls="admin-sidebar" onClick={() => { setFlyout(null); onToggleCollapse(); }}>
        {collapsed ? <FiChevronRight aria-hidden="true" /> : <FiChevronLeft aria-hidden="true" />}
      </button>
      <div className="admin-shell-sidebar-body">
        <OrganizerSidebarBackground />
        <div className="admin-shell-brand">
          <Link to={PATHS.ADMIN_DASHBOARD} aria-label="HaloTicket Admin" onClick={() => { setFlyout(null); onMobileClose(); }}>
            {iconOnly ? <BrandLogo variant="mark" className="h-9 w-9" /> : <>
              <BrandLogo className="h-9 w-[166px]" />
              <span className="admin-shell-brand-caption"><b>ADMIN</b>{label("Quản trị hệ thống", "System administration")}</span>
            </>}
          </Link>
          <button ref={closeButton} type="button" className="admin-shell-mobile-close admin-shell-control" onClick={onMobileClose}
            aria-label={label("Đóng menu", "Close menu")}><FiX /></button>
        </div>
        <nav className="admin-shell-nav" aria-label={label("Các mục quản trị", "Admin sections")} onScroll={() => setFlyout(null)}>
          {adminNavGroups.map((group) => {
            const Icon = group.icon;
            const selected = active?.group.id === group.id;
            const open = !iconOnly && (openGroups.includes(group.id) || (selected && closedActivePath !== pathname));
            const expanded = iconOnly ? flyout?.group.id === group.id : open;
            const name = label(group.label, group.english);
            const count = group.items.reduce((total, item) => total + (counts[item.path] ?? 0), 0);
            if (group.id === "overview") return <Link key={group.id} to={group.path} className="admin-shell-group" onClick={() => { setFlyout(null); onMobileClose(); }}
              aria-current={selected ? "page" : undefined} title={iconOnly ? name : undefined} aria-label={name}>
              <Icon aria-hidden="true" />{!iconOnly && <span>{name}</span>}
            </Link>;
            return <div key={group.id}>
              <button type="button" className="admin-shell-group" data-active={selected} data-open={expanded}
                aria-label={name} title={iconOnly ? name : undefined} aria-expanded={Boolean(expanded)}
                aria-controls={iconOnly ? (expanded ? "admin-sidebar-flyout" : undefined) : `admin-group-${group.id}`}
                onClick={(event) => {
                  if (iconOnly) {
                    const trigger = event.currentTarget;
                    const rect = trigger.getBoundingClientRect();
                    setFlyout(expanded ? null : { group, trigger, top: rect.top, left: rect.right + 12 });
                    return;
                  }
                  setOpenGroups((current) => open ? current.filter((id) => id !== group.id) : [...current, group.id]);
                  if (selected) setClosedActivePath(open ? pathname : "");
                }}>
                <Icon aria-hidden="true" />
                {!iconOnly && <span>{name}</span>}
                {!expanded && <AdminWorkBadge value={count} />}
                {!iconOnly && <FiChevronDown aria-hidden="true" className="admin-shell-chevron" />}
              </button>
              {!iconOnly && <div id={`admin-group-${group.id}`} className="admin-shell-subnav" data-open={open} inert={!open}>
                <div>{links(group)}</div>
              </div>}
            </div>;
          })}
        </nav>
      </div>
      <footer className="admin-shell-footer">
        <span className="admin-shell-connection" title={status}>
          <span data-connection={connection} aria-hidden="true" /><span className={iconOnly ? "sr-only" : undefined}>{status}</span>
        </span>
        <LanguageSwitcher direction="up" showCode />
      </footer>
      {flyout && iconOnly && <nav id="admin-sidebar-flyout" ref={popup} data-dashboard-surface="elevated"
        aria-label={label(flyout.group.label, flyout.group.english)} className="admin-shell-flyout app-bg-card"
        style={{ top: `clamp(8px, ${flyout.top}px, calc(100dvh - ${flyout.group.items.length * 38 + 57}px))`, left: flyout.left }}>
        <p>{label(flyout.group.label, flyout.group.english)}</p>{links(flyout.group)}
      </nav>}
    </aside>
    {mobileOpen && <button type="button" tabIndex={-1} className="admin-shell-backdrop" aria-label={label("Đóng menu", "Close menu")} onClick={onMobileClose} />}
  </>;
}
