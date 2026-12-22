import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { NotificationToast } from "@/components/notifications/NotificationToast";
import { AdminHeader } from "@/features/admin/components/AdminHeader";
import { AdminSidebar, type AdminConnection } from "@/features/admin/components/AdminSidebar";
import type { AdminCounts } from "@/features/admin/components/adminNavigation";
import AdminAiChatWidget from "@/features/admin/AdminAiChatWidget";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { useTheme } from "@/hooks/useTheme";
import { PATHS } from "@/routes/paths";
import { adminReconciliationApi } from "@/services/adminReconciliationApi";
import { useAdminSidebarCollapsed, setAdminSidebarCollapsed } from "@/utils/adminSidebarPreference";
import { adminAccentStyle, useAdminAppearance } from "@/utils/adminAppearancePreference";
import { adminSettingsApi } from "@/services/adminSettingsApi";
import { adminTransferApi } from "@/services/adminTransferApi";
import { transferChangedEvent } from "@/features/admin/transfers/transferPresentation";
import { aiApi } from "@/services/aiApi";
import { eventApi } from "@/services/eventApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { monitoringApi, monitoringIssuesChanged, resolveMonitoringError } from "@/services/monitoringApi";
import { payoutApi } from "@/services/payoutApi";
import { getCachedUserProfile, parseJwt, userApi } from "@/services/userApi";
import type { NotificationItem, UserProfile } from "@/types";
import { isAdminToken } from "@/utils/adminAccess";
import { openNotificationFromChrome } from "@/utils/navigateNotificationTarget";
import "./adminShell.css";

const desktopViewport = () => window.innerWidth >= 1024;
function subscribeToViewport(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function useAdminConnection(admin: boolean): AdminConnection {
  const [state, setState] = useState<AdminConnection>(() => navigator.onLine ? "unknown" : "offline");
  useEffect(() => {
    if (!admin) return;
    let timer: number;
    let version = 0;
    let failures = 0;
    const probe = async () => {
      const request = ++version;
      window.clearTimeout(timer);
      if (!navigator.onLine) { setState("offline"); return; }
      if (!document.hidden) {
        try {
          const services = await aiApi.getSystemHealth();
          if (request !== version) return;
          setState(Array.isArray(services) ? "online" : "unknown");
          failures = 0;
        } catch {
          if (request !== version) return;
          setState("unknown");
          failures = Math.min(failures + 1, 4);
        }
      }
      timer = window.setTimeout(probe, Math.min(60_000 * 2 ** failures, 600_000));
    };
    const refresh = () => void probe();
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      version += 1;
      window.clearTimeout(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [admin]);
  return state;
}

function useAdminCounts(admin: boolean, notificationCount: number) {
  const [counts, setCounts] = useState<AdminCounts>({});
  const [pendingPayouts, setPendingPayouts] = useState(0);
  useEffect(() => {
    if (!admin) return;
    let version = 0;
    let timer: number;
    const refresh = async () => {
      const request = ++version;
      try {
        const payouts = await payoutApi.getPendingPayouts();
        if (request === version && Array.isArray(payouts)) setPendingPayouts(new Set(payouts.map(p => p.id)).size);
      } catch {
        // Keep the last known count until the next update.
      }
    };
    const update = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 150);
    };
    void refresh();
    window.addEventListener("payouts-updated", update);
    window.addEventListener("payout-queue-changed", update);
    return () => {
      version++;
      window.clearTimeout(timer);
      window.removeEventListener("payouts-updated", update);
      window.removeEventListener("payout-queue-changed", update);
    };
  }, [admin]);
  const [monitoringIssues, setMonitoringIssues] = useState(0);
  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    let request = 0;
    const refresh = async () => {
      if (document.hidden) return;
      const version = ++request;
      try {
        const { count } = await monitoringApi.getIssueCount(controller.signal);
        if (!controller.signal.aborted && version === request) setMonitoringIssues(count);
      } catch (error) {
        const result = resolveMonitoringError(error);
        if (!controller.signal.aborted && version === request
            && (result.code === "MONITORING_DISABLED" || result.status === 401 || result.status === 403)) {
          setMonitoringIssues(0);
        }
      }
    };
    const update = () => void refresh();
    update();
    const timer = window.setInterval(update, 30_000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener(monitoringIssuesChanged, update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener(monitoringIssuesChanged, update);
    };
  }, [admin]);
  useEffect(() => {
    if (!admin) return;
    let version = 0;
    const controller = new AbortController();
    const refresh = async () => {
      const request = ++version;
      const [pending, updates, reconciliation, transfers] = await Promise.allSettled([
        eventApi.getApprovalEvents("PENDING", controller.signal),
        eventApi.getApprovalEvents("UPDATE_PENDING", controller.signal),
        adminReconciliationApi.getSummary(controller.signal),
        adminTransferApi.issueCount(controller.signal),
      ]);
      if (controller.signal.aborted || request !== version) return;
      const approvals = [pending, updates].flatMap((source) => source.status === "fulfilled" && Array.isArray(source.value) ? source.value : []);
      setCounts({
        [PATHS.ADMIN_EVENTS_APPROVAL]: new Set(approvals.map((event) => event.id).filter((id) => id != null).map(String)).size,
        // Other reconciliation queues can reference the same order.
        [PATHS.ADMIN_RECONCILIATION]: reconciliation.status === "fulfilled" ? reconciliation.value?.openExceptions ?? 0 : 0,
        [PATHS.ADMIN_RESALE_TICKETS]: transfers.status === "fulfilled" ? transfers.value.openCount : 0,
      });
    };
    const update = () => void refresh();
    update();
    window.addEventListener("approval-events-updated", update);
    window.addEventListener(transferChangedEvent, update);
    return () => {
      controller.abort();
      window.removeEventListener("approval-events-updated", update);
      window.removeEventListener(transferChangedEvent, update);
    };
  }, [admin, notificationCount]);
  return admin ? { ...counts, [PATHS.ADMIN_FINANCE]: pendingPayouts, [PATHS.ADMIN_SYSTEM_MONITORING]: monitoringIssues } : {};
}

