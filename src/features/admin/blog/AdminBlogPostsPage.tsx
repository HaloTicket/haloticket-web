import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Download,
  Hourglass,
  Plus,
  Tag,
  XCircle,
} from "lucide-react";
import type {
  BlogAuthorType,
  BlogCategoryAdmin,
  BlogLinkedEvent,
  BlogManagePost,
  BlogManagementStats,
  BlogPostStatus,
  BlogTerm,
} from "@/types/blog";
import { BLOG_OTHER_ID } from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { getAdminPostActions, mapBlogErrorMessage } from "@/utils/blogManagement";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { AdminModal } from "@/components/admin/AdminModal";
import { BlogStatusBadge } from "@/components/blog/management/BlogStatusBadge";
import { BlogPreviewModal } from "@/components/blog/management/BlogPreviewModal";
import {
  AdminBlogColGroup,
  AdminBlogDateRangePanel,
  AdminBlogFilterButton,
  AdminBlogPagination,
  AdminBlogRefresh,
  AdminBlogResizeHandle,
  AdminBlogRowMenu,
  AdminBlogSortHeader,
  AdminBlogTableState,
} from "./AdminBlogTable";
import { useResizableColumns } from "./useAdminBlogTable";
import { BlogRejectionDialog } from "@/components/blog/management/BlogRejectionDialog";
import { AdminBlogModerationDecision, type BlogDecision } from "./AdminBlogModerationDecision";

