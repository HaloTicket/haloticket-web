import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Send,
  Tag,
  X,
} from "lucide-react";
import type {
  BlogAuditEntry,
  BlogLinkedEvent,
  BlogManagePost,
  BlogManagementStats,
  BlogPostStatus,
  BlogRevision,
  BlogRevisionStatus,
  BlogTerm,
} from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { eventApi } from "@/services/eventApi";
import { formatBlogDate, mapEventToBlogLinkedEvent } from "@/utils/blogRichText";
import { getOrganizerPostActions, mapBlogErrorMessage } from "@/utils/blogManagement";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { BlogStatusBadge } from "@/components/blog/management/BlogStatusBadge";
import { BlogPreviewModal } from "@/components/blog/management/BlogPreviewModal";
import { BlogRevisionHistory } from "@/components/blog/management/BlogRevisionHistory";

import {
  BlogColGroup,
  BlogDateRangePanel,
  BlogFilterButton,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogRowMenu,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import "@/components/blog/management/blogManagement.css";
import { FilterChipGroup } from "@/components/common/FilterChip";

const statusFilters = [
  { id: "ALL", label: "Tất cả", metric: "total", showDot: false },
  { id: "PUBLISHED", label: "Đã xuất bản", metric: "published", semanticColor: "success" },
  { id: "DRAFT", label: "Bản nháp", metric: "draft", semanticColor: "draft" },
  { id: "PENDING_REVIEW", label: "Chờ kiểm duyệt", metric: "pendingReview", semanticColor: "pending" },
  { id: "REJECTED", label: "Bị từ chối", metric: "rejected", semanticColor: "failure" },
  { id: "UNPUBLISHED", label: "Ngừng công khai", metric: "unpublished", semanticColor: "inactive" },
] as const;

type FilterTab = (typeof statusFilters)[number]["id"];

const organizerPostColumns = [
  { label: "STT", minWidth: 44, className: "w-10 text-center" },
  { label: "Tiêu đề bài viết", minWidth: 176 },
  { label: "Sự kiện liên kết", minWidth: 112 },
  { label: "Danh mục", minWidth: 78 },
  { label: "Trạng thái", minWidth: 104 },
  { label: "Lượt đọc", minWidth: 88, className: "whitespace-nowrap text-right" },
  { label: "Cập nhật", minWidth: 86, className: "whitespace-nowrap" },
  { label: "Thao tác", minWidth: 124, className: "text-right" },
];

const eventPostColumns = organizerPostColumns.filter(({ label }) => label !== "Sự kiện liên kết");

export interface OrganizerPostsPageProps {
  /** Khi truyền `scopedEventId`, trang hoạt động trong ngữ cảnh Quản trị sự kiện (`/organizer/events/:eventId/manage/posts`). */
  scopedEventId?: string;
  scopedEventTitle?: string;
}

/**
 * Trang quản lý bài viết Blog dùng chung cho cả Organizer Center (`/organizer/my-posts`)
 * và Event Management Portal (`/organizer/events/:eventId/manage/posts`).
 */
export const OrganizerPostsPage: React.FC<OrganizerPostsPageProps> = ({
  scopedEventId,
  scopedEventTitle,
}) => {
  const { t, i18n } = useTranslation();
  const formatNumber = new Intl.NumberFormat(i18n.language);

  const [posts, setPosts] = useState<BlogManagePost[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const requestSequence = useRef(0);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const [stats, setStats] = useState<BlogManagementStats | null>(null);
  const [categories, setCategories] = useState<BlogTerm[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [myEvents, setMyEvents] = useState<{ id: string; title: string; linked?: BlogLinkedEvent }[]>([]);

  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [eventFilter, setEventFilter] = useState(scopedEventId ?? "");
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const dateFilterId = useId();

  const columns = scopedEventId ? eventPostColumns : organizerPostColumns;
  const minWidths = useMemo(() => columns.map(({ minWidth }) => minWidth), [columns]);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(columns.length, minWidths);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [previewPost, setPreviewPost] = useState<BlogManagePost | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{
    post: BlogManagePost;
    revisions: BlogRevision[];
    audit: BlogAuditEntry[];
    loading: boolean;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: "submit" | "withdraw" | "unpublish";
    post: BlogManagePost;
  } | null>(null);
  const [actionPending, setActionPending] = useState(false);

  const effectiveEventId = scopedEventId ?? eventFilter;

  const createPath = scopedEventId
    ? PATHS.EVENT_MANAGE_POST_NEW(scopedEventId)
    : PATHS.ORGANIZER_POST_NEW;

  const buildEditPath = (postId: string) =>
    scopedEventId
      ? PATHS.EVENT_MANAGE_POST_EDIT(scopedEventId, postId)
      : PATHS.ORGANIZER_POST_EDIT(postId);

  useEffect(() => {
    Promise.all([blogApi.getCategories(), blogApi.getTags()])
      .then(([cats, tagList]) => {
        setCategories(cats);
        setTags(tagList);
      })
      .catch(() => {});

    eventApi
      .getMyEvents()
      .then((list) => {
        const mapped = list
          .map((item) => {
            const rec = item as unknown as Record<string, unknown>;
            const id = String(rec.id ?? "").trim();
            const title = String(rec.title ?? "").trim();
            if (!id || !title) return null;
            return {
              id,
              title,
              linked: mapEventToBlogLinkedEvent(rec) ?? undefined,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        setMyEvents(mapped);
      })
      .catch(() => {});
  }, []);

  const loadPosts = useCallback(async () => {
    const request = ++requestSequence.current;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      let status: BlogPostStatus | "" = "";
      let revisionStatus: BlogRevisionStatus | "" = "";
      if (activeTab === "PUBLISHED") status = "PUBLISHED";
      else if (activeTab === "UNPUBLISHED") status = "UNPUBLISHED";
      else if (activeTab === "DRAFT") revisionStatus = "DRAFT";
      else if (activeTab === "PENDING_REVIEW") revisionStatus = "PENDING_REVIEW";
      else if (activeTab === "REJECTED") revisionStatus = "REJECTED";

      const [pageData, statsData] = await Promise.all([
        blogManagementApi.organizerListPosts({
          q: searchQuery || undefined,
          status,
          revisionStatus,
          categoryId: categoryFilter || undefined,
          eventId: effectiveEventId || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          page,
          size,
        }),
        scopedEventId
          ? Promise.resolve(null)
          : blogManagementApi.organizerGetStats().catch(() => null),
      ]);

      if (request !== requestSequence.current) return;
      const lastPage = Math.max(0, pageData.totalPages - 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setPosts(pageData.content);
      setTotalElements(pageData.totalElements);
      setStats(statsData);
    } catch (err) {
      if (request !== requestSequence.current) return;
      const info = extractBlogApiError(err);
      setForbidden(info.isForbidden);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  }, [activeTab, categoryFilter, effectiveEventId, fromDate, page, scopedEventId, searchQuery, setPage, size, toDate]);

  const invalidateRequests = useCallback(() => { requestSequence.current++; }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPosts();
    }, 0);
    return () => {
      clearTimeout(timer);
      invalidateRequests();
    };
  }, [invalidateRequests, loadPosts]);

  const openHistory = async (post: BlogManagePost) => {
    setHistoryTarget({ post, revisions: [], audit: [], loading: true });
    try {
      const [revs, audit] = await Promise.all([
        blogManagementApi.organizerRevisions(post.id),
        blogManagementApi.organizerAudit(post.id),
      ]);
      setHistoryTarget({ post, revisions: revs, audit, loading: false });
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
      setHistoryTarget(null);
    }
  };

  const executeLifecycleAction = async () => {
    if (!confirmAction) return;
    const { type, post } = confirmAction;
    setActionPending(true);
    try {
      if (type === "submit") {
        await blogManagementApi.organizerSubmit(post.id, {
          expectedRevisionId: post.latestRevision.id,
          expectedVersion: post.latestRevision.version,
        });
        toast.success(t("Đã gửi bài viết chờ kiểm duyệt."));
      } else if (type === "withdraw") {
        await blogManagementApi.organizerWithdraw(post.id, {
          expectedRevisionId: post.latestRevision.id,
          expectedVersion: post.latestRevision.version,
        });
        toast.success(t("Đã rút yêu cầu kiểm duyệt."));
      } else if (type === "unpublish") {
        await blogManagementApi.organizerUnpublish(post.id, {
          expectedRevisionId: post.publishedRevisionId ?? undefined,
          expectedVersion: post.publishedRevision?.version ?? undefined,
        });
        toast.success(t("Đã ngừng công khai bài viết."));
      }
      setConfirmAction(null);
      void loadPosts();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, BlogTerm>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const eventTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of myEvents) map.set(e.id, e.title);
    return map;
  }, [myEvents]);

  const linkedEventsMap = useMemo(() => {
    const map = new Map<string, BlogLinkedEvent>();
    for (const e of myEvents) {
      if (e.linked) map.set(e.id, e.linked);
    }
    return map;
  }, [myEvents]);

  const dateFilterCount = Number(Boolean(fromDate)) + Number(Boolean(toDate));
  const hasFilters = activeTab !== "ALL" || Boolean(searchQuery || categoryFilter || dateFilterCount || (!scopedEventId && eventFilter));
  const createLabel = t(scopedEventId ? "Viết bài về sự kiện" : "Tạo bài viết");
  const listLabel = t("Danh sách bài viết");

  const clearDates = () => {
    setFromDate("");
    setToDate("");
    setPage(0);
  };

  const resetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setCategoryFilter("");
    setEventFilter(scopedEventId ?? "");
    setActiveTab("ALL");
    clearDates();
  };

  return (
    <section className="blog-management-workspace min-w-0 space-y-3 app-text-main">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h2 className="blog-management-page-title">
            {t(scopedEventId ? "Bài viết sự kiện" : "Bài viết của tôi")}
          </h2>
          <p className="text-sm app-text-muted">
            {scopedEventId
              ? scopedEventTitle || t("Quản lý các bài viết Blog được liên kết với sự kiện này.")
              : t("Soạn thảo, liên kết sự kiện và theo dõi kiểm duyệt bài viết Blog của Ban tổ chức.")}
          </p>
        </div>
        <Link to={createPath} className="blog-management-control blog-management-button blog-management-create">
          <Plus size={16} aria-hidden="true" />{createLabel}
        </Link>
      </header>

      <section className="blog-management-panel blog-management-filter-panel space-y-2">
        <form className="blog-management-post-filters" data-scope={scopedEventId ? "event" : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(0);
          }}>
          <label className="blog-management-post-search relative min-w-0">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)}
              aria-label={t("Tìm kiếm theo tiêu đề bài viết...")} placeholder={t("Tìm kiếm theo tiêu đề bài viết...")}
              className="blog-management-control w-full !pl-9" />
          </label>
          <select aria-label={t("Lọc theo danh mục")} value={categoryFilter} className="blog-management-control min-w-0"
            onChange={(event) => { setCategoryFilter(event.target.value); setPage(0); }}>
            <option value="">{t("Tất cả danh mục")}</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          {!scopedEventId && (
            <select aria-label={t("Lọc theo sự kiện liên kết")} value={eventFilter} className="blog-management-control min-w-0"
              onChange={(event) => { setEventFilter(event.target.value); setPage(0); }}>
              <option value="">{t("Tất cả sự kiện")}</option>
              {myEvents.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
          )}
          <div className="blog-management-filter-actions flex flex-wrap gap-1.5">
            <button type="submit" className="blog-management-control blog-management-button">
              <Search size={15} aria-hidden="true" />{t("Tìm kiếm")}
            </button>
            <BlogFilterButton open={dateFilterOpen} activeCount={dateFilterCount} controlsId={dateFilterId}
              onToggle={() => setDateFilterOpen((open) => !open)} />
            <button type="button" onClick={resetFilters} className="blog-management-control blog-management-button text-brand-primary">
              <RotateCcw size={15} aria-hidden="true" />{t("Đặt lại")}
            </button>
          </div>
          <BlogDateRangePanel
            id={dateFilterId}
            open={dateFilterOpen}
            fromDate={fromDate}
            toDate={toDate}
            label={t("Lọc theo ngày cập nhật")}
            onFromChange={(value) => { setFromDate(value); setPage(0); }}
            onToChange={(value) => { setToDate(value); setPage(0); }}
            onClear={clearDates}
          />
        </form>

        <FilterChipGroup label={t("Lọc theo trạng thái")} value={activeTab}
          className="border-t app-border pt-2"
          onChange={(value) => { setActiveTab(value); setPage(0); }}
          options={statusFilters.map(({ id, label, metric, ...visual }) => ({
            value: id, label: t(label), count: stats ? formatNumber.format(stats[metric]) : undefined,
            reserveCount: !stats, ...visual,
          }))} />
      </section>

      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
              <FileText className="size-5 text-brand-primary" aria-hidden="true" />
              {listLabel} ({formatNumber.format(totalElements)})
            </h3>
            {stats && <p className="mt-0.5 text-xs app-text-muted">{t("Tổng lượt đọc")}: {formatNumber.format(stats.totalViews)}</p>}
          </div>
          <BlogRefresh loading={loading} onRefresh={() => void loadPosts()} />
        </div>

        <div className="blog-management-table-scroll" role="region" aria-label={listLabel} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={"blog-management-table " + tableClassName} aria-busy={loading}>
            <BlogColGroup widths={widths} />
            <thead>
              <tr>
                {columns.map(({ label, className }, index) => (
                  <th key={label} scope="col" className={className}>
                    {t(label)}
                    <BlogResizeHandle {...resizeHandleProps(index, t(label))} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading || error || posts.length === 0 ? (
                <BlogTableState columns={columns.length} loading={loading}
                  error={error ? t(forbidden ? "Không đủ quyền truy cập Blog" : "Không thể tải danh sách bài viết") : null}
                  title={t(hasFilters ? "Không có bài viết nào phù hợp" : "Chưa có bài viết nào")}>
                  {error && !loading && <p className="max-w-sm text-xs app-text-muted">{error}</p>}
                  {error && !loading && !forbidden && (
                    <button type="button" className="blog-management-control blog-management-button" onClick={() => void loadPosts()}>{t("Thử lại")}</button>
                  )}
                  {!error && !loading && !hasFilters && (
                    <Link to={createPath} className="blog-management-control blog-management-button">
                      <Plus size={15} aria-hidden="true" />{t("Tạo bài viết đầu tiên")}
                    </Link>
                  )}
                </BlogTableState>
              ) : posts.map((post, index) => {
                const rev = post.latestRevision;
                const actions = getOrganizerPostActions(post);
                const category = categoryMap.get(rev.categoryId ?? "")?.name ?? t("Khác");
                const eventTitles = rev.relatedEventIds.map((id) => eventTitleMap.get(id) ?? id).join(", ");
                const cover = rev.coverMediaId ? post.media?.[rev.coverMediaId] : undefined;

                return (
                  <tr key={post.id} data-blog-data-row="" className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
                    <td className="text-center font-semibold tabular-nums">{page * size + index + 1}</td>
                    <td className="w-[29%] min-w-44">
                      <div className="flex items-start gap-2">
                        {cover && <img src={cover} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-md object-cover" />}
                        <div className="min-w-0">
                          <span className="line-clamp-2 font-bold [overflow-wrap:anywhere]" title={rev.title}>{rev.title}</span>
                          {rev.excerpt && <p className="mt-0.5 line-clamp-1 text-xs app-text-muted">{rev.excerpt}</p>}
                          <span className="text-xs app-text-muted">v{rev.versionNumber}</span>
                          {actions.canViewRejection && (
                            <p className="mt-0.5 text-xs text-rose-700 [overflow-wrap:anywhere] dark:text-rose-300">
                              <strong>{t("Lý do từ chối")}</strong> · {rev.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    {!scopedEventId && (
                      <td className="min-w-28">
                        <span className="line-clamp-2 app-text-muted [overflow-wrap:anywhere]" title={eventTitles}>{eventTitles || "—"}</span>
                      </td>
                    )}
                    <td>
                      <span data-blog-tone="info" className="inline-flex max-w-36 items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">
                        <Tag size={13} className="shrink-0" aria-hidden="true" />
                        <span className="truncate" title={category}>{category}</span>
                      </span>
                    </td>
                    <td><BlogStatusBadge postStatus={post.status} revisionStatus={rev.status} showIcon /></td>
                    <td className="text-right font-bold tabular-nums">{formatNumber.format(post.viewCount)}</td>
                    <td className="whitespace-nowrap text-xs app-text-muted">{post.updatedAt ? formatBlogDate(post.updatedAt) : "—"}</td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" className="blog-management-icon text-brand-primary" onClick={() => setPreviewPost(post)}
                          aria-label={t("Xem trước")} title={t("Xem trước")}><Eye size={16} aria-hidden="true" /></button>
                        {actions.canEdit && (
                          <Link to={buildEditPath(post.id)} className="blog-management-icon text-brand-primary"
                            aria-label={t("Chỉnh sửa")} title={t("Chỉnh sửa")}><Edit3 size={16} aria-hidden="true" /></Link>
                        )}
                        <BlogRowMenu>
                          {actions.canViewPublic && (
                            <Link to={PATHS.BLOG_DETAIL(post.slug)} target="_blank" rel="noopener noreferrer" className="blog-management-action">
                              <ExternalLink size={15} aria-hidden="true" />{t("Xem bài")}
                            </Link>
                          )}
                          {actions.canSubmit && (
                            <button type="button" className="blog-management-action" onClick={() => setConfirmAction({ type: "submit", post })}>
                              <Send size={15} aria-hidden="true" />{t("Gửi duyệt")}
                            </button>
                          )}
                          {actions.canWithdraw && (
                            <button type="button" className="blog-management-action" onClick={() => setConfirmAction({ type: "withdraw", post })}>
                              <RotateCcw size={15} aria-hidden="true" />{t("Rút duyệt")}
                            </button>
                          )}
                          <button type="button" className="blog-management-action" onClick={() => void openHistory(post)}>
                            <History size={15} aria-hidden="true" />{t("Lịch sử")}
                          </button>
                          {actions.canUnpublish && (
                            <button type="button" className="blog-management-action text-rose-600 dark:text-rose-300" onClick={() => setConfirmAction({ type: "unpublish", post })}>
                              <EyeOff size={15} aria-hidden="true" />{t("Ngừng công khai")}
                            </button>
                          )}
                        </BlogRowMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <BlogPagination page={page} size={size} total={totalElements} itemsLabel={t("bài viết")}
          onPage={setPage} onSize={(value) => { setSize(value); setPage(0); }} />
      </section>

      {/* Modal Xem trước */}
      {previewPost && (
        <BlogPreviewModal
          open
          onClose={() => setPreviewPost(null)}
          title={previewPost.latestRevision.title}
          excerpt={previewPost.latestRevision.excerpt}
          content={previewPost.latestRevision.content}
          authorType={previewPost.authorType}
          authorName={previewPost.author?.name}
          category={
            previewPost.latestRevision.categoryId
              ? (categoryMap.get(previewPost.latestRevision.categoryId) ?? null)
              : null
          }
          tags={tags.filter((tag) => previewPost.latestRevision.tagIds.includes(tag.id))}
          coverUrl={
            previewPost.latestRevision.coverMediaId
              ? previewPost.media?.[previewPost.latestRevision.coverMediaId]
              : null
          }
          coverAlt={previewPost.latestRevision.coverAlt}
          coverCaption={previewPost.latestRevision.coverCaption}
          readingTime={previewPost.latestRevision.readingTime}
          updatedAt={previewPost.latestRevision.updatedAt}
          media={previewPost.media}
          relatedEventIds={previewPost.latestRevision.relatedEventIds}
          eventsById={linkedEventsMap}
        />
      )}

      {/* Modal Lịch sử kiểm duyệt */}
      {historyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div data-dashboard-surface="elevated" className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border app-border app-bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b app-border px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold app-text-main truncate">
                  {historyTarget.post.latestRevision.title}
                </h3>
                <p className="text-xs app-text-muted">{t("Phiên bản & lịch sử kiểm duyệt")}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded-lg border app-border p-1.5 app-text-muted hover:app-text-main cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {historyTarget.loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-brand-primary" />
                </div>
              ) : (
                <BlogRevisionHistory
                  revisions={historyTarget.revisions}
                  history={historyTarget.audit}
                  publishedRevisionId={historyTarget.post.publishedRevisionId}
                  latestRevisionId={historyTarget.post.latestRevision.id}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog cho submit / withdraw / unpublish */}
      {confirmAction && (
        <AdminConfirmModal
          title={
            confirmAction.type === "submit"
              ? t("Gửi bài viết chờ kiểm duyệt?")
              : confirmAction.type === "withdraw"
                ? t("Rút yêu cầu kiểm duyệt?")
                : t("Ngừng công khai bài viết?")
          }
          subtitle={
            confirmAction.type === "submit"
              ? t("Bài viết sẽ chuyển sang trạng thái chờ Admin kiểm duyệt và tạm khóa chỉnh sửa.")
              : confirmAction.type === "withdraw"
                ? t("Yêu cầu duyệt sẽ bị hủy để bạn có thể chỉnh sửa lại nội dung.")
                : t("Bài viết sẽ không còn hiển thị trên trang Blog công khai của Customer.")
          }
          confirmText={
            confirmAction.type === "submit"
              ? t("Gửi duyệt")
              : confirmAction.type === "withdraw"
                ? t("Rút duyệt")
                : t("Ngừng công khai")
          }
          cancelText={t("Hủy bỏ")}
          isDanger={confirmAction.type === "unpublish"}
          pending={actionPending}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void executeLifecycleAction()}
        />
      )}
    </section>
  );
};

export default OrganizerPostsPage;