export const AdminLayout = () => {
  const { t, i18n } = useTranslation();
  const label = (vi: string, en: string) => t(vi, { defaultValue: i18n.language.startsWith("en") ? en : vi });
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const admin = isAdminToken();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => getCachedUserProfile());
  const token = getKeycloakSession().getCurrentToken();
  const subject = token ? parseJwt(token)?.sub : undefined;
  const profileMatchesSession = !subject || !userProfile?.keycloakId || userProfile.keycloakId === subject;
  const profile = profileMatchesSession ? userProfile : null;
  const notificationTargets = ["ADMIN", subject, profile?.keycloakId, profile?.id].filter((id): id is string => Boolean(id));
  const notificationState = useNotificationSocket(notificationTargets);
  const { notifications, unreadCount, markAsRead, markAsUnread, markAllAsRead, latestToast, clearToast, removeNotification, pendingIds, markingAll, loading, error, reload } = notificationState;
  const counts = useAdminCounts(admin, notifications.length);
  const connection = useAdminConnection(admin);
  const desktop = useSyncExternalStore(subscribeToViewport, desktopViewport, () => true);
  const collapsed = useAdminSidebarCollapsed();
  const appearance = useAdminAppearance();
  const [toastDecision, setToastDecision] = useState<{ subject: string; notificationId: string; visible: boolean }>();
  useEffect(() => {
    if (!admin || !subject || !latestToast) return;
    let active = true;
    let version = 0;
    const update = () => {
      const request = ++version;
      const apply = (visible: boolean) => {
        if (active && request === version) setToastDecision({ subject, notificationId: latestToast.id, visible });
      };
      void adminSettingsApi.toastPolicy(latestToast).then(({ visible }) => apply(visible)).catch(() => apply(true));
    };
    update();
    window.addEventListener("admin-notifications-changed", update);
    return () => { active = false; window.removeEventListener("admin-notifications-changed", update); };
  }, [admin, subject, latestToast]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarButton = useRef<HTMLButtonElement>(null);
  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    if (!desktopViewport()) {
      const restoreFocus = () => {
        const drawer = document.getElementById("admin-sidebar");
        if (drawer?.dataset.drawerOpen === "false" &&
          (document.activeElement === document.body || drawer.contains(document.activeElement))) {
          sidebarButton.current?.focus({ preventScroll: true });
        }
      };
      requestAnimationFrame(restoreFocus);
      window.setTimeout(restoreFocus, 220);
    }
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const resize = () => { if (window.innerWidth >= 1024) setMobileOpen(false); };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [mobileOpen]);

  useEffect(() => {
    let version = 0;
    const checkAuth = () => {
      const request = ++version;
      if (!getKeycloakSession().isAuthenticated()) { setUserProfile(null); return; }
      setUserProfile(getCachedUserProfile());
      void userApi.getProfile().then((data) => {
        if (data && request === version) setUserProfile(data);
      }).catch(() => {});
    };
    const update = () => { version += 1; setUserProfile(getCachedUserProfile()); };
    checkAuth();
    window.addEventListener("storage", checkAuth);
    window.addEventListener("auth-changed", checkAuth);
    window.addEventListener("user-updated", update);
    return () => {
      version += 1;
      window.removeEventListener("storage", checkAuth);
      window.removeEventListener("auth-changed", checkAuth);
      window.removeEventListener("user-updated", update);
    };
  }, []);

  const onNotificationClick = (item: NotificationItem) => {
    clearToast();
    void openNotificationFromChrome(item, "admin", navigate, label);
  };

  const logout = async () => {
    await getKeycloakSession().logout();
    window.dispatchEvent(new Event("user-updated"));
    window.dispatchEvent(new Event("auth-changed"));
    navigate(PATHS.LOGIN, { replace: true });
  };

  return <div data-dashboard-shell="" data-admin-shell="" data-admin-density={appearance.density}
    style={adminAccentStyle(appearance.accent, isDark)} className="admin-shell app-bg-page font-sans antialiased">
    <AdminSidebar collapsed={collapsed} mobileOpen={mobileOpen} onMobileClose={closeMobile} onToggleCollapse={() => setAdminSidebarCollapsed(!collapsed)}
      counts={counts} connection={connection} label={label} />
    <div className="flex flex-1 min-w-0 flex-col" inert={mobileOpen && !desktop}>
      <AdminHeader label={label} sidebarExpanded={mobileOpen} sidebarButton={sidebarButton} onToggleSidebar={() => setMobileOpen(true)}
        isDark={isDark} onToggleTheme={toggleTheme} profile={profile} admin={admin} counts={counts} onLogout={() => void logout()}
        notifications={{
          notifications, unreadCount, onMarkAllAsRead: markAllAsRead, onMarkAsRead: markAsRead, onMarkAsUnread: markAsUnread,
          onDelete: removeNotification, pendingIds, markingAll, loading, error, onRetry: () => void reload(),
          onNotificationClick, viewAllLink: PATHS.ADMIN_NOTIFICATIONS,
          viewAllText: label("Xem tất cả thông báo", "View all notifications"), titleText: label("Thông báo hệ thống", "System notifications"),
        }} />
      <main className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto">
        <Outlet context={notificationState} />
      </main>
    </div>
    <NotificationToast toast={latestToast && toastDecision?.subject === subject
      && toastDecision?.notificationId === latestToast.id && toastDecision.visible ? latestToast : null}
      onToastClick={onNotificationClick} onClose={clearToast}
      actionText={latestToast?.userId === "ADMIN" ? label("Nhấn để kiểm duyệt ngay →", "Click to review now →") : label("Xem chi tiết thông báo", "View notification details")}
      accentColor="blue" />
    <AdminAiChatWidget />
  </div>;
};

export default AdminLayout;

