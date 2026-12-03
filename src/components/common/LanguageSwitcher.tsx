import { useCallback, useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { setLanguage } from "@/i18n";
import { VietnamFlag, UKFlag } from "./FlagIcons";
import { FiChevronDown } from "react-icons/fi";

/** Props của bộ chuyển ngôn ngữ: lớp CSS thêm và hướng mở menu (`up`, `down` hoặc `auto`). */
interface LanguageSwitcherProps {
  className?: string;
  direction?: "up" | "down" | "auto";
  showCode?: boolean;
}

/**
 * Bộ chuyển ngôn ngữ Việt/Anh dạng cờ với menu thả xuống (mở khi rê chuột hoặc bấm), kèm một `select` ẩn
 * phục vụ trợ năng và kiểm thử.
 */
export function LanguageSwitcher({ className, direction = "auto", showCode = false }: LanguageSwitcherProps) {
  const { t: translate, i18n } = useTranslation();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [computedPlacement, setComputedPlacement] = useState<"up" | "down">(
    direction === "up" ? "up" : "down"
  );
  const langDropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const lang = i18n.resolvedLanguage === "en" ? "en" : "vi";

  /** Tính hướng mở menu: theo `direction` nếu cố định, còn `auto` thì mở lên khi phía dưới còn dưới 140px. */
  const updatePlacement = useCallback(() => {
    if (direction === "up") {
      setComputedPlacement("up");
    } else if (direction === "down") {
      setComputedPlacement("down");
    } else if (langDropdownRef.current) {
      const rect = langDropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setComputedPlacement(spaceBelow < 140 ? "up" : "down");
    }
  }, [direction]);

  useEffect(() => {
    const frame = requestAnimationFrame(updatePlacement);
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [updatePlacement]);

  useEffect(() => {
    /** Đóng menu khi bấm chuột ra ngoài bộ chuyển ngôn ngữ. */
    const handleClickOutside = (e: MouseEvent) => {
      if (
        langDropdownRef.current &&
        !langDropdownRef.current.contains(e.target as Node)
      ) {
        setIsLangOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isUp = computedPlacement === "up";

  return (
    <div
      ref={langDropdownRef}
      onMouseEnter={updatePlacement}
      className={`relative group py-0.5 ${className || ""}`}
      onKeyDown={(event) => {
        if (showCode && event.key === "Escape" && isLangOpen) {
          event.stopPropagation();
          setIsLangOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      {/* Select ẩn phục vụ trợ năng và kiểm thử tự động (ví dụ getByRole('combobox')) */}
      <select
        aria-label={translate("Chọn ngôn ngữ")}
        value={lang}
        onChange={(event) => void setLanguage(event.target.value === "en" ? "en" : "vi")}
        className="sr-only"
        tabIndex={-1}
      >
        <option value="vi">Tiếng Việt</option>
        <option value="en">English</option>
      </select>

      {/* Nút cờ mở menu, theo thiết kế web khách hàng */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          updatePlacement();
          setIsLangOpen((prev) => !prev);
        }}
        className="flex items-center gap-1.5 text-xs font-medium hover:opacity-90 transition-all app-bg-card hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1.5 rounded-md active:scale-95 cursor-pointer border border-slate-200 dark:border-slate-800 shadow-xs"
        title={translate("Ngôn ngữ")}
        aria-label={translate("Chọn ngôn ngữ")}
        aria-expanded={showCode ? isLangOpen : undefined}
      >
        {lang === "vi" ? (
          <VietnamFlag className="w-5 h-5" />
        ) : (
          <UKFlag className="w-5 h-5" />
        )}
        {showCode && <span className="admin-shell-lang-code">{lang.toUpperCase()}</span>}
        <FiChevronDown
          className={`w-3 h-3 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
            isLangOpen ? "rotate-180" : "group-hover:rotate-180"
          }`}
        />
      </button>

      {/* Menu thả xuống khi rê chuột hoặc bấm */}
      <div
        inert={showCode && !isLangOpen}
        className={`absolute right-0 ${
          isUp ? "bottom-full pb-1.5 origin-bottom-right" : "top-full pt-1.5 origin-top-right"
        } w-36 transition-all duration-200 z-50 ${
          isLangOpen
            ? "opacity-100 pointer-events-auto translate-y-0 scale-100"
            : showCode ? "invisible opacity-0 pointer-events-none"
            : isUp
            ? "opacity-0 pointer-events-none translate-y-1 scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:scale-100"
            : "opacity-0 pointer-events-none -translate-y-1 scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:scale-100"
        }`}
      >
        <div data-dashboard-surface="elevated" className="app-bg-card border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 shadow-xl space-y-1 animate-in zoom-in-95">
          <button
            type="button"
            onClick={() => {
              void setLanguage("vi");
              setIsLangOpen(false);
            }}
            className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors w-full text-left cursor-pointer ${
              lang === "vi"
                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold"
                : "app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <VietnamFlag className="w-4 h-4" />
            <span>Tiếng Việt</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void setLanguage("en");
              setIsLangOpen(false);
            }}
            className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors w-full text-left cursor-pointer ${
              lang === "en"
                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold"
                : "app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <UKFlag className="w-4 h-4" />
            <span>English</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default LanguageSwitcher;
