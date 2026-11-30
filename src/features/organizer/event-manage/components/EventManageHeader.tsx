import React, { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { PATHS } from "@/routes/paths";
import { openNotificationFromChrome } from "@/utils/navigateNotificationTarget";
import { useLabel } from "@/components/notifications/useLabel";
import { useTheme } from "@/hooks/useTheme";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile, userApi } from "@/services/userApi";
import type { UserProfile } from "@/types";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { NotificationToast } from "@/components/notifications/NotificationToast";
import {
  FiMenu,
  FiSun,
  FiMoon,
  FiChevronDown,
  FiExternalLink
} from "react-icons/fi";
import { AccountDropdownMenu, AccountAvatar, AccountGreetingLabel } from "@/components/common/AccountDropdownMenu";

import type { NotificationItem } from "@/types";

/** Props của thanh đầu trang quản lý sự kiện: dữ liệu sự kiện (lấy tên làm tiêu đề mặc định) và hàm mở sidebar trên màn hình nhỏ. */
interface EventManageHeaderProps {
  eventData?: {
    title?: string;
    [key: string]: unknown;
  } | null;
  onOpenSidebar: () => void;
}

/**
 * Thanh đầu trang của khu quản lý sự kiện: nút mở sidebar, tiêu đề theo tab hiện tại, đổi giao diện sáng tối,
 * thông báo thời gian thực (socket) và menu tài khoản (hồ sơ, đăng xuất).
 */
