import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  RefreshCw,
  Search,
  Tag,
  Ticket,
  X,
} from "lucide-react";
import { blogApi } from "@/services/blogApi";
import type {
  BlogLinkedEvent,
  BlogPostSummary,
  BlogSortOption,
  BlogTerm,
} from "@/types/blog";
import { BlogEventCard, BlogPostCard } from "@/components/blog";
import { PATHS } from "@/routes/paths";
import { BlogBanner } from "./components/BlogBanner";
import { BlogFeaturedSection } from "./components/BlogFeaturedSection";
import { useBlogSeo } from "./useBlogSeo";

const PAGE_SIZE = 9;
const VALID_SORTS: BlogSortOption[] = ["latest", "popular", "oldest"];

function parseSort(raw: string | null): BlogSortOption {
  if (raw && VALID_SORTS.includes(raw as BlogSortOption)) {
    return raw as BlogSortOption;
  }
  return "latest";
}

function parsePage(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/**
 * Trang danh sách Blog công khai (/blog): banner gốc sáng/tối, lọc danh mục/thẻ/từ khóa/sắp xếp
 * đồng bộ URL, bài viết nổi bật, lưới bài viết mới nhất, phân trang/tải thêm và sự kiện liên quan thực tế.
 */
export const BlogListPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeCategory = searchParams.get("category") || "";
  const activeTag = searchParams.get("tag") || "";
  const activeQuery = searchParams.get("q") || "";
  const activeSort = parseSort(searchParams.get("sort"));
  const activePage = parsePage(searchParams.get("page"));

  const [searchInput, setSearchInput] = useState(activeQuery);
  const [prevActiveQuery, setPrevActiveQuery] = useState(activeQuery);
  if (prevActiveQuery !== activeQuery) {
    setPrevActiveQuery(activeQuery);
    setSearchInput(activeQuery);
  }

  const [categories, setCategories] = useState<BlogTerm[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);

  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [featured, setFeatured] = useState<BlogPostSummary[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);

  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${activePage}|${activeQuery}|${activeCategory}|${activeTag}|${activeSort}|${reloadTick}`;
  const [fetchState, setFetchState] = useState<{ key: string; error: string | null }>({
    key: "",
    error: null,
  });

  const loading = !loadingMore && fetchState.key !== requestKey;
  const error = fetchState.key === requestKey ? fetchState.error : null;

  const [linkedEvents, setLinkedEvents] = useState<BlogLinkedEvent[]>([]);
  const [hasExplicitLinkedEvents, setHasExplicitLinkedEvents] = useState(false);

  // Theo dõi xem lần chuyển trang tiếp theo có phải từ nút "Xem thêm" để nối danh sách thay vì thay thế
  const appendNextLoadRef = useRef(false);

  const categoryDragRef = useRef({
    active: false,
    pointerId: null as number | null,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const suppressCategoryClickRef = useRef(false);
  const suppressCategoryTimerRef = useRef<number | null>(null);
  const [isDraggingCategories, setIsDraggingCategories] = useState(false);

  useEffect(() => {
    return () => {
      if (suppressCategoryTimerRef.current !== null) {
        window.clearTimeout(suppressCategoryTimerRef.current);
      }
    };
  }, []);

  const seoConfig = useMemo(() => {
    const activeCatName = categories.find((c) => c.slug === activeCategory)?.name;
    const titleParts = ["HaloTicket Blog"];
    if (activeCatName) titleParts.unshift(activeCatName);
    return {
      title: titleParts.join(" — "),
      description: t("Tin tức, câu chuyện và trải nghiệm sự kiện."),
      canonicalPath: PATHS.BLOG,
      ogType: "website" as const,
    };
  }, [activeCategory, categories, t]);

  useBlogSeo(seoConfig);

  // Nạp danh mục & thẻ từ API thực tế (không hardcode)
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      blogApi.getCategories().catch(() => [] as BlogTerm[]),
      blogApi.getTags().catch(() => [] as BlogTerm[]),
    ]).then(([cats, tagList]) => {
      if (cancelled) return;
      setCategories(cats);
      setTags(tagList);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, val] of Object.entries(patch)) {
        if (!val) {
          next.delete(key);
        } else {
          next.set(key, val);
        }
      }
      if (resetPage) {
        next.delete("page");
        appendNextLoadRef.current = false;
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  // Debounce từ khóa tìm kiếm đồng bộ vào URL
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === activeQuery) return;
    const timer = window.setTimeout(() => {
      updateParams({ q: trimmed || null }, true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput, activeQuery, updateParams]);

  // Nạp danh sách bài viết & sự kiện liên quan thực tế
  useEffect(() => {
    let cancelled = false;
    const isAppending = appendNextLoadRef.current && activePage > 0;
    appendNextLoadRef.current = false;

    blogApi
      .getPosts({
        page: activePage,
        size: PAGE_SIZE,
        q: activeQuery || undefined,
        category: activeCategory || undefined,
        tag: activeTag || undefined,
        sort: activeSort,
      })
      .then(async (res) => {
        if (cancelled) return;
        setPosts((prev) => {
          if (!isAppending) return res.posts;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.posts.filter((p) => !seen.has(p.id))];
        });
        if (!isAppending || activePage === 0) {
          setFeatured(res.featured);
        }
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
        setHasNext(res.hasNext);
        setFetchState({ key: requestKey, error: null });
        setLoadingMore(false);

        // Giải quyết sự kiện liên quan thực tế từ API sự kiện hiện tại
        if (res.relatedEventIds.length > 0) {
          const resolved = await blogApi.resolveLinkedEvents(res.relatedEventIds);
          if (!cancelled) {
            setLinkedEvents(resolved.slice(0, 3));
            setHasExplicitLinkedEvents(resolved.length > 0);
          }
        } else if (!isAppending) {
          const fallback = await blogApi.getFallbackPublicEvents(3);
          if (!cancelled) {
            setLinkedEvents(fallback);
            setHasExplicitLinkedEvents(false);
          }
        }
      })
      .catch(() => {
        if (cancelled) return;
        setFetchState({
          key: requestKey,
          error: t("Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại."),
        });
        setLoadingMore(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activePage, activeQuery, activeCategory, activeTag, activeSort, requestKey, t]);

  const hasActiveFilters = Boolean(activeCategory || activeTag || activeQuery);
  const showFeaturedSection = !hasActiveFilters && featured.length > 0;

  const activeTagObj = tags.find((item) => item.slug === activeTag);

  const handleLoadMore = () => {
    if (!hasNext || loadingMore) return;
    appendNextLoadRef.current = true;
    setLoadingMore(true);
    updateParams({ page: String(activePage + 1) }, false);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    appendNextLoadRef.current = false;
    setSearchParams(new URLSearchParams());
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ q: searchInput.trim() || null }, true);
  };

  const handleCategoryPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    categoryDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: e.currentTarget.scrollLeft,
      moved: false,
    };
  };

  const handleCategoryPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = categoryDragRef.current;
    if (!drag.active) return;
    const deltaX = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 4) {
      drag.moved = true;
      suppressCategoryClickRef.current = true;
      setIsDraggingCategories(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Bỏ qua nếu môi trường test không hỗ trợ pointer capture
      }
    }
    if (drag.moved) {
      e.currentTarget.scrollLeft = drag.startScrollLeft - deltaX;
      e.preventDefault();
    }
  };

  const handleCategoryPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = categoryDragRef.current;
    if (!drag.active) return;
    if (drag.moved) {
      try {
        if (drag.pointerId !== null && e.currentTarget.hasPointerCapture?.(drag.pointerId)) {
          e.currentTarget.releasePointerCapture?.(drag.pointerId);
        }
      } catch {
        // Bỏ qua nếu không thể nhả pointer capture
      }
      if (suppressCategoryTimerRef.current !== null) {
        window.clearTimeout(suppressCategoryTimerRef.current);
      }
      suppressCategoryTimerRef.current = window.setTimeout(() => {
        suppressCategoryClickRef.current = false;
      }, 0);
    }
    categoryDragRef.current = { active: false, pointerId: null, startX: 0, startScrollLeft: 0, moved: false };
    setIsDraggingCategories(false);
  };

  const handleCategoryClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressCategoryClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressCategoryClickRef.current = false;
    }
  };

  return (
    <div className="app-bg-page min-h-screen overflow-x-clip pb-16 transition-colors duration-300">
      <div className="mx-auto w-full max-w-[1340px] px-6 md:px-12 lg:px-16">
        {/* Banner Blog sử dụng ảnh gốc sáng/tối */}
        <BlogBanner />

        {/* Thanh danh mục và ô tìm kiếm */}
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div
            role="tablist"
            aria-label="Blog categories"
            onPointerDown={handleCategoryPointerDown}
            onPointerMove={handleCategoryPointerMove}
            onPointerUp={handleCategoryPointerEnd}
            onPointerCancel={handleCategoryPointerEnd}
            onClickCapture={handleCategoryClickCapture}
            onDragStart={(e) => e.preventDefault()}
            className={`min-w-0 flex-1 flex items-center gap-2 overflow-x-auto py-0.5 no-scrollbar select-none touch-pan-x ${
              isDraggingCategories ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!activeCategory}
              onClick={() => updateParams({ category: null }, true)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                isDraggingCategories ? "cursor-grabbing" : "cursor-pointer"
              } ${
                !activeCategory
                  ? "bg-brand-primary text-white shadow-xs"
                  : "border border-slate-200 dark:border-zinc-700 app-bg-card app-text-main hover:border-brand-primary/60"
              }`}
            >
              {t("Tất cả")}
            </button>

            {categories.map((cat) => {
              const isSelected = activeCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => updateParams({ category: cat.slug }, true)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                    isDraggingCategories ? "cursor-grabbing" : "cursor-pointer"
                  } ${
                    isSelected
                      ? "bg-brand-primary text-white shadow-xs"
                      : "border border-slate-200 dark:border-zinc-700 app-bg-card app-text-main hover:border-brand-primary/60"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="relative w-full md:w-72 lg:w-80 shrink-0"
          >
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 app-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Tìm kiếm bài viết...")}
              aria-label={t("Tìm kiếm bài viết...")}
              className="w-full rounded-full border border-slate-200 dark:border-zinc-700 app-bg-card py-2 pl-10 pr-9 text-sm app-text-main placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  updateParams({ q: null }, true);
                }}
                aria-label={t("Xóa tìm kiếm")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 app-text-muted hover:text-brand-primary"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>

        {/* Bộ lọc Tag phổ biến & Chip Tag đang kích hoạt */}
        {(tags.length > 0 || activeTag) && (
          <div className="mb-7 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold app-text-muted mr-1">
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeTag ? t("Đang lọc theo thẻ:") : t("Chủ đề phổ biến")}</span>
            </span>

            {activeTag && (
              <button
                type="button"
                onClick={() => updateParams({ tag: null }, true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 px-3 py-1 text-xs font-semibold transition-colors hover:bg-blue-100 dark:hover:bg-blue-500/30"
              >
                <span>#{activeTagObj?.name || activeTag}</span>
                <X className="h-3 w-3" aria-label={t("Xóa thẻ")} />
              </button>
            )}

            {tags.slice(0, 10).map((tagItem) => {
              if (tagItem.slug === activeTag) return null;
              return (
                <button
                  key={tagItem.id}
                  type="button"
                  onClick={() => updateParams({ tag: tagItem.slug }, true)}
                  className="rounded-full border border-slate-200/90 dark:border-zinc-700/80 px-2.5 py-1 text-xs font-medium app-text-muted transition-colors hover:border-brand-primary hover:text-brand-primary"
                >
                  #{tagItem.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Nội dung chính */}
        <div className="space-y-10">
          {/* Bài viết nổi bật */}
          {!loading && !error && showFeaturedSection && (
            <BlogFeaturedSection posts={featured} />
          )}

          {/* Bài viết mới nhất */}
          <section aria-labelledby="blog-latest-heading" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-primary/15 text-brand-primary">
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2
                  id="blog-latest-heading"
                  className="text-lg sm:text-xl font-extrabold tracking-tight app-text-main"
                >
                  {t("Bài viết mới nhất")}
                </h2>
                {!loading && totalElements > 0 && (
                  <span className="hidden sm:inline-block text-xs font-medium app-text-muted">
                    ({t("Hiển thị {{shown}} / {{total}} bài viết", {
                      shown: posts.length,
                      total: totalElements,
                    })})
                  </span>
                )}
              </div>

              {/* Bộ chọn sắp xếp */}
              <div className="relative">
                <select
                  aria-label="Sort articles"
                  value={activeSort}
                  onChange={(e) =>
                    updateParams({ sort: e.target.value as BlogSortOption }, true)
                  }
                  className="appearance-none rounded-full border border-slate-200 dark:border-zinc-700 app-bg-card py-1.5 pl-4 pr-9 text-xs sm:text-sm font-semibold app-text-main focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
                >
                  <option value="latest">{t("Mới nhất")}</option>
                  <option value="popular">{t("Phổ biến nhất")}</option>
                  <option value="oldest">{t("Cũ nhất")}</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 app-text-muted"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Trạng thái Skeleton Loading */}
            {loading && (
              <div
                aria-busy="true"
                className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
              >
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card animate-pulse"
                  >
                    <div className="aspect-[16/9] w-full bg-slate-200 dark:bg-zinc-800" />
                    <div className="space-y-3 p-4">
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-zinc-800" />
                      <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-zinc-800" />
                      <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-zinc-800" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Trạng thái lỗi */}
            {!loading && error && (
              <div
                role="alert"
                className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card px-6 py-12 text-center"
              >
                <AlertCircle className="h-10 w-10 text-rose-500 mb-3" />
                <h3 className="text-base font-bold app-text-main">
                  {t("Không thể tải danh sách bài viết")}
                </h3>
                <p className="mt-1.5 max-w-md text-sm app-text-muted">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((prev) => prev + 1)}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{t("Thử lại")}</span>
                </button>
              </div>
            )}

            {/* Trạng thái rỗng */}
            {!loading && !error && posts.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 app-bg-card px-6 py-14 text-center">
                <Search className="h-10 w-10 app-text-muted opacity-60 mb-3" />
                <h3 className="text-base font-bold app-text-main">
                  {t("Chưa tìm thấy bài viết phù hợp")}
                </h3>
                <p className="mt-1.5 max-w-md text-sm app-text-muted">
                  {t(
                    "Thử đổi từ khóa tìm kiếm hoặc chọn danh mục khác để khám phá thêm câu chuyện sự kiện.",
                  )}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-5 inline-flex items-center gap-2 rounded-full border border-brand-primary px-5 py-2 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-primary hover:text-white"
                  >
                    {t("Xóa bộ lọc")}
                  </button>
                )}
              </div>
            )}

            {/* Lưới bài viết */}
            {!loading && !error && posts.length > 0 && (
              <>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {posts.map((post) => (
                    <BlogPostCard key={post.id} post={post} />
                  ))}
                </div>

                {/* Nút Xem thêm & Điều hướng phân trang đồng bộ URL */}
                <div className="flex flex-col items-center justify-center gap-4 pt-3">
                  {hasNext && (
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="inline-flex items-center gap-2 rounded-full border border-brand-primary px-7 py-2.5 text-sm font-bold text-brand-primary transition-all hover:bg-brand-primary hover:text-white disabled:opacity-60"
                    >
                      <span>
                        {loadingMore ? t("Đang tải thêm...") : t("Xem thêm bài viết")}
                      </span>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}

                  {totalPages > 1 && (
                    <nav
                      aria-label="Pagination"
                      className="flex items-center gap-3 text-xs font-semibold app-text-muted"
                    >
                      <button
                        type="button"
                        disabled={activePage <= 0}
                        onClick={() =>
                          updateParams(
                            { page: activePage - 1 > 0 ? String(activePage - 1) : null },
                            false,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-zinc-700 px-3 py-1.5 transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>{t("Trang trước")}</span>
                      </button>

                      <span>
                        {t("Trang {{current}} / {{total}}", {
                          current: activePage + 1,
                          total: totalPages,
                        })}
                      </span>

                      <button
                        type="button"
                        disabled={!hasNext && activePage + 1 >= totalPages}
                        onClick={() =>
                          updateParams({ page: String(activePage + 1) }, false)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-zinc-700 px-3 py-1.5 transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-40"
                      >
                        <span>{t("Trang sau")}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </nav>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Sự kiện liên quan / đáng chú ý từ API thực tế */}
          {linkedEvents.length > 0 && (
            <section aria-labelledby="blog-events-heading" className="space-y-4 pt-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-primary/15 text-brand-primary">
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="blog-events-heading"
                    className="text-lg sm:text-xl font-extrabold tracking-tight app-text-main"
                  >
                    {hasExplicitLinkedEvents
                      ? t("Sự kiện liên quan")
                      : t("Sự kiện đáng chú ý")}
                  </h2>
                </div>

                <Link
                  to={PATHS.EVENTS}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold app-text-muted transition-colors hover:text-brand-primary"
                >
                  <span>{t("Xem tất cả")}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {linkedEvents.map((event) => (
                  <BlogEventCard key={event.id} event={event} variant="grid" />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default BlogListPage;