const statusFilters = [
  { value: "all", label: "Tất cả", metric: "total", tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-200" },
  { value: "published", label: "Đã xuất bản", metric: "published", tone: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200" },
  { value: "draft", label: "Bản nháp", metric: "draft", tone: "admin-blog-pill-neutral" },
  { value: "pending", label: "Chờ kiểm duyệt", metric: "pendingReview", tone: "bg-amber-50 text-amber-900 dark:bg-amber-950/45 dark:text-amber-200" },
  { value: "unpublished", label: "Đã gỡ", metric: "unpublished", tone: "bg-rose-50 text-rose-800 dark:bg-rose-950/45 dark:text-rose-200" },
] as const;

const postStatusLabels: Record<BlogPostStatus, string> = {
  DRAFT: "Bản nháp", PUBLISHED: "Đã xuất bản", UNPUBLISHED: "Đã gỡ", ARCHIVED: "Đã lưu trữ",
};

/**
 * Trang quản lý toàn bộ bài viết Blog phía Admin (`/admin/blog/posts`):
 * Lọc đa điều kiện, tạo/chỉnh sửa/xuất bản bài chính thức, điều hướng kiểm duyệt bài BTC,
 * đánh dấu bài nổi bật (kèm thứ tự) và ngừng công khai kèm lý do bắt buộc.
 */
export const AdminBlogPostsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const setPendingCount = useOutletContext<((count: number) => void) | undefined>();

  const [posts, setPosts] = useState<BlogManagePost[]>([]);
  const [categories, setCategories] = useState<BlogCategoryAdmin[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<BlogManagementStats | null>(null);
  const [sortColumn, setSortColumn] = useState<"title" | "updated">("updated");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [exporting, setExporting] = useState(false);
  const requests = useRef({ version: 0 });
  const previewVersion = useRef(0);

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]["value"]>("all");
  const [authorTypeFilter, setAuthorTypeFilter] = useState<BlogAuthorType | "">("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [advancedFilters, setAdvancedFilters] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    8,
    [52, 180, 110, 100, 120, 88, 125, 110],
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [previewPost, setPreviewPost] = useState<BlogManagePost | null>(null);
  const [previewEventsMap, setPreviewEventsMap] = useState<Map<string, BlogLinkedEvent>>(new Map());
  const [publishTarget, setPublishTarget] = useState<BlogManagePost | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<BlogManagePost | null>(null);
  const [decision, setDecision] = useState<BlogDecision | null>(null);
  const [detachTarget, setDetachTarget] = useState<{ post: BlogManagePost; category: boolean; tags: boolean } | null>(null);
  const [featuredTarget, setFeaturedTarget] = useState<{
    post: BlogManagePost;
    orderInput: string;
  } | null>(null);
  const [actionPending, setActionPending] = useState(false);

  useEffect(() => {
    Promise.all([blogManagementApi.adminListCategories(), blogManagementApi.adminListTags()])
      .then(([cats, tagList]) => {
        setCategories(cats);
        setTags(tagList);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (searchInput.trim() === searchQuery) return;
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(0);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput, searchQuery]);

  const filters = useMemo(() => ({
    q: searchQuery || undefined,
    status: statusFilter === "published" ? "PUBLISHED" : statusFilter === "draft" ? "DRAFT" : statusFilter === "unpublished" ? "UNPUBLISHED" : undefined,
    revisionStatus: statusFilter === "pending" ? "PENDING_REVIEW" : undefined,
    authorType: authorTypeFilter,
    categoryId: categoryFilter || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    sort: sortColumn,
    direction,
  } as const), [searchQuery, statusFilter, authorTypeFilter, categoryFilter, fromDate, toDate, sortColumn, direction]);

  const loadStats = useCallback(async () => {
    try {
      const value = await blogManagementApi.adminGetStats();
      setStats(value);
      setPendingCount?.(value.pendingReview);
    } catch {
      setStats(null);
    }
  }, [setPendingCount]);

  const loadData = useCallback(async () => {
    const request = ++requests.current.version;
    setLoading(true);
    setError(null);
    try {
      const data = await blogManagementApi.adminListPosts({ ...filters, page, size });
      if (request !== requests.current.version) return;
      setTotal(data.totalElements);
      if (page > 0 && page >= data.totalPages) {
        setPage(Math.max(0, data.totalPages - 1));
        return;
      }
      setPosts(data.content);
    } catch (err) {
      if (request !== requests.current.version) return;
      const info = extractBlogApiError(err);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      if (request === requests.current.version) setLoading(false);
    }
  }, [filters, page, size]);

  useEffect(() => {
    const timer = setTimeout(() => void loadStats(), 0);
    return () => clearTimeout(timer);
  }, [loadStats]);

  useEffect(() => {
    const listRequests = requests.current;
    const timer = setTimeout(() => void loadData(), 0);
    return () => {
      clearTimeout(timer);
      listRequests.version++;
    };
  }, [loadData]);

  const openPreview = async (post: BlogManagePost) => {
    const request = ++previewVersion.current;
    try {
      const detail = await blogManagementApi.adminGetPost(post.id);
      const linked = await blogApi.resolveLinkedEvents(detail.latestRevision.relatedEventIds);
      if (request !== previewVersion.current) return;
      setPreviewEventsMap(new Map(linked.map((event) => [event.id, event])));
      setPreviewPost(detail);
    } catch (err) {
      if (request !== previewVersion.current) return;
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    }
  };

  const handlePublish = async () => {
    if (!publishTarget) return;
    setActionPending(true);
    try {
      await blogManagementApi.adminPublish(publishTarget.id, {
        expectedRevisionId: publishTarget.latestRevision.id,
        expectedVersion: publishTarget.latestRevision.version,
      });
      toast.success(t("Đã xuất bản bài viết."));
      setPublishTarget(null);
      void loadData();
      void loadStats();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const handleUnpublish = async (reason: string) => {
    if (!unpublishTarget) return;
    setActionPending(true);
    try {
      await blogManagementApi.adminUnpublish(unpublishTarget.id, {
        expectedRevisionId: unpublishTarget.publishedRevisionId ?? undefined,
        expectedVersion: unpublishTarget.publishedRevision?.version ?? undefined,
        reason,
      });
      toast.success(t("Đã ngừng công khai bài viết."));
      setUnpublishTarget(null);
      void loadData();
      void loadStats();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const handleSaveFeatured = async (featured: boolean) => {
    if (!featuredTarget) return;
    setActionPending(true);
    try {
      const parsedOrder = featuredTarget.orderInput.trim()
        ? Number.parseInt(featuredTarget.orderInput, 10)
        : undefined;
      await blogManagementApi.adminSetFeatured(featuredTarget.post.id, {
        featured,
        featuredOrder:
          featured && typeof parsedOrder === "number" && !Number.isNaN(parsedOrder)
            ? Math.max(0, parsedOrder)
            : null,
      });
      toast.success(
        featured ? t("Đã đánh dấu bài viết nổi bật.") : t("Đã bỏ đánh dấu bài viết nổi bật."),
      );
      setFeaturedTarget(null);
      void loadData();
      void loadStats();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, BlogCategoryAdmin>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const formatNumber = new Intl.NumberFormat(i18n.language);
  const updatedDate = new Intl.DateTimeFormat(i18n.language, { day: "2-digit", month: "2-digit", year: "numeric" });
  const updatedTime = new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit" });
  const authorName = (post: BlogManagePost) => post.author?.name || (post.authorType === "ADMIN" ? "HaloTicket" : t("Ban tổ chức"));
  const formatTime = (value?: string | null) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? `${updatedDate.format(date)} ${updatedTime.format(date)}` : "—";
  };
  const sortBy = (column: typeof sortColumn) => {
    setDirection((current) => sortColumn === column ? (current === "asc" ? "desc" : "asc") : column === "title" ? "asc" : "desc");
    setSortColumn(column);
    setPage(0);
  };
  const resetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setFromDate("");
    setToDate("");
    setAuthorTypeFilter("");
    setCategoryFilter("");
    setStatusFilter("all");
    setPage(0);
  };

  const exportPosts = async () => {
    setExporting(true);
    try {
      const rows: (string | number)[][] = [[t("STT"), t("Tiêu đề bài viết"), t("Tác giả"), t("Danh mục"), t("Trạng thái"), t("Lượt đọc"), t("Cập nhật")]];
      const pageSize = 50;
      let exportPage = 0;
      for (;;) {
        const data = await blogManagementApi.adminListPosts({ ...filters, page: exportPage++, size: pageSize });
        for (const post of data.content) {
          const status = post.latestRevision.status === "PENDING_REVIEW" ? t("Chờ kiểm duyệt") : t(postStatusLabels[post.status]);
          rows.push([rows.length, post.latestRevision.title, authorName(post), categoryMap.get(post.latestRevision.categoryId ?? "")?.name ?? t("Khác"), status, post.viewCount, formatTime(post.updatedAt)]);
        }
        if (data.last || exportPage >= data.totalPages) break;
      }
      const xlsx = await import("xlsx");
      const book = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(rows), "Blog");
      xlsx.writeFile(book, "HaloTicket-Blog.xlsx");
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setExporting(false);
    }
  };
  const refreshTable = () => {
    void loadData();
    void loadStats();
  };
  const detachTerms = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detachTarget || actionPending || (!detachTarget.category && !detachTarget.tags)) return;
    const { post, category, tags: removeTags } = detachTarget;
    setActionPending(true);
    try {
      await blogManagementApi.adminDetachTerms(post.id, {
        expectedRevisionId: post.latestRevision.id,
        expectedVersion: post.latestRevision.version,
        category,
        tags: removeTags,
      });
      toast.success(t("Đã gỡ phân loại khỏi bài viết."));
      setDetachTarget(null);
      refreshTable();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
      if (info.isConflict) {
        setDetachTarget(null);
        refreshTable();
      }
    } finally {
      setActionPending(false);
    }
  };
  const dateFilterCount = (fromDate ? 1 : 0) + (toDate ? 1 : 0);
  const hasFilters = Boolean(searchQuery || fromDate || toDate || authorTypeFilter || categoryFilter || statusFilter !== "all");

  return (
    <div className="space-y-3">
      <section className="admin-blog-panel admin-blog-filter-panel space-y-2">
        <form
          className="admin-blog-post-filters"
          onSubmit={(event) => {
            event.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(0);
          }}
        >
          <label className="admin-blog-post-search relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)}
              aria-label={t("Tìm theo tiêu đề, nội dung...")} placeholder={t("Tìm theo tiêu đề, nội dung...")}
              className="admin-blog-control w-full !pl-9" />
          </label>
          <select aria-label={t("Lọc theo nguồn bài viết")} className="admin-blog-control min-w-0" value={authorTypeFilter}
            onChange={(event) => { setAuthorTypeFilter(event.target.value as BlogAuthorType | ""); setPage(0); }}>
            <option value="">{t("Nguồn: Tất cả")}</option>
            <option value="ADMIN">{t("Chính thức HaloTicket")}</option>
            <option value="ORGANIZER">{t("Ban tổ chức (BTC)")}</option>
          </select>
          <select aria-label={t("Lọc theo danh mục")} className="admin-blog-control min-w-0" value={categoryFilter}
            onChange={(event) => { setCategoryFilter(event.target.value); setPage(0); }}>
            <option value="">{t("Danh mục: Tất cả")}</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
            <option value={BLOG_OTHER_ID}>{t("Khác")}</option>
          </select>
          <div className="admin-blog-filter-actions flex flex-wrap gap-1.5">
            <AdminBlogFilterButton
              open={advancedFilters}
              activeCount={dateFilterCount}
              controlsId="admin-blog-extra-filters"
              onToggle={() => setAdvancedFilters((open) => !open)}
            />
            <button type="button" onClick={resetFilters} className="admin-blog-control admin-blog-button text-brand-primary">
              <RefreshCw size={15} aria-hidden="true" />{t("Đặt lại")}
            </button>
          </div>
          <AdminBlogDateRangePanel
            id="admin-blog-extra-filters"
            open={advancedFilters}
            fromDate={fromDate}
            toDate={toDate}
            label={t("Lọc theo ngày cập nhật")}
            onFromChange={(value) => { setFromDate(value); setPage(0); }}
            onToChange={(value) => { setToDate(value); setPage(0); }}
            onClear={() => { setFromDate(""); setToDate(""); setPage(0); }}
          />
        </form>

        <div role="group" aria-label={t("Lọc theo trạng thái")} className="flex flex-wrap gap-1.5 border-t app-border pt-2">
          {statusFilters.map(({ value, label, metric, tone }) => (
            <button key={value} type="button" aria-pressed={statusFilter === value}
              className={`admin-blog-pill ${tone}`} onClick={() => { setStatusFilter(value); setPage(0); }}>
              {t(label)}
              {stats && <span className="admin-blog-pill-count">{formatNumber.format(stats[metric])}</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="admin-blog-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <FileText className="size-5 text-brand-primary" aria-hidden="true" />{t("Danh sách bài viết")} ({formatNumber.format(total)})
          </h2>
          <div className="flex flex-wrap gap-2">
            <AdminBlogRefresh loading={loading} onRefresh={refreshTable} />
            <button type="button" onClick={() => void exportPosts()} disabled={loading || exporting || !total || !!error}
              className="admin-blog-control admin-blog-button">
              {exporting ? <Loader2 className="size-4 motion-safe:animate-spin" /> : <Download size={15} aria-hidden="true" />}
              {t("Xuất Excel")}
            </button>
          </div>
        </div>

        <div className="admin-blog-table-scroll" role="region" aria-label={t("Danh sách bài viết")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`admin-blog-table ${tableClassName}`} aria-busy={loading}>
            <AdminBlogColGroup widths={widths} />
            <thead>
              <tr>
                <th scope="col" className="w-10 text-center">
                  {t("STT")}
                  <AdminBlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
                </th>
                <AdminBlogSortHeader
                  direction={sortColumn === "title" ? direction : undefined}
                  onSort={() => sortBy("title")}
                  resizeHandle={<AdminBlogResizeHandle {...resizeHandleProps(1, t("Tiêu đề bài viết"))} />}
                >
                  {t("Tiêu đề bài viết")}
                </AdminBlogSortHeader>
                <th scope="col" className="min-w-24">
                  {t("Tác giả")}
                  <AdminBlogResizeHandle {...resizeHandleProps(2, t("Tác giả"))} />
                </th>
                <th scope="col">
                  {t("Danh mục")}
                  <AdminBlogResizeHandle {...resizeHandleProps(3, t("Danh mục"))} />
                </th>
                <th scope="col">
                  {t("Trạng thái")}
                  <AdminBlogResizeHandle {...resizeHandleProps(4, t("Trạng thái"))} />
                </th>
                <th scope="col" className="whitespace-nowrap text-right">
                  {t("Lượt đọc")}
                  <AdminBlogResizeHandle {...resizeHandleProps(5, t("Lượt đọc"))} />
                </th>
                <AdminBlogSortHeader
                  direction={sortColumn === "updated" ? direction : undefined}
                  onSort={() => sortBy("updated")}
                  resizeHandle={<AdminBlogResizeHandle {...resizeHandleProps(6, t("Cập nhật"))} />}
                >
                  {t("Cập nhật")}
                </AdminBlogSortHeader>
                <th scope="col" className="text-center">
                  {t("Thao tác")}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading || error || posts.length === 0 ? (
                <AdminBlogTableState columns={8} loading={loading} error={error}
                  title={t(hasFilters ? "Không có bài viết nào phù hợp" : "Chưa có bài viết nào")}>
                  {error ? (
                    <button type="button" onClick={refreshTable} className="admin-blog-control admin-blog-button">{t("Thử lại")}</button>
                  ) : !loading && !hasFilters && (
                    <Link to={PATHS.ADMIN_BLOG_POST_NEW} className="admin-blog-control admin-blog-button">
                      <Plus size={15} aria-hidden="true" />{t("Tạo bài viết đầu tiên")}
                    </Link>
                  )}
                </AdminBlogTableState>
              ) : posts.map((post, index) => {
                const rev = post.latestRevision;
                const actions = getAdminPostActions(post);
                const categoryName = categoryMap.get(rev.categoryId ?? "")?.name ?? t("Khác");
                const name = authorName(post);
                const hasSeparatePublished = !!post.publishedRevisionId && post.publishedRevisionId !== rev.id;
                const canDetach = Boolean(rev.categoryId || rev.tagIds.length || hasSeparatePublished);
                return (
                  <tr key={post.id} className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
                    <td className="text-center font-semibold tabular-nums">{page * size + index + 1}</td>
                    <td className="w-[29%] min-w-44 max-w-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="line-clamp-2 font-bold [overflow-wrap:anywhere]" title={rev.title}>{rev.title}</span>
                        {post.featured && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label={t("Nổi bật")} />}
                      </div>
                      {rev.status === "PENDING_REVIEW" && rev.featuredRequested && (
                        <div className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">{t("Yêu cầu nổi bật")}</div>
                      )}
                    </td>
                    <td className="max-w-32 break-words">{name}</td>
                    <td>
                      <span className="inline-flex max-w-40 items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">
                        <Tag size={13} className="shrink-0" aria-hidden="true" />
                        <span className="truncate" title={categoryName}>{categoryName}</span>
                      </span>
                    </td>
                    <td>
                      {rev.status === "PENDING_REVIEW" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          <Hourglass size={13} aria-hidden="true" />{t("Chờ kiểm duyệt")}
                        </span>
                      ) : <BlogStatusBadge postStatus={post.status} revisionStatus={rev.status} showIcon />}
                    </td>
                    <td className="text-right font-bold tabular-nums">{formatNumber.format(post.viewCount)}</td>
                    <td className="whitespace-nowrap text-xs">{formatTime(post.updatedAt)}</td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => void openPreview(post)} className="admin-blog-icon text-brand-primary" title={t("Xem trước")} aria-label={t("Xem trước")}>
                          <Eye size={16} aria-hidden="true" />
                        </button>
                        {actions.canEditOfficial && (
                          <Link to={PATHS.ADMIN_BLOG_POST_EDIT(post.id)} className="admin-blog-icon text-brand-primary" title={t("Sửa")} aria-label={t("Sửa")}>
                            <Edit3 size={16} aria-hidden="true" />
                          </Link>
                        )}
                        {(actions.canViewPublic || actions.canPublish || actions.canModerate || actions.canToggleFeatured || actions.canUnpublish || canDetach) && (
                          <AdminBlogRowMenu>
                              {actions.canViewPublic && <Link className="admin-blog-action" to={PATHS.BLOG_DETAIL(post.slug)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />{t("Xem trên trang công khai")}</Link>}
                              {actions.canPublish && <button type="button" className="admin-blog-action" onClick={() => setPublishTarget(post)}><Sparkles size={15} />{t(post.status === "UNPUBLISHED" ? "Khôi phục" : "Xuất bản")}</button>}
                              {actions.canModerate && (
                                <>
                                  <Link className="admin-blog-action" to={PATHS.ADMIN_BLOG_MODERATION_DETAIL(rev.id)}><CheckCircle2 size={15} aria-hidden="true" />{t("Kiểm duyệt")}</Link>
                                  <button type="button" className="admin-blog-action" onClick={() => setDecision({
                                    revisionId: rev.id, version: rev.version, title: rev.title, approve: true,
                                    featuredRequested: rev.featuredRequested,
                                  })}><CheckCircle2 size={15} aria-hidden="true" />{t("Duyệt nhanh")}</button>
                                  <button type="button" className="admin-blog-action text-rose-600 dark:text-rose-300" onClick={() => setDecision({
                                    revisionId: rev.id, version: rev.version, title: rev.title, approve: false,
                                  })}><XCircle size={15} aria-hidden="true" />{t("Từ chối")}</button>
                                </>
                              )}
                              {actions.canToggleFeatured && <button type="button" className="admin-blog-action" onClick={() => setFeaturedTarget({ post, orderInput: post.featuredOrder == null ? "" : String(post.featuredOrder) })}><Star size={15} />{t("Nổi bật")}</button>}
                              {canDetach && (
                                <button type="button" className="admin-blog-action" onClick={() => setDetachTarget({
                                  post, category: Boolean(rev.categoryId), tags: rev.tagIds.length > 0,
                                })}><Tag size={15} aria-hidden="true" />{t("Gỡ phân loại")}</button>
                              )}
                              {actions.canUnpublish && <button type="button" className="admin-blog-action text-rose-600 dark:text-rose-300" onClick={() => setUnpublishTarget(post)}><EyeOff size={15} />{t("Ngừng công khai bài viết")}</button>}
                          </AdminBlogRowMenu>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && !error && <AdminBlogPagination page={page} size={size} total={total} onPage={setPage} itemsLabel={t("bài viết")}
          onSize={(value) => { setSize(value); setPage(0); }} />}
      </section>

      {decision && <AdminBlogModerationDecision decision={decision} onClose={() => setDecision(null)} onRefresh={refreshTable} />}

      {detachTarget && (
        <AdminModal title={t("Gỡ phân loại")} subtitle={detachTarget.post.latestRevision.title} pending={actionPending}
          onClose={() => setDetachTarget(null)}>
          <form className="space-y-4 text-sm" onSubmit={(event) => void detachTerms(event)}>
            <p className="app-text-muted">{t("Áp dụng cho bản mới nhất và bản đã xuất bản của bài. Mục trống sẽ hiển thị Khác.")}</p>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={detachTarget.category} disabled={actionPending}
                  onChange={(event) => setDetachTarget({ ...detachTarget, category: event.target.checked })} />{t("Gỡ danh mục")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={detachTarget.tags} disabled={actionPending}
                  onChange={(event) => setDetachTarget({ ...detachTarget, tags: event.target.checked })} />{t("Gỡ tất cả thẻ")}
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={actionPending} className="admin-blog-control admin-blog-button" onClick={() => setDetachTarget(null)}>{t("Hủy")}</button>
              <button type="submit" disabled={actionPending || (!detachTarget.category && !detachTarget.tags)}
                className="admin-blog-control admin-blog-button admin-blog-selected">{t("Xác nhận gỡ")}</button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Preview Modal */}
      {previewPost && (
        <BlogPreviewModal
          open
          onClose={() => setPreviewPost(null)}
          title={previewPost.latestRevision.title}
          excerpt={previewPost.latestRevision.excerpt}
          content={previewPost.latestRevision.content}
          authorType={previewPost.authorType}
          authorName={authorName(previewPost)}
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
          eventsById={previewEventsMap}
        />
      )}

      {/* Xác nhận xuất bản / khôi phục */}
      {publishTarget && (
        <AdminConfirmModal
          title={
            publishTarget.status === "UNPUBLISHED"
              ? t("Khôi phục công khai bài viết?")
              : t("Xuất bản bài viết chính thức?")
          }
          subtitle={publishTarget.latestRevision.title}
          confirmText={publishTarget.status === "UNPUBLISHED" ? t("Khôi phục") : t("Xuất bản")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={actionPending}
          onClose={() => setPublishTarget(null)}
          onConfirm={() => void handlePublish()}
        />
      )}

      {/* Hộp thoại ngừng công khai kèm lý do bắt buộc */}
      {unpublishTarget && (
        <BlogRejectionDialog
          title={t("Ngừng công khai bài viết")}
          subtitle={unpublishTarget.latestRevision.title}
          confirmText={t("Xác nhận ngừng công khai")}
          pending={actionPending}
          onClose={() => setUnpublishTarget(null)}
          onConfirm={(reason) => void handleUnpublish(reason)}
        />
      )}

      {/* Hộp thoại cấu hình bài viết nổi bật */}
      {featuredTarget && (
        <AdminConfirmModal
          title={t("Cấu hình bài viết nổi bật")}
          subtitle={featuredTarget.post.latestRevision.title}
          confirmText={t("Lưu nổi bật")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={actionPending}
          onClose={() => setFeaturedTarget(null)}
          onConfirm={() => void handleSaveFeatured(true)}
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="blog-featured-order" className="text-xs font-bold app-text-main">
                {t("Thứ tự ưu tiên (số nhỏ hiển thị trước, để trống để xếp cuối)")}
              </label>
              <input
                id="blog-featured-order"
                type="number"
                min={0}
                value={featuredTarget.orderInput}
                onChange={(e) =>
                  setFeaturedTarget({ ...featuredTarget, orderInput: e.target.value })
                }
                className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-sm app-text-main focus:border-brand-primary focus:outline-none"
              />
            </div>

            {featuredTarget.post.featured && (
              <button
                type="button"
                disabled={actionPending}
                onClick={() => void handleSaveFeatured(false)}
                className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                {t("Bỏ đánh dấu nổi bật khỏi khu vực Featured")}
              </button>
            )}
          </div>
        </AdminConfirmModal>
      )}
    </div>
  );
};

export default AdminBlogPostsPage;
