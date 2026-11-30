import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PATHS } from "@/routes/paths";
import { sanitizeImageUrl } from "@/utils/blogRichText";
import {
  LuBuilding2,
  LuCalendarDays,
  LuChartColumn,
  LuLogOut,
  LuStar,
  LuTicket,
  LuUser,
} from "react-icons/lu";

/** Hiển thị lời chào ngắn gọn ("Chào Tên") trên nút tài khoản, lùi về "Tài khoản" khi chưa có tên. */
export const AccountGreetingLabel: React.FC<{ fullName?: string | null }> = ({ fullName }) => {
  const { t } = useTranslation();
  const parts = fullName?.trim().split(/\s+/).filter(Boolean);
  if (!parts?.length) return <>{t("Tài khoản")}</>;
  const last = parts[parts.length - 1];
  const shortName =
    last === last.toLocaleUpperCase("vi-VN")
      ? last.charAt(0).toLocaleUpperCase("vi-VN") + last.slice(1).toLocaleLowerCase("vi-VN")
      : last;
  return <>{t("Chào {{name}}", { name: shortName })}</>;
};

interface AccountAvatarProps {
  avatarUrl?: string | null;
  initial: string;
}

/** Ảnh đại diện tròn trên nút tài khoản, tự lùi về chữ cái đầu khi chưa có hoặc tải ảnh lỗi. */
export const AccountAvatar: React.FC<AccountAvatarProps> = ({ avatarUrl, initial }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeAvatarUrl = sanitizeImageUrl(avatarUrl);
  const showImage = Boolean(safeAvatarUrl && failedUrl !== safeAvatarUrl);

  return (
    <span className="w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center font-bold text-[10px] overflow-hidden shrink-0">
      {showImage ? (
        <img
          src={safeAvatarUrl!}
          alt=""
          className="w-full h-full rounded-full object-cover"
          onError={() => setFailedUrl(safeAvatarUrl)}
        />
      ) : (
        initial
      )}
    </span>
  );
};

interface AccountDropdownMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  showAdminDashboard?: boolean;
}

const ITEM_CLASS =
  "flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors";

/** Menu thả xuống tài khoản dùng chung giữa thanh điều hướng chính và khu vực ban tổ chức. */
export const AccountDropdownMenu: React.FC<AccountDropdownMenuProps> = ({
  isOpen,
  onClose,
  onLogout,
  showAdminDashboard = false,
}) => {
  const { t } = useTranslation();

  return (
    <div
      className={`absolute right-0 top-full pt-2 w-56 transition-all duration-200 z-50 origin-top-right ${
        isOpen
          ? "opacity-100 pointer-events-auto translate-y-0 scale-100"
          : "opacity-0 pointer-events-none -translate-y-1 scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:scale-100"
      }`}
      role="menu"
    >
      <div
        data-dashboard-surface="elevated"
        className="app-bg-card border app-border rounded-2xl p-2 shadow-2xl space-y-1 app-text-main animate-in zoom-in-95"
      >
        <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider">
          {t("Cá nhân")}
        </div>

        <Link to={PATHS.MY_TICKETS} onClick={onClose} className={ITEM_CLASS}>
          <LuTicket className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{t("Vé của tôi")}</span>
        </Link>

        <Link to={PATHS.PROFILE} onClick={onClose} className={ITEM_CLASS}>
          <LuUser className="w-4 h-4 text-blue-500 shrink-0" />
          <span>{t("Thông tin cá nhân")}</span>
        </Link>

        <Link to={PATHS.MY_REVIEWS} onClick={onClose} className={ITEM_CLASS}>
          <LuStar className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{t("Đánh giá của tôi")}</span>
        </Link>

        <div className="my-1 border-t app-border" />

        <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider">
          {t("Ban Tổ Chức")}
        </div>

        <Link to={PATHS.MY_EVENTS} onClick={onClose} className={ITEM_CLASS}>
          <LuCalendarDays className="w-4 h-4 text-blue-500 shrink-0" />
          <span>{t("Quản lý sự kiện")}</span>
        </Link>

        <Link to={PATHS.REPORTS} onClick={onClose} className={ITEM_CLASS}>
          <LuChartColumn className="w-4 h-4 text-indigo-500 shrink-0" />
          <span>{t("Doanh thu & Đối soát")}</span>
        </Link>

        <Link to={PATHS.ORGANIZER_ORGANIZATIONS} onClick={onClose} className={ITEM_CLASS}>
          <LuBuilding2 className="w-4 h-4 text-purple-500 shrink-0" />
          <span>{t("Hồ sơ Ban tổ chức")}</span>
        </Link>

        {showAdminDashboard && (
          <Link
            to={PATHS.ADMIN_DASHBOARD}
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-purple-50 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-400 text-xs font-bold transition-colors"
          >
            <LuBuilding2 className="w-4 h-4 text-purple-600 shrink-0" />
            <span>{t("Trang Quản trị Admin")}</span>
          </Link>
        )}

        <div className="my-1 border-t app-border" />

        <button
          type="button"
          onClick={onLogout}
          className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-rose-600 text-xs font-medium transition-colors w-full text-left cursor-pointer"
        >
          <LuLogOut className="w-4 h-4 shrink-0" />
          <span>{t("Đăng xuất")}</span>
        </button>
      </div>
    </div>
  );
};
