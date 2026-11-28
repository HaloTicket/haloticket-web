import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { PATHS } from "@/routes/paths";

const bannerArt = "bg-contain bg-right bg-no-repeat mix-blend-multiply dark:mix-blend-screen bg-[url(/assets/blog/blog-banner-light.png)] dark:bg-[url(/assets/blog/blog-banner-dark.png)]";

/**
 * Banner đầu trang Blog: tái sử dụng đúng 2 file ảnh nền sóng xanh-tím sáng/tối gốc
 * (`blog-banner-light.png` / `blog-banner-dark.png`), không vẽ lại bằng gradient thay thế.
 */
export const BlogBanner: React.FC<{ variant?: "default" | "compact" }> = ({ variant = "default" }) => {
  const { t } = useTranslation();

  if (variant === "compact") {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-4 right-0 hidden md:block aspect-[3/1] w-[46%] max-w-[560px] opacity-90 ${bannerArt}`}
      />
    );
  }

  return (
    <section className="relative py-6 sm:py-8">
      {/* Ảnh nền sóng ánh sáng nguyên bản theo chủ đề sáng/tối */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -right-3 sm:-right-4 lg:-right-5 z-0 aspect-[3/1] w-[82%] sm:w-[64%] md:w-[60%] lg:w-[60%] max-w-[760px] -translate-y-[52%] opacity-40 sm:opacity-95 ${bannerArt}`}
      />

      <div className="relative z-10 max-w-xl">
        <nav
          aria-label={t("Đường dẫn điều hướng")}
          className="mb-2 flex items-center gap-1.5 text-xs sm:text-sm font-medium app-text-muted"
        >
          <Link
            to={PATHS.HOME}
            className="transition-colors hover:text-brand-primary"
          >
            {t("Trang chủ")}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <span className="font-semibold app-text-main">Blog</span>
        </nav>

        <h1 className="inline-flex items-start gap-1 text-3xl sm:text-4xl font-extrabold tracking-tight app-text-main">
          <span>HaloTicket</span>
          <span className="app-text-brand ml-1.5">Blog</span>
          {/* Ngôi sao màu vàng cạnh chữ Blog đúng theo thiết kế */}
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="-mt-1 ml-0.5 h-6 w-6 sm:h-7 sm:w-7 shrink-0 text-amber-400 motion-safe:animate-[pulse_4s_ease-in-out_infinite] drop-shadow-[0_0_8px_rgba(251,191,36,0.55)]"
            fill="currentColor"
          >
            <path d="M14 1.5L16.7 10.7L26 13.5L16.7 16.3L14 25.5L11.3 16.3L2 13.5L11.3 10.7L14 1.5Z" />
          </svg>
        </h1>

        <p className="mt-2 text-sm sm:text-base app-text-muted">
          {t("Tin tức, câu chuyện và trải nghiệm sự kiện.")}
        </p>
      </div>
    </section>
  );
};

export default BlogBanner;
