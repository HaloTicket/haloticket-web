import { useTranslation } from "react-i18next";
import { i18n, setLanguage } from "@/i18n";
import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "@/routes/paths";
import { openNotificationFromChrome } from "@/utils/navigateNotificationTarget";
import { useLabel } from "@/components/notifications/useLabel";
import { useTheme } from "@/hooks/useTheme";
import SearchOverlayModal from "./SearchOverlayModal";
import { addSearchHistory } from "@/utils/searchHistory";
import { eventApi } from "@/services/eventApi";
import { getCachedUserProfile, userApi, type UserProfile } from "@/services/userApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { adminConfigApi } from "@/services/adminConfigApi";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { NotificationToast } from "@/components/notifications/NotificationToast";
import type { NotificationItem } from "@/types";
import { VietnamFlag, UKFlag } from "./common/FlagIcons";
import { LoginRequiredModal } from "./common/LoginRequiredModal";
import {
  FiSearch,
  FiPlusCircle,
  FiSun,
  FiMoon,
  FiMenu,
  FiX,
  FiChevronDown,
} from "react-icons/fi";
import {
  LuTicket,
  LuGem,
  LuCalendarDays,
  LuChartColumn,
  LuBuilding2,
  LuLogOut,
  LuUser,
  LuStar,
} from "react-icons/lu";

/**
 * Thanh đầu trang của khách hàng: logo, ô tìm kiếm, danh mục, chuyển giao diện sáng/tối, ngôn ngữ,
 * chuông thông báo và menu tài khoản (kèm menu di động). Tự đồng bộ trạng thái đăng nhập và hồ sơ người dùng.
 */
