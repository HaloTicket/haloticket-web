import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { PATHS } from "@/routes/paths";
import type { BlogAuthor } from "@/types/blog";
import { sanitizeImageUrl } from "@/utils/blogRichText";
import BrandLogo from "@/components/common/BrandLogo";

interface BlogAuthorBadgeProps {
  author: BlogAuthor;
  variant?: "compact" | "detailed";
  className?: string;
}

/**
 * Hiển thị thông tin tác giả và phân biệt rõ ràng giữa bài viết chính thức của HaloTicket (ADMIN)
 * và bài viết do Ban tổ chức (ORGANIZER) cung cấp. Không hiển thị dấu xác minh giả.
 */
export const BlogAuthorBadge: React.FC<BlogAuthorBadgeProps> = ({
  author,
  variant = "compact",
  className = "",
}) => {
  const { t } = useTranslation();
  const isOfficial = author.type === "ADMIN";
  const safeAvatar = sanitizeImageUrl(author.avatarUrl);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const showAvatar = Boolean(safeAvatar && failedAvatarUrl !== safeAvatar);
  const initial = (author.name || "H").trim().charAt(0).toUpperCase();

  if (variant === "compact") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${className}`}
      >
        <span
          className={
            isOfficial
              ? "inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 px-2 py-0.5"
              : "inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300 px-2 py-0.5"
          }
        >
          {isOfficial ? (
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          <span>{isOfficial ? t("Chính thức từ HaloTicket") : t("Ban tổ chức")}</span>
        </span>
      </span>
    );
  }

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
        {showAvatar && safeAvatar ? (
          <img
            src={safeAvatar}
            alt={author.name}
            onError={() => setFailedAvatarUrl(safeAvatar)}
            className="h-full w-full object-cover"
          />
        ) : isOfficial ? (
          <BrandLogo variant="mark" className="h-6 w-6" ariaLabel="HaloTicket" />
        ) : (
          <span className="text-sm font-bold app-text-brand" aria-hidden="true">
            {initial}
          </span>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {!isOfficial && author.organizerProfileId ? (
            <Link
              to={{ pathname: PATHS.ORGANIZER_PROFILE(author.organizerProfileId), search: "?tab=posts" }}
              className="truncate text-sm font-bold app-text-brand underline-offset-4 hover:underline focus-visible:underline"
            >
              {author.name}
            </Link>
          ) : (
            <span className="truncate text-sm font-bold app-text-main">{author.name}</span>
          )}
          <span
            className={
              isOfficial
                ? "inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 px-2.5 py-0.5 text-[11px] font-semibold"
                : "inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300 px-2.5 py-0.5 text-[11px] font-semibold"
            }
          >
            {isOfficial ? (
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isOfficial
                ? t("Bài viết chính thức của HaloTicket")
                : t("Bài viết được cung cấp bởi Ban tổ chức")}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default BlogAuthorBadge;
