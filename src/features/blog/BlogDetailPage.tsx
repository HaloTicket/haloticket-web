import BlogBanner from "./components/BlogBanner";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Home,
  RefreshCw,
  Sparkles,
  Tag,
  Ticket,
} from "lucide-react";
import { blogApi, isBlogNotFoundError } from "@/services/blogApi";
import type { BlogLinkedEvent, BlogPostDetail } from "@/types/blog";
import {
  BlogAuthorBadge,
  BlogEventCard,
  BlogPostCard,
  BlogRichTextRenderer,
  formatBlogDate,
} from "@/components/blog";
import { extractBlogHeadings, sanitizeImageUrl } from "@/utils/blogRichText";
import NotFound from "@/features/common/NotFound";
import { PATHS } from "@/routes/paths";
import { BlogReadingProgress } from "./components/BlogReadingProgress";
import { BlogTableOfContents } from "./components/BlogTableOfContents";
import { BlogShareBar } from "./components/BlogShareBar";
import { useBlogSeo } from "./useBlogSeo";
import { BlogCommentSection } from "@/components/interaction";

/**
 * Trang đọc chi tiết bài viết Blog (/blog/:slug):
 * thanh tiến độ đọc, breadcrumb, phân biệt tác giả HaloTicket/BTC, mục lục tự động,
 * nội dung Rich Text JSON dùng chung, sự kiện liên quan thực tế, bình luận bài viết,
 * bài viết phổ biến/liên quan và SEO. Không có đánh giá sao hay điểm uy tín.
 */
