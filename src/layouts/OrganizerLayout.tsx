import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import React, { useState, useEffect, useRef } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "@/routes/paths";
import { openNotificationFromChrome } from "@/utils/navigateNotificationTarget";
import { useLabel } from "@/components/notifications/useLabel";
import { useTheme } from "@/hooks/useTheme";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile, userApi } from "@/services/userApi";
import type { UserProfile, NotificationItem } from "@/types";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { NotificationToast } from "@/components/notifications/NotificationToast";

import {
  FiStar,
  FiFolder,
  FiFileText,
  FiPlusCircle,
  FiSun,
  FiMoon,
  FiMenu,
  FiX,
  FiHome,
  FiChevronDown,
  FiMessageSquare,
} from "react-icons/fi";
import {
  LuTicket,
  LuGem,
  LuCalendarDays,
  LuChartColumn,
  LuBuilding2,
  LuLogOut,
  LuUser,
} from "react-icons/lu";
import { BrandLogo } from "@/components/common/BrandLogo";
import { OrganizerSidebarBackground } from "@/components/common/OrganizerSidebarBackground";

/** Bố cục khu vực ban tổ chức: thanh bên điều hướng, thanh trên cùng có tiêu đề, chuông thông báo và menu tài khoản, cùng vùng nội dung trang con. */
export const OrganizerLayout: React.FC = () => {
  const { t: translate } = useTranslation();
  const { label } = useLabel();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    getKeycloakSession().isAuthenticated()
  );
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() =>
    getCachedUserProfile()
  );

  const accountDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Cập nhật trạng thái đăng nhập và hồ sơ: dùng bản lưu đệm rồi làm mới từ API; chưa đăng nhập thì xóa hồ sơ. */
    const checkAuth = () => {
      const authed = getKeycloakSession().isAuthenticated();
      setIsAuthenticated(authed);
      if (authed) {
        setUserProfile(getCachedUserProfile());
        userApi
          .getProfile()
          .then((data) => {
            if (data) setUserProfile(data);
          })
          .catch(() => { });
      } else {
        setUserProfile(null);
      }
    };

    /** Cập nhật hồ sơ từ bản lưu đệm khi hồ sơ người dùng thay đổi. */
    const handleProfileUpdate = () => {
      setUserProfile(getCachedUserProfile());
    };

    checkAuth();
    window.addEventListener("storage", checkAuth);
    window.addEventListener("auth-changed", checkAuth);
    window.addEventListener("user-updated", handleProfileUpdate);
    return () => {
      window.removeEventListener("storage", checkAuth);
      window.removeEventListener("auth-changed", checkAuth);
      window.removeEventListener("user-updated", handleProfileUpdate);
    };
  }, [navigate]);

  const userTargetIds = [userProfile?.keycloakId, userProfile?.id].filter(Boolean) as string[];
  const isAdmin = Boolean(userProfile?.roles?.includes("ADMIN"));
  const notificationState = useNotificationSocket(userTargetIds, { channel: "ALL" });
  const { notifications, unreadCount, markAsRead, markAsUnread, markAllAsRead, latestToast, clearToast, removeNotification, pendingIds, markingAll, loading, error, reload } = notificationState;

  /** Ẩn toast và chuyển tới trang liên quan dành cho ban tổ chức nếu có. */
  const handleNotificationClick = (n: NotificationItem) => {
    clearToast();
    void openNotificationFromChrome(n, "organizer", navigate, label);
  };

  useEffect(() => {
    /** Đóng menu tài khoản khi bấm chuột ngoài vùng menu. */
    const handleClickOutside = (event: MouseEvent) => {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setIsAccountOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /** Đăng xuất Keycloak và xóa trạng thái đăng nhập cùng hồ sơ cục bộ. */
  const handleLogout = async () => {
    await getKeycloakSession().logout();
    setIsAuthenticated(false);
    setUserProfile(null);
    setIsAccountOpen(false);
    window.dispatchEvent(new Event("user-updated"));
    window.dispatchEvent(new Event("auth-changed"));
    navigate(PATHS.HOME, { replace: true });
  };

  const userInitial = (
    userProfile?.fullName?.[0] ||
    userProfile?.email?.[0] ||
    "M"
  ).toUpperCase();


  const sidebarItems: { label: string; path: string; search?: string; icon: React.ReactNode }[] = [
    {
      label: "Sự kiện của tôi",
      path: "/organizer/my-events",
      icon: <FiStar className="w-4 h-4 shrink-0" />,
    },
    {
      label: "Ban tổ chức của tôi",
      path: PATHS.ORGANIZER_ORGANIZATIONS,
      icon: <LuBuilding2 className="w-4 h-4 shrink-0" />,
    },
    {
      label: "Đánh giá & phản hồi",
      path: PATHS.ORGANIZER_REVIEWS,
      icon: <FiMessageSquare className="w-4 h-4 shrink-0" />,
    },
    {
      label: "Bài viết của tôi",
      path: PATHS.ORGANIZER_POSTS,
      icon: <FiFileText className="w-4 h-4 shrink-0" />,
    },
    {
      label: "Doanh thu & Rút tiền",
      path: PATHS.FINANCE,
      icon: <FiFolder className="w-4 h-4 shrink-0" />,
    },
    {
      label: "Điều khoản Ban tổ chức",
      path: "/organizer/terms",
      icon: <FiFileText className="w-4 h-4 shrink-0" />,
    },
  ];

  /** Trả tiêu đề thanh trên cùng theo đường dẫn hiện tại; đường dẫn không nhận ra thì dùng "Organizer Center". */
  const getHeaderTitle = () => {
    if (location.pathname === "/organizer/my-events") return "Sự kiện của tôi";
    if (location.pathname === PATHS.ORGANIZER_ORGANIZATIONS) return "Ban tổ chức của tôi";
    if (location.pathname === PATHS.ORGANIZER_REVIEWS) return "Đánh giá & phản hồi";
    if (location.pathname === PATHS.ORGANIZER_NOTIFICATIONS) return "Thông báo Ban tổ chức";
    if (location.pathname === PATHS.ORGANIZER_POSTS || location.pathname.startsWith(`${PATHS.ORGANIZER_POSTS}/`)) {
      return "Bài viết của tôi";
    }
    if (location.pathname === "/organizer/finance" || location.pathname === "/organizer/reports") {
      return "Doanh thu & Rút tiền";
    }
    if (location.pathname === "/organizer/terms") return "Điều khoản cho Ban tổ chức";
    if (location.pathname === "/organizer/create-event") return "Tạo sự kiện";
    return "Organizer Center";
  };

  return (
    <div data-dashboard-shell="" className="min-h-screen flex app-bg-page transition-colors duration-300 font-sans antialiased">
      {/* Left side bar */}
      <aside
        data-dashboard-surface="brand-sidebar"
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 isolate bg-[#eef5ff] dark:bg-[#0b0f17] border-r border-blue-200/70 dark:border-white/10 flex flex-col transition-transform duration-300 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
      >
        <div className="relative flex-1 min-h-0 flex flex-col">
          <OrganizerSidebarBackground />

          <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar p-4 space-y-6">
            {/* Brand Logo & Organizer Center Title */}
            <div className="flex items-center justify-between pb-3 border-b border-blue-200/70 dark:border-white/10">
              <Link to={PATHS.HOME} className="flex flex-col items-start gap-1 group min-w-0">
                <BrandLogo className="h-9 w-[135px] shrink-0 transition-opacity group-hover:opacity-90" />
                <span className="pl-0.5 text-[11px] font-extrabold tracking-tight text-blue-600 dark:text-blue-400 leading-none">
                  {translate("Organizer Center")}
                </span>
              </Link>

              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="lg:hidden p-1.5 rounded-lg app-text-muted hover:app-text-main cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="space-y-1.5">
              {sidebarItems.map((item) => {
                const isActive =
                  location.pathname === item.path ||
                  (item.path === PATHS.ORGANIZER_POSTS && location.pathname.startsWith(`${PATHS.ORGANIZER_POSTS}/`)) ||
                  (item.path === PATHS.FINANCE && location.pathname.startsWith(`${PATHS.FINANCE}/withdrawals/`));
                return (
                  <Link
                    key={item.label}
                    to={item.search ? { pathname: item.path, search: item.search } : item.path}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setIsSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus:not-focus-visible:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${isActive
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25"
                      : "text-slate-800 dark:text-slate-100 hover:bg-white/70 dark:hover:bg-white/10"
                      }`}
                  >
                    {item.icon}
                    <span>{translate(item.label)}</span>
                  </Link>
                );
              })}

              <Link
                to={PATHS.HOME}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition-all cursor-pointer mt-4 border-t border-blue-200/70 dark:border-white/10 pt-3"
              >
                <FiHome className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <span>{translate("Quay lại HaloTicket")}</span>
              </Link>
            </nav>
          </div>
        </div>

        {/* Bottom Language Switcher */}
        <div data-dashboard-surface="sidebar-footer" className="relative z-20 shrink-0 px-4 py-3 border-t border-blue-300/60 dark:border-white/10 bg-gradient-to-b from-[#b3d2fe] to-[#c7dffe] dark:from-[#0a0f1b] dark:to-[#080d17] flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{translate("Ngôn ngữ")}</span>
          <LanguageSwitcher direction="up" />
        </div>
      </aside>

      {/* Backdrop overlay for mobile sidebar */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Right main content area  */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top header bar */}
        <header data-dashboard-surface="topbar" className="sticky top-0 z-30 app-bg-header border-b app-border backdrop-blur-md px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl app-bg-card border app-border app-text-main cursor-pointer"
            >
              <FiMenu className="w-5 h-5" />
            </button>
            <h1 className="text-base md:text-lg font-black app-text-main tracking-tight">
              {translate(getHeaderTitle())}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Create Event CTA */}
            <Link
              to="/organizer/create-event"
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <FiPlusCircle className="w-4 h-4" />
              <span>{translate("Tạo sự kiện")}</span>
            </Link>
            {/* Dark Mode Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl app-bg-card app-text-main border app-border hover:opacity-80 transition-all cursor-pointer"
              title={isDark ? translate("Chuyển sang Chế độ Sáng") : translate("Chuyển sang Chế độ Tối")}
            >
              {isDark ? <FiSun className="w-4 h-4 text-amber-400" /> : <FiMoon className="w-4 h-4" />}
            </button>

            {/* Notification Bell Dropdown */}
            <NotificationDropdown
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkAllAsRead={markAllAsRead}
              onMarkAsRead={markAsRead}
              onMarkAsUnread={markAsUnread}
              onDelete={removeNotification}
              pendingIds={pendingIds}
              markingAll={markingAll}
              loading={loading}
              error={error}
              onRetry={() => void reload()}
              onNotificationClick={handleNotificationClick}
              viewAllLink={PATHS.ORGANIZER_NOTIFICATIONS}
              viewAllText={translate("Xem tất cả thông báo")}
              titleText={translate("Thông báo Ban tổ chức")}
            />

            {/* User Profile Account Dropdown (Synchronized with MainLayout Header) */}
            {isAuthenticated ? (
              <div ref={accountDropdownRef} className="relative group py-1">
                <button
                  type="button"
                  onClick={() => setIsAccountOpen((prev) => !prev)}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer active:scale-95"
                  aria-expanded={isAccountOpen}
                  aria-haspopup="menu"
                >
                  <span className="w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center font-bold text-[10px]">
                    {userInitial}
                  </span>
                  <span className="hidden sm:inline">
                    {userProfile?.fullName || translate("Tài khoản")}
                  </span>
                  <FiChevronDown
                    className={`w-3.5 h-3.5 opacity-80 transition-transform duration-200 ${isAccountOpen ? "rotate-180" : "group-hover:rotate-180"
                      }`}
                  />
                </button>

                {/* Account Hover Dropdown Menu */}
                <div
                  className={`absolute right-0 top-full pt-2 w-56 transition-all duration-200 z-50 origin-top-right ${isAccountOpen
                    ? "opacity-100 pointer-events-auto translate-y-0 scale-100"
                    : "opacity-0 pointer-events-none -translate-y-1 scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:scale-100"
                    }`}
                  role="menu"
                >
                  <div data-dashboard-surface="elevated" className="app-bg-card border app-border rounded-2xl p-2 shadow-2xl space-y-1 app-text-main animate-in zoom-in-95">
                    {/* Customer section */}
                    <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider">
                      {translate("Cá nhân")} </div>

                    <Link
                      to={PATHS.MY_TICKETS}
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                    >
                      <LuTicket className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{translate("Vé của tôi")}</span>
                    </Link>

                    <Link
                      to={PATHS.PROFILE}
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                    >
                      <LuUser className="w-4 h-4 text-blue-500 shrink-0" />
                      <span>{translate("Thông tin cá nhân")}</span>
                    </Link>

                    <Link
                      to="/profile?tab=membership"
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors w-full text-left cursor-pointer"
                    >
                      <LuGem className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>{translate("Thẻ thành viên")}</span>
                    </Link>

                    <div className="my-1 border-t app-border" />

                    {/* Organizer section */}
                    <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider">
                      {translate("Ban Tổ Chức")} </div>

                    <Link
                      to={PATHS.MY_EVENTS}
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                    >
                      <LuCalendarDays className="w-4 h-4 text-blue-500 shrink-0" />
                      <span>{translate("Quản lý sự kiện")}</span>
                    </Link>

                    <Link
                      to={PATHS.REPORTS}
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                    >
                      <LuChartColumn className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span>{translate("Doanh thu & Rút tiền")}</span>
                    </Link>

                    <Link
                      to={PATHS.TERMS}
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                    >
                      <LuBuilding2 className="w-4 h-4 text-purple-500 shrink-0" />
                      <span>{translate("Hồ sơ Ban tổ chức")}</span>
                    </Link>

                    {isAdmin && (
                      <Link
                        to={PATHS.ADMIN_DASHBOARD}
                        onClick={() => setIsAccountOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-purple-50 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-400 text-xs font-bold transition-colors"
                      >
                        <LuBuilding2 className="w-4 h-4 text-purple-600 shrink-0" />
                        <span>{translate("Trang Quản trị Admin")}</span>
                      </Link>
                    )}

                    <div className="my-1 border-t app-border" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-rose-600 text-xs font-medium transition-colors w-full text-left cursor-pointer"
                    >
                      <LuLogOut className="w-4 h-4 shrink-0" />
                      <span>{translate("Đăng xuất")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                to={PATHS.LOGIN}
                className="text-xs font-bold text-blue-600 hover:underline px-2 py-1"
              >
                {translate("Đăng nhập")} </Link>
            )}
          </div>
        </header>

        {/* Dynamic Organizer Page Content (CreateEvent, etc.) */}
        <main className="flex-1">
          <Outlet context={notificationState} />
        </main>
      </div>

      {/* Realtime Toast Popup Banner for Organizer - Root Level */}
      <NotificationToast
        toast={latestToast}
        onToastClick={handleNotificationClick}
        onClose={clearToast}
        actionText={translate("Nhấn để xem chi tiết →")}
        accentColor="blue"
      />

    </div>
  );
};

export default OrganizerLayout;

