import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

interface BlogReadingProgressProps {
  /** Ref tới vùng chứa nội dung bài viết để tính tiến độ đọc chính xác theo vị trí cuộn. */
  articleRef: React.RefObject<HTMLElement | null>;
}

/**
 * Thanh tiến độ đọc bài viết cập nhật trực tiếp qua DOM ref và `requestAnimationFrame`
 * để không gây re-render toàn bộ trang khi cuộn và không cản trở Header hiện tại.
 */
export const BlogReadingProgress: React.FC<BlogReadingProgressProps> = ({
  articleRef,
}) => {
  const { t } = useTranslation();
  const barRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const el = articleRef.current;
      let percent: number;

      if (el) {
        const rect = el.getBoundingClientRect();
        const viewportHeight = window.innerHeight || 1;
        const scrollable = Math.max(1, el.offsetHeight - viewportHeight * 0.65);
        const scrolled = Math.min(scrollable, Math.max(0, -rect.top + 120));
        percent = Math.round((scrolled / scrollable) * 100);
      } else {
        const doc = document.documentElement;
        const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
        percent = Math.round(Math.min(1, Math.max(0, window.scrollY / scrollable)) * 100);
      }

      if (barRef.current) {
        barRef.current.style.width = `${percent}%`;
        barRef.current.setAttribute("aria-valuenow", String(percent));
      }
      if (labelRef.current) {
        labelRef.current.textContent =
          percent > 0 ? t("Đã đọc ~ {{percent}}%", { percent }) : "";
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [articleRef, t]);

  return (
    <div className="sticky top-0 z-30 w-full pointer-events-none">
      <div className="h-[3px] w-full bg-slate-200/70 dark:bg-zinc-800/90 overflow-hidden">
        <div
          ref={barRef}
          role="progressbar"
          aria-label={t("Tiến độ đọc bài viết")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          style={{ width: "0%" }}
          className="h-full bg-brand-primary transition-[width] duration-75 ease-out"
        />
      </div>
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 flex justify-end">
        <span
          ref={labelRef}
          className="mt-1 hidden sm:inline-block rounded-full bg-white/85 dark:bg-zinc-900/85 px-2.5 py-0.5 text-[11px] font-semibold app-text-muted backdrop-blur-xs empty:hidden"
        />
      </div>
    </div>
  );
};

export default BlogReadingProgress;