export const Header: React.FC = () => {
  const { t: translate } = useTranslation();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    return location.pathname === "/search" && q ? q : "";
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const lang = i18n.resolvedLanguage;
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    getKeycloakSession().isAuthenticated()
  );
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() =>
    getCachedUserProfile()
  );

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);
  const accountDropdownRef = useRef<HTMLDivElement>(null);

  const currentNavKey = location.pathname + location.search;
  const [prevNavKey, setPrevNavKey] = useState(currentNavKey);

  // Đồng bộ state ngay trong lúc render khi đổi route, tránh phải chạy thêm effect gây render dây chuyền
  if (prevNavKey !== currentNavKey) {
    setPrevNavKey(currentNavKey);
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    setSearchQuery(location.pathname === "/search" && q ? q : "");
    setIsSearchOpen(false);
    setIsMobileMenuOpen(false);
    setIsAccountOpen(false);
    setIsLangOpen(false);
    setShowLoginModal(false);
  }

  // Kiểm tra đăng nhập và thông tin người dùng khi mount, đồng bộ theo các sự kiện storage/hồ sơ
  useEffect(() => {
    /** Cập nhật trạng thái đăng nhập; nếu đã đăng nhập thì lấy hồ sơ từ cache rồi làm mới từ API, ngược lại xóa hồ sơ. */
    const checkAuth = () => {
      const authed = getKeycloakSession().isAuthenticated();
      setIsAuthenticated(authed);
      if (authed) {
        setUserProfile(getCachedUserProfile());
        userApi.getProfile().then((data) => {
          if (data) setUserProfile(data);
        }).catch(() => { });
      } else {
        setUserProfile(null);
      }
    };

    /** Nạp lại hồ sơ người dùng từ cache khi có sự kiện `user-updated`. */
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
  }, []);

  // Đóng các dropdown khi bấm ra ngoài hoặc nhấn phím Escape
  useEffect(() => {
    /** Đóng dropdown tìm kiếm, ngôn ngữ, tài khoản nào mà lần bấm chuột nằm ngoài vùng của nó. */
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
      if (
        langDropdownRef.current &&
        !langDropdownRef.current.contains(event.target as Node)
      ) {
        setIsLangOpen(false);
      }
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setIsAccountOpen(false);
      }
    };

    /** Đóng cả ba dropdown khi người dùng nhấn Escape. */
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsLangOpen(false);
        setIsAccountOpen(false);
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  /** Đăng xuất Keycloak, xóa trạng thái cục bộ, phát sự kiện đồng bộ rồi về trang chủ. */
  const handleLogout = async () => {
    await getKeycloakSession().logout();
    setIsAuthenticated(false);
    setUserProfile(null);
    setIsAccountOpen(false);
    setIsMobileMenuOpen(false);
    window.dispatchEvent(new Event("user-updated"));
    window.dispatchEvent(new Event("auth-changed"));
    navigate(PATHS.HOME, { replace: true });
  };

  /** Gửi tìm kiếm: bỏ qua chuỗi rỗng; lưu lịch sử, ghi log truy vấn rồi chuyển tới trang `/search`. */
  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    addSearchHistory(trimmed);
    eventApi.logSearchQuery(trimmed);
    setIsSearchOpen(false);
    setIsMobileMenuOpen(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const userInitial = (
    userProfile?.fullName?.[0] ||
    userProfile?.email?.[0] ||
    "M"
  ).toUpperCase();

  const [categories, setCategories] = useState<{ label: string; path: string }[]>([
    { label: "Vé bán lại", path: "/resale-ticket" },
    { label: "Blog", path: "/blog" },
  ]);

  useEffect(() => {
    adminConfigApi.getCategories().then(res => {
      type HeaderCategory = { id: string; name: string; slug?: string; active?: boolean; status?: string };
      const cats: unknown = (res as { data?: unknown } | null)?.data || res;
      if (Array.isArray(cats)) {
        const dynamicCats = (cats as HeaderCategory[])
          .filter(c => c.active && c.status !== "INACTIVE")
          .map(c => ({ label: c.name, path: `/category/${encodeURIComponent(c.slug?.trim() || c.id)}` }));

        setCategories([
          ...dynamicCats,
          { label: "Vé bán lại", path: "/resale-ticket" },
          { label: "Blog", path: "/blog" },
        ]);
      }
    }).catch(() => { });
  }, []);

  const isBookingFlow = location.pathname.includes("select-ticket") || location.pathname.includes("checkout");

  return (
    <header id="site-header" className={`${isBookingFlow ? 'relative z-30' : 'sticky top-0 z-50'} app-bg-header border-b app-border transition-colors duration-300`}>
      {/* Top Header Bar */}
      <div className="w-full max-w-[1340px] mx-auto px-3 sm:px-6 md:px-12 lg:px-16 py-3.5 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Logo */}
        <Link
          to={PATHS.HOME}
          aria-label="HaloTicket — Trang chủ"
          className="relative block h-14 w-28 min-[375px]:w-32 sm:w-48 lg:w-52 shrink-0 overflow-hidden rounded-md transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <svg
            viewBox="40 80 2100 560"
            className="block h-full w-full"
            role="img"
            aria-label="HaloTicket"
          >
            <image
              href="/assets/brand/logo-light.png"
              width="2172"
              height="724"
              className={`transition-opacity duration-200 motion-reduce:transition-none ${isDark ? "opacity-0" : "opacity-100"}`}
            />
            <image
              href="/assets/brand/logo-dark.png"
              width="2172"
              height="724"
              className={`transition-opacity duration-200 motion-reduce:transition-none ${isDark ? "opacity-100" : "opacity-0"}`}
            />
          </svg>
        </Link>

        {/* Search Bar Component & Overlay Modal (Desktop) */}
        <div
          ref={searchContainerRef}
          className="hidden lg:flex items-center grow max-w-xl relative"
        >
          <form onSubmit={handleSearchSubmit} className="relative w-full flex items-center">
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!isSearchOpen) setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearchSubmit(e);
                }
              }}
              placeholder={translate("Bạn tìm gì hôm nay?")}
              className="header-search-input w-full app-bg-card app-text-main placeholder-zinc-400 text-sm rounded-xl pl-4 pr-12 py-2.5 border app-border focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all shadow-xs"
            />
            <button
              type="submit"
              aria-label={translate("Tìm kiếm")}
              className="absolute right-1.5 grid place-items-center w-9 h-9 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 rounded-lg transition-colors cursor-pointer"
            >
              <FiSearch className="w-5 h-5" aria-hidden="true" />

            </button>
          </form>

          {/* Interactive Search Overlay Modal Popover */}
          <SearchOverlayModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            searchQuery={searchQuery}
            onSelectKeyword={(kw) => {
              addSearchHistory(kw);
              eventApi.logSearchQuery(kw);
              setSearchQuery(kw);
              navigate(`/search?q=${encodeURIComponent(kw)}`);
            }}
          />
        </div>

        {/* Header Right Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          {/* Button Create Event (Desktop) */}
          <Link
            to="/organizer/create-event"
            onClick={(e) => {
              if (!isAuthenticated) {
                e.preventDefault();
                navigate(PATHS.LOGIN);
              }
            }}
            className="group hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-bold shadow-md transition-all duration-300 bg-blue-600 text-white hover:bg-blue-700 active:scale-95 cursor-pointer"
          >
            <FiPlusCircle className="w-4 h-4 group-hover:rotate-90 transition-transform duration-500 shrink-0" />
            <span>{translate("Tạo sự kiện")}</span>
          </Link>

          {/* My Tickets (Desktop) */}
          <Link
            to={PATHS.MY_TICKETS}
            onClick={(e) => {
              if (!isAuthenticated) {
                e.preventDefault();
                setShowLoginModal(true);
              }
            }}
            className="header-my-tickets hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium app-text-main transition-colors whitespace-nowrap cursor-pointer"
          >
            <LuTicket className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{translate("Vé của tôi")}</span>
          </Link>

          <div className="h-6 w-px app-border hidden lg:block" />

          {isAuthenticated && (
            <UnifiedNotificationBell
              userIds={[userProfile?.keycloakId, userProfile?.id].filter(Boolean) as string[]}
            />
          )}

          {/* Auth Dropdown (Ảnh 1) */}
          {isAuthenticated ? (
            <div ref={accountDropdownRef} className="relative group py-1">
              <button
                type="button"
                onClick={() => setIsAccountOpen((prev) => !prev)}
                className="flex h-9 w-9 sm:h-auto sm:w-auto shrink-0 items-center justify-center gap-2 sm:px-3.5 sm:py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer active:scale-95"
                aria-label={translate("Tài khoản")}
                aria-expanded={isAccountOpen}
                aria-haspopup="menu"
              >
                <span className="w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center font-bold text-[10px]">
                  {userProfile?.avatarUrl?.startsWith("https://") && failedAvatar !== userProfile.avatarUrl ? (
                    <img src={userProfile.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" onError={() => setFailedAvatar(userProfile.avatarUrl)} />
                  ) : userInitial}
                </span>
                <span className="hidden sm:inline whitespace-nowrap">{translate("Tài khoản")}</span>
                <FiChevronDown
                  className={`hidden sm:block w-3.5 h-3.5 opacity-80 transition-transform duration-200 ${isAccountOpen ? "rotate-180" : "group-hover:rotate-180"
                    }`}
                />
              </button>

              {/* Account Hover Dropdown Menu (Ảnh 1) */}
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
                    {translate("Cá nhân")}</div>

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

                  <Link
                    to={PATHS.MY_REVIEWS}
                    onClick={() => setIsAccountOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                  >
                    <LuStar className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{translate("Đánh giá của tôi")}</span>
                  </Link>

                  <div className="my-1 border-t app-border" />

                  {/* Organizer section */}
                  <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider">
                    {translate("Ban Tổ Chức")}</div>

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
                    <span>{translate("Doanh thu & Đối soát")}</span>
                  </Link>

                  <Link
                    to={PATHS.TERMS}
                    onClick={() => setIsAccountOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                  >
                    <LuBuilding2 className="w-4 h-4 text-purple-500 shrink-0" />
                    <span>{translate("Hồ sơ Ban tổ chức")}</span>
                  </Link>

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
            <div className="hidden sm:flex items-center text-sm font-bold whitespace-nowrap">
              <Link to={PATHS.LOGIN} className="header-auth-login px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer">
                {translate("Đăng nhập")}
              </Link>
              <span aria-hidden="true" className="app-text-muted font-normal mx-1">|</span>
              <Link to={PATHS.REGISTER} className="header-auth-register px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer">
                {translate("Đăng ký")}
              </Link>
            </div>
          )}

          {/* Language Flag Dropdown (Ảnh 2) */}
          <div ref={langDropdownRef} className="relative group hidden sm:block py-1">
            <button
              type="button"
              onClick={() => setIsLangOpen((prev) => !prev)}
              className="flex cursor-pointer items-center gap-1.5 px-1.5 py-1.5 text-sm font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400"
              title={translate("Ngôn ngữ")}
              aria-label={translate("Chọn ngôn ngữ")}
            >
              {lang === "vi" ? (
                <VietnamFlag className="w-5 h-5" />
              ) : (
                <UKFlag className="w-5 h-5" />
              )}
              <FiChevronDown
                className={`w-3 h-3 text-muted-foreground app-text-muted transition-transform duration-200 ${isLangOpen ? "rotate-180" : "group-hover:rotate-180"
                  }`}
              />
            </button>

            {/* Flag Hover Menu (Ảnh 2) */}
            <div
              className={`absolute right-0 top-full pt-2 w-40 transition-all duration-200 z-50 origin-top-right ${isLangOpen
                ? "opacity-100 pointer-events-auto translate-y-0 scale-100"
                : "opacity-0 pointer-events-none -translate-y-1 scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:scale-100"
                }`}
            >
              <div data-dashboard-surface="elevated" className="app-bg-card border app-border rounded-2xl p-1.5 shadow-2xl space-y-1 animate-in zoom-in-95">
                <button
                  type="button"
                  onClick={() => {
                    void setLanguage("vi");
                    setIsLangOpen(false);
                  }}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors w-full text-left cursor-pointer ${lang === "vi"
                    ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold"
                    : "app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                >
                  <VietnamFlag className="w-5 h-5" />
                  <span>Tiếng Việt</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void setLanguage("en");
                    setIsLangOpen(false);
                  }}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors w-full text-left cursor-pointer ${lang === "en"
                    ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold"
                    : "app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                >
                  <UKFlag className="w-5 h-5" />
                  <span>English</span>
                </button>
              </div>
            </div>
          </div>

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="px-2 py-[6px] rounded-xl app-bg-card app-text-main hover:opacity-80 transition-all duration-200 focus:outline-none border app-border cursor-pointer shadow-xs"
            aria-label={translate("Tắt/Mở Chế độ Tối")}
            title={isDark ? translate("Chuyển sang Chế độ Sáng") : translate("Chuyển sang Chế độ Tối")}
          >
            {isDark ? (
              <FiSun className="w-5 h-5 text-amber-400 transform hover:rotate-90 transition-transform duration-500" />
            ) : (
              <FiMoon className="w-5 h-5 app-text-main hover:-rotate-12 transition-transform duration-300" />
            )}
          </button>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl app-bg-card app-text-main border app-border hover:border-blue-500/50 transition-all cursor-pointer shadow-xs"
            aria-label={translate("Mở menu")}
          >
            {isMobileMenuOpen ? <FiX className="w-6 h-6" /> : <FiMenu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Sub-Header Category Navigation Bar (Desktop) */}
      <div className="hidden lg:block app-bg-subnav border-t app-border overflow-x-auto no-scrollbar">
        <div className="w-full max-w-[1340px] mx-auto px-6 md:px-12 lg:px-16 flex items-center gap-6 text-xs md:text-sm font-medium whitespace-nowrap py-2.5">
          {categories.map((cat) => {
            const isActive = (location.pathname === cat.path || location.pathname.startsWith(`${cat.path}/`));
            return (
              <Link
                key={cat.path}
                to={cat.path}
                aria-current={isActive ? "page" : undefined}
                className={`relative cursor-pointer py-0.5 flex items-center gap-1.5 transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-4 after:absolute after:-bottom-2.5 after:left-0 after:h-0.5 after:w-full after:origin-center after:bg-blue-600 after:transition-transform after:duration-200 dark:after:bg-blue-400 motion-reduce:transition-none motion-reduce:transform-none motion-reduce:after:transition-none ${isActive
                  ? "font-bold text-blue-600 dark:text-blue-400 after:scale-x-100"
                  : "app-text-main hover:text-blue-600 dark:hover:text-blue-400 after:scale-x-0 hover:after:scale-x-100 focus-visible:after:scale-x-100"
                  }`}
              >
                {translate(cat.label)}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {isMobileMenuOpen &&
        createPortal(
          <div
            className="lg:hidden fixed inset-x-0 bottom-0 z-[9999] bg-slate-950/70 backdrop-blur-md flex flex-col justify-start"
            style={{ top: "65px" }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsMobileMenuOpen(false);
              }
            }}
          >
            <div className="w-full app-bg-card border-b app-border p-4 sm:p-5 shadow-2xl space-y-4 max-h-[calc(100vh-65px)] overflow-y-auto no-scrollbar animate-in slide-in-from-top-4 duration-300">
              {/* Mobile Search Form */}
              <form onSubmit={handleSearchSubmit} className="relative w-full flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={translate("Bạn tìm gì hôm nay?")}
                  className="header-search-input min-w-0 w-full h-11 app-bg-subnav app-text-main placeholder-zinc-400 text-xs sm:text-sm rounded-xl pl-4 pr-12 border app-border focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
                />
                <button
                  type="submit"
                  aria-label={translate("Tìm kiếm")}
                  className="absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 text-blue-600 dark:text-blue-400 hover:text-blue-700 rounded-lg transition-colors cursor-pointer"
                >
                  <FiSearch className="w-5 h-5" aria-hidden="true" />
                  <span className="sr-only">{translate("Tìm kiếm")}</span>
                </button>
              </form>

              {/* Mobile Action Buttons */}
              <div className="space-y-2">
                <Link
                  to="/organizer/create-event"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 text-xs font-bold py-2.5 px-4 rounded-xl bg-blue-600 text-white shadow-sm"
                >
                  <FiPlusCircle className="h-4 w-4" /> {translate("Tạo sự kiện mới")}</Link>

                {isAuthenticated ? (
                  <div className="space-y-1 pt-2 border-t app-border">
                    <div className="px-2 py-1 text-[10px] font-bold app-text-muted uppercase tracking-wider">
                      {translate("Tài khoản của bạn (")}{userProfile?.fullName || translate("Khách hàng")})
                    </div>
                    <Link
                      to={PATHS.MY_TICKETS}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuTicket className="h-4 w-4 text-emerald-600" /> {translate("Vé của tôi")}</Link>
                    <Link
                      to={PATHS.PROFILE}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuUser className="h-4 w-4 text-blue-500" /> {translate("Thông tin cá nhân")}</Link>
                    <Link
                      to="/profile?tab=membership"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuGem className="h-4 w-4 text-amber-500" /> {translate("Thẻ thành viên")}</Link>
                    <Link
                      to={PATHS.MY_REVIEWS}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuStar className="h-4 w-4 text-amber-500" /> {translate("Đánh giá của tôi")}</Link>
                    <Link
                      to={PATHS.MY_EVENTS}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuCalendarDays className="h-4 w-4 text-blue-500" /> {translate("Quản lý sự kiện")}</Link>
                    <Link
                      to={PATHS.REPORTS}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuChartColumn className="h-4 w-4 text-indigo-500" /> {translate("Doanh thu & Đối soát")}</Link>
                    <Link
                      to={PATHS.TERMS}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors app-text-main"
                    >
                      <LuBuilding2 className="h-4 w-4 text-purple-500" /> {translate("Hồ sơ Ban tổ chức")}</Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-3 text-xs font-semibold py-2 px-2 text-rose-600 hover:bg-rose-500/10 rounded-lg transition-colors text-left w-full cursor-pointer mt-1"
                    >
                      <LuLogOut className="h-4 w-4" /> {translate("Đăng xuất")}</button>
                  </div>
                ) : (
                  <div className="space-y-2 pt-2 border-t app-border">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        setShowLoginModal(true);
                      }}
                      className="flex items-center gap-3 text-xs font-semibold py-2.5 px-3 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors app-text-main w-full border app-border cursor-pointer group"
                    >
                      <LuTicket className="h-4 w-4 text-emerald-600 group-hover:rotate-12 group-hover:scale-110 transition-transform duration-300 shrink-0" />
                      <span>{translate("Vé của tôi")}</span>
                    </button>
                    <div className="flex items-center justify-center gap-1">
                      <Link
                        to={PATHS.LOGIN}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="header-auth-login flex-1 text-center text-xs font-bold py-2.5 px-3 rounded-lg transition-colors"
                      >
                        {translate("Đăng nhập")}
                      </Link>
                      <span aria-hidden="true" className="app-text-muted">|</span>
                      <Link to={PATHS.REGISTER} onClick={() => setIsMobileMenuOpen(false)} className="header-auth-register flex-1 text-center text-xs font-bold py-2.5 px-3 rounded-lg transition-colors">
                        {translate("Đăng ký")}
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Language Selector in Mobile Drawer */}
              <div className="pt-3 border-t app-border">
                <div className="text-[11px] font-extrabold app-text-muted uppercase tracking-wider mb-2">
                  {translate("Ngôn ngữ")}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void setLanguage("vi");
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border ${lang === "vi"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-400"
                      : "app-bg-subnav app-text-main app-border"
                      }`}
                  >
                    <VietnamFlag className="w-4 h-4" />
                    <span>Tiếng Việt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void setLanguage("en");
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border ${lang === "en"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-400"
                      : "app-bg-subnav app-text-main app-border"
                      }`}
                  >
                    <UKFlag className="w-4 h-4" />
                    <span>English</span>
                  </button>
                </div>
              </div>

              {/* Mobile Category Links Grid */}
              <div className="pt-3 border-t app-border space-y-2">
                <div className="text-[11px] font-extrabold app-text-muted uppercase tracking-wider">
                  {translate("Danh mục sự kiện")}</div>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map((cat) => (
                    <Link
                      key={cat.path}
                      to={cat.path}
                      aria-current={(location.pathname === cat.path || location.pathname.startsWith(`${cat.path}/`)) ? "page" : undefined}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 motion-reduce:transition-none motion-reduce:transform-none ${(location.pathname === cat.path || location.pathname.startsWith(`${cat.path}/`))
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold border-blue-200 dark:border-blue-800/50"
                        : "app-bg-subnav app-text-main hover:bg-slate-200 dark:hover:bg-slate-800 app-border"
                        }`}
                    >
                      <span className="truncate">{translate(cat.label)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            {/* Backdrop dismiss touch area */}
            <div
              className="flex-1 w-full cursor-pointer"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          </div>,
          document.body
        )}

      {/* Login Required Modal */}
      <LoginRequiredModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        redirectUrl={PATHS.MY_TICKETS}
      />
    </header>
  );
};

export default Header;

/** Chuông thông báo realtime của khách hàng: danh sách dropdown và toast cho thông báo mới nhất. */
function UnifiedNotificationBell({ userIds }: { userIds: string[] }) {
  const { t } = useTranslation();
  const { label } = useLabel();
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAsUnread, markAllAsRead, latestToast, clearToast, removeNotification, pendingIds, markingAll, loading, error, reload } = useNotificationSocket(userIds);

  /** Tắt toast rồi chuyển tới trang đích của thông báo (nếu có). */
  const onClick = (item: NotificationItem) => {
    clearToast();
    void openNotificationFromChrome(item, "customer", navigate, label);
  };

  return (
    <>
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
        onNotificationClick={onClick}
        viewAllLink={PATHS.NOTIFICATIONS}
        viewAllText={t("Xem tất cả thông báo")}
        titleText={t("Thông báo")}
      />
      <NotificationToast
        toast={latestToast}
        onToastClick={onClick}
        onClose={clearToast}
        actionText={t("Nhấn để xem chi tiết →")}
        accentColor="blue"
      />
    </>
  );
}