export const BlogDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useTranslation();
  const { search } = useLocation();
  const searchParams = new URLSearchParams(search);
  const isPreview = searchParams.get("preview") === "true";
  const hasCommentTarget = Boolean(searchParams.get("commentId") || searchParams.get("replyId"));
  const recordedView = useRef<string | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  const [post, setPost] = useState<BlogPostDetail | null>(null);
  const [linkedEvents, setLinkedEvents] = useState<BlogLinkedEvent[]>([]);
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${slug ?? ""}|${reloadTick}`;
  const [fetchState, setFetchState] = useState<{
    key: string;
    notFound: boolean;
    error: string | null;
  }>({ key: "", notFound: false, error: null });

  const notFound = !slug || (fetchState.key === requestKey && fetchState.notFound);
  const error = fetchState.key === requestKey ? fetchState.error : null;
  const loading = Boolean(slug) && fetchState.key !== requestKey;

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    blogApi
      .getPostBySlug(slug)
      .then(async (detail) => {
        if (cancelled) return;
        setPost(detail);
        setFetchState({ key: requestKey, notFound: false, error: null });

        if (!isPreview && recordedView.current !== detail.slug) {
          recordedView.current = detail.slug;
          void blogApi.recordView(detail.slug).catch(() => undefined);
        }

        if (detail.relatedEventIds.length > 0) {
          const resolved = await blogApi.resolveLinkedEvents(detail.relatedEventIds);
          if (!cancelled) {
            setLinkedEvents(resolved);
          }
        } else {
          setLinkedEvents([]);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPost(null);
        setLinkedEvents([]);
        if (isBlogNotFoundError(err)) {
          setFetchState({ key: requestKey, notFound: true, error: null });
        } else {
          setFetchState({
            key: requestKey,
            notFound: false,
            error: t("Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại."),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, requestKey, t, isPreview]);

  useEffect(() => {
    if (!post || !hasCommentTarget) return;
    document.getElementById("blog-comments")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [post, hasCommentTarget]);

  const headings = useMemo(() => {
    return post ? extractBlogHeadings(post.content) : [];
  }, [post]);

  const eventsById = useMemo(() => {
    const map = new Map<string, BlogLinkedEvent>();
    for (const ev of linkedEvents) {
      map.set(ev.id, ev);
    }
    return map;
  }, [linkedEvents]);

  const seoConfig = useMemo(() => {
    if (notFound) {
      return {
        title: `404 — HaloTicket Blog`,
        noIndex: true,
      };
    }
    if (!post) return null;

    const seoTitle = post.seoTitle?.trim() || `${post.title} — HaloTicket Blog`;
    const seoDescription = post.seoDescription?.trim() || post.excerpt || undefined;
    const cover = post.coverImage || post.thumbnail || null;

    return {
      title: seoTitle,
      description: seoDescription,
      canonicalPath: PATHS.BLOG_DETAIL(post.slug),
      ogType: "article" as const,
      image: cover,
      noIndex: false,
      articleJsonLd: {
        headline: post.title,
        description: seoDescription,
        image: cover,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt,
        authorName: post.author?.name || "HaloTicket",
        authorType: "Organization" as const,
      },
    };
  }, [notFound, post]);

  useBlogSeo(seoConfig);

  if (notFound) {
    return <NotFound />;
  }

  if (loading) {
    return (
      <div className="app-bg-page min-h-screen py-10">
        <div
          aria-busy="true"
          className="mx-auto w-full max-w-[1340px] px-6 md:px-12 lg:px-16 animate-pulse"
        >
          <div className="h-4 w-56 rounded bg-slate-200 dark:bg-zinc-800 mb-6" />
          <div className="h-10 w-3/4 rounded bg-slate-200 dark:bg-zinc-800 mb-3" />
          <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-zinc-800 mb-8" />
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-5">
              <div className="aspect-[16/9] w-full rounded-2xl bg-slate-200 dark:bg-zinc-800" />
              <div className="h-4 w-full rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-4 w-11/12 rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-zinc-800" />
            </div>
            <div className="lg:col-span-4 space-y-4">
              <div className="h-48 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
              <div className="h-60 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="app-bg-page min-h-[60vh] flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card p-8 text-center shadow-xs"
        >
          <AlertCircle className="mx-auto h-11 w-11 text-rose-500 mb-3" />
          <h1 className="text-lg font-extrabold app-text-main">
            {t("Không thể tải bài viết")}
          </h1>
          <p className="mt-2 text-sm app-text-muted">{error}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setReloadTick((prev) => prev + 1)}
              className="inline-flex items-center gap-2 rounded-full bg-brand-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>{t("Thử lại")}</span>
            </button>
            <Link
              to={PATHS.BLOG}
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-zinc-700 px-5 py-2 text-sm font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t("Quay lại Blog")}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const coverUrl = sanitizeImageUrl(post.coverImage || post.thumbnail);
  const displayDate = formatBlogDate(post.updatedAt || post.publishedAt);
  const dateLabel = post.updatedAt
    ? t("Cập nhật: {{date}}", { date: displayDate })
    : t("Xuất bản: {{date}}", { date: displayDate });
  const readingMinutes = Math.max(1, Number(post.readingTime) || 1);

  return (
    <div className="app-bg-page min-h-screen pb-16 transition-colors duration-300">
      {/* Thanh tiến độ đọc bài viết */}
      <BlogReadingProgress articleRef={articleRef} />

      <div className="relative mx-auto w-full max-w-[1340px] overflow-x-clip px-6 md:px-12 lg:px-16 pt-5 sm:pt-7">
        <BlogBanner variant="compact" />

        {/* Breadcrumb */}
        <nav
          aria-label={t("Đường dẫn điều hướng")}
          className="relative z-10 mb-4 flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-medium app-text-muted"
        >
          <Link
            to={PATHS.HOME}
            aria-label={t("Trang chủ")}
            className="inline-flex items-center gap-1 transition-colors hover:text-brand-primary"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Trang chủ")}</span>
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <Link
            to={PATHS.BLOG}
            className="transition-colors hover:text-brand-primary"
          >
            Blog
          </Link>
          {post.category?.name && (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
              <Link
                to={`${PATHS.BLOG}?category=${encodeURIComponent(post.category.slug)}`}
                className="transition-colors hover:text-brand-primary"
              >
                {post.category.name}
              </Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <span className="truncate max-w-[260px] sm:max-w-[420px] font-semibold app-text-main">
            {post.title}
          </span>
        </nav>

        {/* Bố cục đọc 2 cột trên desktop (~70% nội dung / ~30% thanh bên) */}
        <div className="relative z-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Cột nội dung chính */}
          <article ref={articleRef} className="min-w-0 lg:col-span-8">
            {/* Header bài viết */}
            <header className="space-y-4">
              {post.category?.name && (
                <div>
                  <Link
                    to={`${PATHS.BLOG}?category=${encodeURIComponent(post.category.slug)}`}
                    className="inline-flex items-center rounded-full bg-brand-primary px-3.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
                  >
                    {post.category.name}
                  </Link>
                </div>
              )}

              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold leading-tight tracking-tight app-text-main">
                {post.title}
              </h1>

              {post.excerpt && (
                <p className="text-sm sm:text-base leading-relaxed app-text-muted">
                  {post.excerpt}
                </p>
              )}

              {/* Tác giả, thời gian đọc và chia sẻ */}
              <div className="flex flex-col gap-3 border-y border-slate-200/80 dark:border-zinc-700/70 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  {post.author && (
                    <BlogAuthorBadge author={post.author} variant="detailed" />
                  )}
                  <div className="flex flex-wrap items-center gap-2.5 pl-13 text-xs font-medium app-text-muted">
                    {displayDate && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{dateLabel}</span>
                      </span>
                    )}
                    {displayDate && <span aria-hidden="true">•</span>}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {t("{{minutes}} phút đọc", { minutes: readingMinutes })}
                      </span>
                    </span>
                  </div>
                </div>

                <BlogShareBar title={post.title} label={t("Chia sẻ")} />
              </div>
            </header>

            {/* Ảnh bìa */}
            {coverUrl && (
              <figure className="my-6">
                <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 bg-slate-200 dark:bg-zinc-800">
                  <img
                    src={coverUrl}
                    alt={post.coverAlt?.trim() || post.title}
                    className="aspect-[16/9] w-full object-cover"
                  />
                </div>
                {post.coverCaption && (
                  <figcaption className="mt-2 text-center text-xs app-text-muted">
                    {post.coverCaption}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Mục lục thu gọn trên mobile */}
            {headings.length > 0 && (
              <div className="mb-6 lg:hidden">
                <BlogTableOfContents headings={headings} defaultCollapsed />
              </div>
            )}

            {/* Nội dung bài viết dùng Shared Rich Text JSON Renderer */}
            <BlogRichTextRenderer
              content={post.content}
              media={post.media}
              allowedEventIds={post.relatedEventIds}
              eventsById={eventsById}
              className="mt-4"
            />

            {/* Thẻ bài viết (Tags) */}
            {post.tags.length > 0 && (
              <div
                aria-label={t("Thẻ bài viết")}
                className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-200/80 dark:border-zinc-700/70 pt-5"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold app-text-muted mr-1">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                {post.tags.map((tag) => (
                  <Link
                    key={tag.id}
                    to={`${PATHS.BLOG}?tag=${encodeURIComponent(tag.slug)}`}
                    className="rounded-full border border-slate-200 dark:border-zinc-700 app-bg-card px-3 py-1 text-xs font-semibold app-text-muted transition-colors hover:border-brand-primary hover:text-brand-primary"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}

            {/* Chia sẻ bài viết & Quay lại Blog (KHÔNG có comment/rating/reaction) */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-slate-200/80 dark:border-zinc-700/70 py-4">
              <BlogShareBar title={post.title} label={t("Chia sẻ bài viết")} />

              <Link
                to={PATHS.BLOG}
                className="inline-flex items-center gap-2 rounded-full border border-brand-primary px-4 py-1.5 text-xs sm:text-sm font-bold text-brand-primary transition-colors hover:bg-brand-primary hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{t("Quay lại Blog")}</span>
              </Link>
            </div>

            {/* Sự kiện liên quan trên mobile (khi sidebar nằm bên dưới) */}
            {linkedEvents.length > 0 && (
              <section className="mt-8 space-y-3 lg:hidden">
                <div className="flex items-center justify-between">
                  <h2 className="inline-flex items-center gap-2 text-base font-extrabold app-text-main">
                    <Ticket className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                    <span>{t("Sự kiện liên quan")}</span>
                  </h2>
                  <Link
                    to={PATHS.EVENTS}
                    className="inline-flex items-center gap-1 text-xs font-semibold app-text-muted hover:text-brand-primary"
                  >
                    <span>{t("Xem tất cả")}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="space-y-3">
                  {linkedEvents.map((ev) => (
                    <BlogEventCard key={ev.id} event={ev} variant="sidebar" />
                  ))}
                </div>
              </section>
            )}

            {/* Bài viết liên quan */}
            <BlogCommentSection key={post.id} postId={post.id} />

            {post.relatedPosts.length > 0 && (
              <section aria-labelledby="blog-related-posts-heading" className="mt-10 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
                      <Flame className="h-4 w-4 fill-current" aria-hidden="true" />
                    </span>
                    <h2
                      id="blog-related-posts-heading"
                      className="text-lg font-extrabold app-text-main"
                    >
                      {t("Bài viết liên quan")}
                    </h2>
                  </div>

                  <Link
                    to={
                      post.category?.slug
                        ? `${PATHS.BLOG}?category=${encodeURIComponent(post.category.slug)}`
                        : PATHS.BLOG
                    }
                    className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold app-text-brand hover:underline"
                  >
                    <span>{t("Xem thêm")}</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {post.relatedPosts.slice(0, 3).map((related) => (
                    <BlogPostCard
                      key={related.id}
                      post={related}
                      showAuthorBadge={false}
                    />
                  ))}
                </div>
              </section>
            )}
          </article>

          {/* Thanh bên (Desktop Sticky Sidebar) */}
          <aside className="min-w-0 lg:col-span-4">
            <div className="space-y-5 lg:sticky lg:top-24">
              {/* Mục lục bài viết (Desktop) */}
              {headings.length > 0 && (
                <div className="hidden lg:block">
                  <BlogTableOfContents headings={headings} />
                </div>
              )}

              {/* Sự kiện liên quan (Desktop) */}
              {linkedEvents.length > 0 && (
                <section
                  aria-labelledby="sidebar-events-heading"
                  className="hidden lg:block rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card p-4 shadow-xs"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2
                      id="sidebar-events-heading"
                      className="inline-flex items-center gap-2 text-sm font-extrabold app-text-main"
                    >
                      <Ticket className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                      <span>{t("Sự kiện liên quan")}</span>
                    </h2>
                    <Link
                      to={PATHS.EVENTS}
                      className="inline-flex items-center gap-0.5 text-xs font-semibold app-text-muted transition-colors hover:text-brand-primary"
                    >
                      <span>{t("Xem tất cả")}</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="space-y-2.5">
                    {linkedEvents.map((ev) => (
                      <BlogEventCard key={ev.id} event={ev} variant="sidebar" />
                    ))}
                  </div>
                </section>
              )}

              {/* Bài viết được quan tâm */}
              {post.popularPosts.length > 0 && (
                <section
                  aria-labelledby="sidebar-popular-heading"
                  className="rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card p-4 shadow-xs"
                >
                  <h2
                    id="sidebar-popular-heading"
                    className="mb-3 inline-flex items-center gap-2 text-sm font-extrabold app-text-main"
                  >
                    <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    <span>{t("Bài viết được quan tâm")}</span>
                  </h2>

                  <ul className="space-y-3">
                    {post.popularPosts.slice(0, 5).map((item) => {
                      const thumb = sanitizeImageUrl(item.thumbnail || item.coverImage);
                      const dateText = formatBlogDate(item.publishedAt);
                      return (
                        <li key={item.id}>
                          <Link
                            to={PATHS.BLOG_DETAIL(item.slug)}
                            className="group flex items-start gap-3 rounded-xl p-1 -m-1 transition-colors hover:bg-slate-100/70 dark:hover:bg-zinc-800/60"
                          >
                            <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-zinc-800">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={item.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-zinc-500">
                                  <FileText className="h-4 w-4" />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-[13px] font-bold leading-snug app-text-main transition-colors group-hover:text-brand-primary line-clamp-2">
                                {item.title}
                              </div>
                              {dateText && (
                                <div className="mt-1 text-[11px] font-medium app-text-muted">
                                  {dateText}
                                </div>
                              )}
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default BlogDetailPage;
