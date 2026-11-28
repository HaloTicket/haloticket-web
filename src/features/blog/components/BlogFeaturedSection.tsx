import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Calendar, Clock, FileText, Flame } from "lucide-react";
import type { BlogPostSummary } from "@/types/blog";
import { sanitizeImageUrl } from "@/utils/blogRichText";
import { BlogAuthorBadge, formatBlogDate } from "@/components/blog";

interface BlogFeaturedSectionProps {
  posts: BlogPostSummary[];
}

/**
 * Khu vực "Bài viết nổi bật": 1 bài lớn bên trái + tối đa 2 bài nhỏ xếp dọc bên phải trên desktop.
 * Tự co giãn hợp lý nếu số bài nổi bật ít hơn 3.
 */
export const BlogFeaturedSection: React.FC<BlogFeaturedSectionProps> = ({ posts }) => {
  const { t } = useTranslation();

  if (!posts || posts.length === 0) return null;

  const [primary, ...rest] = posts.slice(0, 3);
  const secondary = rest.slice(0, 2);

  const primaryCover = sanitizeImageUrl(primary.coverImage || primary.thumbnail);
  const primaryDate = formatBlogDate(primary.publishedAt);
  const primaryReadingMinutes = Math.max(1, Number(primary.readingTime) || 1);

  return (
    <section aria-labelledby="blog-featured-heading" className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
          <Flame className="h-4 w-4 fill-current" aria-hidden="true" />
        </span>
        <h2
          id="blog-featured-heading"
          className="text-lg sm:text-xl font-extrabold tracking-tight app-text-main"
        >
          {t("Bài viết nổi bật")}
        </h2>
      </div>

      <div
        className={
          secondary.length > 0
            ? "grid grid-cols-1 gap-4 lg:grid-cols-12"
            : "grid grid-cols-1 gap-4"
        }
      >
        {/* Bài viết nổi bật lớn bên trái */}
        <article
          className={`group relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 bg-slate-900 shadow-xs transition-all duration-300 hover:border-brand-primary/60 hover:shadow-xl ${
            secondary.length > 0 ? "lg:col-span-7 min-h-[280px] sm:min-h-[340px]" : "min-h-[320px]"
          }`}
        >
          <Link
            to={`/blog/${encodeURIComponent(primary.slug)}`}
            className="block h-full w-full"
          >
            {primaryCover ? (
              <img
                src={primaryCover}
                alt={primary.title}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-800 text-slate-500">
                <FileText className="h-14 w-14" />
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />

            <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {primary.category?.name && (
                  <span className="inline-flex items-center rounded-full bg-brand-primary px-3 py-1 text-xs font-semibold text-white">
                    {primary.category.name}
                  </span>
                )}
                {primary.author && (
                  <BlogAuthorBadge author={primary.author} variant="compact" />
                )}
              </div>

              <h3 className="text-xl sm:text-2xl font-extrabold leading-snug text-white line-clamp-2 max-w-2xl group-hover:text-blue-200 transition-colors">
                {primary.title}
              </h3>

              {primary.excerpt && (
                <p className="mt-2 hidden sm:line-clamp-2 text-sm text-slate-200/90 max-w-xl">
                  {primary.excerpt}
                </p>
              )}

              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-200">
                  {primary.author?.name && (
                    <>
                      <span className="font-semibold text-white">
                        {primary.author.name}
                      </span>
                      <span aria-hidden="true">•</span>
                    </>
                  )}
                  {primaryDate && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{primaryDate}</span>
                    </span>
                  )}
                  {primaryDate && <span aria-hidden="true">•</span>}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {t("{{minutes}} phút đọc", { minutes: primaryReadingMinutes })}
                    </span>
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-xs transition-all group-hover:bg-brand-primary group-hover:translate-x-0.5"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </Link>
        </article>

        {/* Tối đa 2 bài nổi bật nhỏ xếp dọc bên phải */}
        {secondary.length > 0 && (
          <div className="flex flex-col gap-4 lg:col-span-5">
            {secondary.map((post) => {
              const thumb = sanitizeImageUrl(post.thumbnail || post.coverImage);
              const dateText = formatBlogDate(post.publishedAt);
              const readMins = Math.max(1, Number(post.readingTime) || 1);

              return (
                <article
                  key={post.id}
                  className="group flex flex-1 items-stretch gap-3.5 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card p-3.5 shadow-xs transition-all duration-300 hover:border-brand-primary/50 hover:shadow-md"
                >
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        {post.category?.name && (
                          <span className="inline-flex items-center rounded-full bg-brand-primary px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {post.category.name}
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/blog/${encodeURIComponent(post.slug)}`}
                        className="block text-sm sm:text-[15px] font-extrabold leading-snug app-text-main transition-colors group-hover:text-brand-primary line-clamp-2"
                      >
                        {post.title}
                      </Link>
                    </div>

                    <div className="space-y-1">
                      {post.author?.name && (
                        <div className="truncate text-xs font-medium app-text-muted">
                          {post.author.name}
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-xs font-medium app-text-muted">
                        {dateText && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{dateText}</span>
                          </span>
                        )}
                        {dateText && <span aria-hidden="true">•</span>}
                        <span>{t("{{minutes}} phút đọc", { minutes: readMins })}</span>
                      </div>
                    </div>
                  </div>

                  <Link
                    to={`/blog/${encodeURIComponent(post.slug)}`}
                    className="relative w-32 sm:w-40 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-zinc-800 aspect-[4/3]"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={post.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default BlogFeaturedSection;
