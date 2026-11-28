import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Calendar, Clock, FileText } from "lucide-react";
import type { BlogPostSummary } from "@/types/blog";
import { formatBlogDate, sanitizeImageUrl } from "@/utils/blogRichText";
import { BlogAuthorBadge } from "./BlogAuthorBadge";

interface BlogPostCardProps {
  post: BlogPostSummary;
  showExcerpt?: boolean;
  showAuthorBadge?: boolean;
  className?: string;
}

/**
 * Thẻ bài viết Blog dùng chung cho danh sách bài mới nhất và khu vực bài viết liên quan.
 */
export const BlogPostCard: React.FC<BlogPostCardProps> = ({
  post,
  showExcerpt = false,
  showAuthorBadge = true,
  className = "",
}) => {
  const { t } = useTranslation();
  const coverUrl = sanitizeImageUrl(post.thumbnail || post.coverImage);
  const dateText = formatBlogDate(post.publishedAt);
  const readingMinutes = Math.max(1, Number(post.readingTime) || 1);

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-primary/50 hover:shadow-lg ${className}`}
    >
      <Link
        to={`/blog/${encodeURIComponent(post.slug)}`}
        className="relative block aspect-[16/9] w-full overflow-hidden bg-slate-200 dark:bg-zinc-800 shrink-0"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={post.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
            <FileText className="h-10 w-10" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        {post.category?.name && (
          <span className="absolute bottom-3 left-3 inline-flex items-center rounded-full bg-brand-primary px-3 py-1 text-xs font-semibold text-white shadow-xs">
            {post.category.name}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link
            to={`/blog/${encodeURIComponent(post.slug)}`}
            className="block text-[15px] sm:text-base font-extrabold leading-snug app-text-main transition-colors group-hover:text-brand-primary line-clamp-2"
          >
            {post.title}
          </Link>

          {showExcerpt && post.excerpt && (
            <p className="mt-2 text-xs sm:text-sm leading-relaxed app-text-muted line-clamp-2">
              {post.excerpt}
            </p>
          )}
        </div>

        <div className="mt-3.5 space-y-2">
          {showAuthorBadge && post.author && (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium app-text-muted">
                {post.author.name}
              </span>
              <BlogAuthorBadge author={post.author} variant="compact" />
            </div>
          )}

          <div className="flex items-center gap-2 text-xs font-medium app-text-muted">
            {dateText && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{dateText}</span>
              </span>
            )}
            {dateText && <span aria-hidden="true">•</span>}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("{{minutes}} phút đọc", { minutes: readingMinutes })}</span>
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};

export default BlogPostCard;