export const EventManageHeader: React.FC<EventManageHeaderProps> = ({
  eventData,
  onOpenSidebar
}) => {
  const { t } = useTranslation();
  const { label } = useLabel();
  const { eventId } = useParams<{ eventId: string }>();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    getKeycloakSession().isAuthenticated()
  );
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() =>
    getCachedUserProfile()
  );

  const accountDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Đọc trạng thái đăng nhập; nếu đã đăng nhập thì lấy hồ sơ từ bộ nhớ đệm rồi làm mới từ API, ngược lại xóa hồ sơ. */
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
          .catch(() => {});
      } else {
        setUserProfile(null);
      }
    };

    /** Cập nhật hồ sơ hiển thị khi có sự kiện {@code user-updated}. */
    const handleProfileUpdate = () => {
      setUserProfile(getCachedUserProfile());
    };

    checkAuth();
    window.addEventListener("user-updated", handleProfileUpdate);
    return () => {
      window.removeEventListener("user-updated", handleProfileUpdate);
    };
  }, []);

  const userTargetIds = [userProfile?.keycloakId, userProfile?.id].filter(Boolean) as string[];
  const { notifications, unreadCount, markAsRead, markAsUnread, markAllAsRead, latestToast, clearToast, removeNotification, pendingIds, markingAll, loading, error, reload } = useNotificationSocket(userTargetIds, { channel: "ALL" });

  /** Ẩn toast và chuyển tới trang đích của thông báo (nếu có). */
  const handleNotificationClick = (n: NotificationItem) => {
    clearToast();
    void openNotificationFromChrome(n, "organizer", navigate, label);
  };

  useEffect(() => {
    /** Đóng menu tài khoản khi bấm ra ngoài vùng menu. */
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

  /** Đăng xuất Keycloak, xóa hồ sơ trong state, phát sự kiện báo đổi tài khoản rồi về trang chủ. */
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

  const isAdmin =
    userProfile?.roles?.some(
      (r) => r.toUpperCase() === "ADMIN" || r.toUpperCase() === "ROLE_ADMIN"
    ) || false;

  /** Trả tiêu đề thanh đầu trang theo đường dẫn của tab hiện tại; không khớp tab nào thì dùng tên sự kiện. */
  const getHeaderTitle = () => {
    const p = location.pathname;
    if (p.endsWith("/overview")) return t("Phân tích & Báo cáo sự kiện");
    if (p.endsWith("/orders")) return t("Danh sách đơn hàng");
    if (p.endsWith("/checkin")) return t("Check-in soát vé");
    if (p.endsWith("/members")) return t("Thành viên Ban tổ chức");
    if (p.endsWith("/announcements")) return t("Soạn thông báo");
    if (p.endsWith("/vouchers")) return t("Mã giảm giá (Voucher)");
    if (p.endsWith("/seating")) return t("Sơ đồ ghế & Khán phòng");
    if (p.endsWith("/ticket-assign")) return t("Cài đặt hạng vé");
    if (p.endsWith("/transfers")) return t("Chuyển nhượng vé");
    if (p.endsWith("/showtimes")) return t("Quản lý suất diễn");
    if (p.endsWith("/edit")) return t("Chỉnh sửa thông tin sự kiện");
    return eventData?.title || t("Quản trị sự kiện");
  };

  return (
    <>
      <NotificationToast
        toast={latestToast}
        onToastClick={handleNotificationClick}
        onClose={clearToast}
        actionText={t("Nhấn để xem chi tiết →")}
        accentColor="blue"
      />

      <header data-dashboard-surface="topbar" className="sticky top-0 z-30 app-bg-header border-b app-border backdrop-blur-md px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
        {/* Tiêu đề bên trái thanh đầu trang */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="lg:hidden p-2 rounded-xl app-bg-card border app-border app-text-main cursor-pointer"
          > 
            <FiMenu className="w-5 h-5" />
          </button>
          <div className="space-y-0.5">
            <h1 className="text-base md:text-lg font-black app-text-main tracking-tight flex items-center gap-2">
              {getHeaderTitle()}
            </h1>
            {eventData?.title && (
              <p className="text-[11px] app-text-muted font-medium line-clamp-1">
                {t("Sự kiện:")} <span className="font-bold text-blue-600 dark:text-blue-400">{eventData.title}</span>
              </p>
            )}
          </div>
        </div>

        {/* Nhóm điều khiển bên phải */}
        <div className="flex items-center gap-3">
          {/* Nút xem trang công khai của sự kiện */}
          {eventId && (
            <Link
              to={`/events/${eventId}`}
              target="_blank"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 hover:bg-blue-100 transition-all"
            >
              <FiExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Xem trên Web")}</span>
            </Link>
          )}

          {/* Nút đổi giao diện sáng tối */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl app-bg-card app-text-main border app-border hover:opacity-80 transition-all cursor-pointer"
            title={isDark ? t("Chuyển sang Chế độ Sáng") : t("Chuyển sang Chế độ Tối")}
          >
            {isDark ? <FiSun className="w-4 h-4 text-amber-400" /> : <FiMoon className="w-4 h-4" />}
          </button>

          {/* Chuông thông báo và danh sách thả xuống */}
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
            viewAllText={t("Xem tất cả thông báo")}
            titleText={t("Thông báo Ban tổ chức")}
          />

          {/* Menu thả xuống của tài khoản */}
          {isAuthenticated ? (
            <div ref={accountDropdownRef} className="relative group py-1">
              <button
                type="button"
                onClick={() => setIsAccountOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer active:scale-95"
                aria-expanded={isAccountOpen}
                aria-haspopup="menu"
              >
                <AccountAvatar avatarUrl={userProfile?.avatarUrl} initial={userInitial} />
                <span className="hidden sm:inline whitespace-nowrap">
                  <AccountGreetingLabel fullName={userProfile?.fullName} />
                </span>
                <FiChevronDown
                  className={`w-3.5 h-3.5 opacity-80 transition-transform duration-200 ${
                    isAccountOpen ? "rotate-180" : "group-hover:rotate-180"
                  }`}
                />
              </button>

              {/* Nội dung menu tài khoản */}
              <AccountDropdownMenu
                isOpen={isAccountOpen}
                onClose={() => setIsAccountOpen(false)}
                onLogout={handleLogout}
                showAdminDashboard={isAdmin}
              />
            </div>
          ) : (
            <Link
              to={PATHS.LOGIN}
              className="text-xs font-bold text-blue-600 hover:underline px-2 py-1"
            >
              {t("Đăng nhập")}
            </Link>
          )}
        </div>
      </header>

      {/* Toast thông báo thời gian thực cho người quản lý sự kiện */}
      <NotificationToast
        toast={latestToast}
        onToastClick={handleNotificationClick}
        onClose={clearToast}
        actionText={t("Nhấn để xem chi tiết →")}
        accentColor="blue"
      />
    </>
  );
};

export default EventManageHeader;
