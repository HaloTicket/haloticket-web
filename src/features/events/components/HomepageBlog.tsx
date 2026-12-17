import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FiArrowRight, FiArrowUpRight, FiCalendar, FiEye, FiFileText, FiTag } from "react-icons/fi";
import { getLocale } from "@/i18n";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import type { BlogPostSummary, BlogTerm } from "@/types/blog";
import { formatBlogDate, sanitizeImageUrl } from "@/utils/blogRichText";

function PostImage({ post, className }: { post: BlogPostSummary; className: string }) {
  const image = sanitizeImageUrl(post.coverImage || post.thumbnail);
  return (
    <div className={`grid place-items-center overflow-hidden bg-blue-100 text-blue-500 dark:bg-slate-800 dark:text-blue-400 ${className}`}>
      {image ? <img src={image} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
        : <FiFileText className="size-7" aria-hidden />}
    </div>
  );
}

function PostMetadata({ post }: { post: BlogPostSummary }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5"><FiCalendar aria-hidden />{formatBlogDate(post.publishedAt)}</span>
      <span className="inline-flex items-center gap-1.5"><FiEye aria-hidden />{new Intl.NumberFormat(getLocale(), { notation: "compact" }).format(post.viewCount)} {t("lượt xem")}</span>
    </div>
  );
}

export function HomepageBlog() {
  const { t } = useTranslation();
  const [categories, setCategories] = useState<BlogTerm[]>([]);
  const [category, setCategory] = useState("");
  const [result, setResult] = useState<{ category: string; posts: BlogPostSummary[]; error?: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    blogApi.getCategories().then(data => { if (active) setCategories(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    blogApi.getPosts({ category: category || undefined, size: 4, sort: "latest" }).then(({ featured, posts }) => {
      if (!active) return;
      const highlights = featured.filter(post => !category || post.category?.slug === category);
      const unique = new Map([...highlights.slice(0, 1), ...posts].map(post => [post.slug, post]));
      setResult({ category, posts: [...unique.values()].slice(0, 4) });
    }).catch(() => { if (active) setResult({ category, posts: [], error: true }); });
    return () => { active = false; };
  }, [category]);

  const current = result?.category === category ? result : null;
  const [lead, ...sidePosts] = current?.posts ?? [];
  const blogLink = category ? `${PATHS.BLOG}?${new URLSearchParams({ category })}` : PATHS.BLOG;

  return (
    <section aria-labelledby="home-blog-heading" className="app-text-main">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-100 app-text-brand dark:bg-blue-950/75"><FiFileText aria-hidden className="size-5" /></span>
          <div>
            <h2 id="home-blog-heading" className="text-xl font-extrabold sm:text-2xl">{t("Blog")}</h2>
            <p className="mt-1 text-sm app-text-muted">{t("Cập nhật tin tức, sự kiện nổi bật và câu chuyện hậu trường từ HaloTicket.")}</p>
          </div>
        </div>
        <Link to={blogLink} className="section-more-link">
          {t("Xem tất cả bài viết")}<FiArrowRight aria-hidden />
        </Link>
      </header>

      <div className="mb-5 flex flex-wrap gap-2" aria-label={t("Danh mục blog")}>
        {[{ slug: "", name: t("Tất cả") }, ...categories].map(term => (
          <button key={term.slug} type="button" aria-pressed={category === term.slug} onClick={() => setCategory(term.slug)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${category === term.slug ? "border-blue-600 bg-blue-600 text-white" : "app-border app-bg-card hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"}`}>
            {term.slug && <FiTag aria-hidden className="shrink-0" />}{term.name}
          </button>
        ))}
      </div>

      {lead ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-6">
          <Link to={PATHS.BLOG_DETAIL(lead.slug)} className="group relative isolate flex min-h-56 flex-col justify-end overflow-hidden rounded-2xl border-2 border-blue-500 p-4 text-white sm:min-h-72 sm:p-5">
            <PostImage post={lead} className="absolute inset-0 -z-20" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/35 to-slate-950/15" />
            <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-3">
              <span>{lead.category?.name && <span className="inline-flex rounded-full bg-blue-600 px-3 py-1 text-xs font-bold">{lead.category.name}</span>}</span>
              <FiArrowUpRight aria-hidden className="size-6 shrink-0 rounded-md bg-slate-950/50 p-0.5" />
            </div>
            <h3 className="mb-2 max-w-xl text-xl font-extrabold leading-snug group-hover:underline sm:text-2xl">{lead.title}</h3>
            <PostMetadata post={lead} />
          </Link>

          {sidePosts.length > 0 && <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {sidePosts.map(post => <li key={post.slug}>
              <Link to={PATHS.BLOG_DETAIL(post.slug)} className="group grid grid-cols-[minmax(5.5rem,38%)_minmax(0,1fr)] items-center gap-3 py-2.5 sm:gap-4">
                <PostImage post={post} className="relative aspect-video rounded-lg border app-border" />
                <div className="min-w-0">
                  <h3 className="mb-2 line-clamp-2 text-sm font-bold group-hover:text-blue-700 sm:text-base dark:group-hover:text-sky-300">{post.title}</h3>
                  <div className="app-text-muted"><PostMetadata post={post} /></div>
                </div>
              </Link>
            </li>)}
          </ul>}
        </div>
      ) : <p role="status" className="rounded-xl border app-border app-bg-card p-4 text-sm app-text-muted">
        {t(!current ? "Đang tải bài viết…" : current.error ? "Không tải được bài viết." : "Chưa có bài viết trong danh mục này.")}
      </p>}
    </section>
  );
}
