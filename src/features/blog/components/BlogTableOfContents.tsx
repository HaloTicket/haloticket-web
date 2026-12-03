import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, List } from "lucide-react";
import type { BlogTocHeading } from "@/types/blog";

interface BlogTableOfContentsProps {
  headings: BlogTocHeading[];
  /** Hiển thị dạng thu gọn mặc định cho mobile. */
  defaultCollapsed?: boolean;
  onSelectHeading?: () => void;
  className?: string;
}

/**
 * Mục lục tự động từ các Heading H2–H4: hỗ trợ click cuộn mượt, highlight heading đang đọc bằng IntersectionObserver,
 * có thể thu gọn trên mobile và tự ẩn hoàn toàn nếu bài viết không có heading phù hợp.
 */
export const BlogTableOfContents: React.FC<BlogTableOfContentsProps> = ({
  headings,
  defaultCollapsed = false,
  onSelectHeading,
  className = "",
}) => {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? "");

  const effectiveActiveId = headings.some((h) => h.id === activeId)
    ? activeId
    : (headings[0]?.id ?? "");

  useEffect(() => {
    if (headings.length === 0 || typeof IntersectionObserver === "undefined") return;

    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-96px 0px -65% 0px",
        threshold: [0, 1],
      },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length === 0) return null;

  const handleJump = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    onSelectHeading?.();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveId(id);
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", `#${id}`);
      }
    }
  };

  return (
    <nav
      aria-label={t("Mục lục bài viết")}
      className={`rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card p-4 shadow-xs ${className}`}
    >
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? t("Mở rộng mục lục") : t("Thu gọn mục lục")}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm font-extrabold app-text-main">
          <List className="h-4 w-4 text-brand-primary shrink-0" aria-hidden="true" />
          <span>{t("Mục lục bài viết")}</span>
        </span>
        {collapsed ? (
          <ChevronDown className="h-4 w-4 app-text-muted shrink-0" aria-hidden="true" />
        ) : (
          <ChevronUp className="h-4 w-4 app-text-muted shrink-0" aria-hidden="true" />
        )}
      </button>

      {!collapsed && (
        <ol className="mt-3 space-y-1 border-t border-slate-200/70 dark:border-zinc-700/60 pt-3">
          {headings.map((heading) => {
            const isActive = effectiveActiveId === heading.id;
            const indentClass =
              heading.level === 2
                ? "pl-3"
                : heading.level === 3
                  ? "pl-6"
                  : "pl-9";

            return (
              <li key={heading.id}>
                <a
                  href={`#${heading.id}`}
                  onClick={(e) => handleJump(e, heading.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={`block rounded-lg py-1.5 pr-3 text-xs sm:text-[13px] leading-snug transition-colors ${indentClass} ${
                    isActive
                      ? "bg-blue-50 font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                      : "app-text-muted hover:bg-slate-100/80 hover:text-slate-900 dark:hover:bg-zinc-800/80 dark:hover:text-white"
                  }`}
                >
                  {heading.text}
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </nav>
  );
};

export default BlogTableOfContents;
