import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowUpDown,
  CheckCircle2,
  Hourglass,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { BLOG_OTHER_ID } from "@/types/blog";
import type { BlogCategoryAdmin, BlogModerationItem } from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { formatBlogDate } from "@/utils/blogRichText";
import { mapBlogErrorMessage } from "@/utils/blogManagement";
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
import { AdminBlogModerationDecision, type BlogDecision } from "./AdminBlogModerationDecision";

/**
 * Trang hàng đợi kiểm duyệt bài viết Blog phía Admin (`/admin/blog/moderation`).
 * Mặc định sắp xếp yêu cầu chờ lâu nhất trước (`direction=asc`).
 */
export const AdminBlogModerationQueuePage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const setPendingCount = useOutletContext<((count: number) => void) | undefined>();

  const [items, setItems] = useState<BlogModerationItem[]>([]);
  const [categories, setCategories] = useState<BlogCategoryAdmin[]>([]);
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [q, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [requestType, setRequestType] = useState<BlogModerationItem["requestType"] | "">("");
  const [advancedFilters, setAdvancedFilters] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [decision, setDecision] = useState<BlogDecision | null>(null);
  const hasFilters = Boolean(q || categoryId || requestType || fromDate || toDate);
  const dateFilterCount = (fromDate ? 1 : 0) + (toDate ? 1 : 0);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    7,
    [52, 180, 120, 115, 115, 120, 140],
  );
  const requests = useRef({ version: 0 });
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit" }), [i18n.language]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    blogManagementApi
      .adminListCategories()
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (q === searchInput.trim()) return;
    const timer = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(0);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput, q]);

  const loadQueue = useCallback(async () => {
    const request = ++requests.current.version;
    setLoading(true);
    setError(null);
    try {
      const data = await blogManagementApi.adminModerationQueue({
        direction, page, size, q: q || undefined,
        categoryId: categoryId || undefined, requestType: requestType || undefined,
        fromDate: fromDate || undefined, toDate: toDate || undefined,
      });
      if (request !== requests.current.version) return;
      setTotal(data.totalElements);
      if (!hasFilters) {
        setPendingCount?.(data.totalElements);
      } else if (setPendingCount) {
        void blogManagementApi.adminGetStats().then(({ pendingReview }) => {
          if (request === requests.current.version) setPendingCount(pendingReview);
        }).catch(() => {});
      }
      if (page > 0 && page >= data.totalPages) {
        setPage(Math.max(0, data.totalPages - 1));
        return;
      }
      setItems(data.content);
    } catch (err) {
      if (request !== requests.current.version) return;
      const info = extractBlogApiError(err);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      if (request === requests.current.version) setLoading(false);
    }
  }, [categoryId, direction, fromDate, hasFilters, page, q, requestType, size, setPendingCount, toDate]);

  useEffect(() => {
    const queueRequests = requests.current;
    const timer = setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => {
      clearTimeout(timer);
      queueRequests.version++;
    };
  }, [loadQueue]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  return (
    <div className="space-y-3">
      <form className="blog-management-panel blog-management-filter-panel blog-management-post-filters" onSubmit={(event) => {
        event.preventDefault();
        setQuery(searchInput.trim());
        setPage(0);
      }}>
        <label className="blog-management-post-search relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
          <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)}
            className="blog-management-control w-full !pl-9" aria-label={t("Tìm theo tiêu đề, nội dung...")}
            placeholder={t("Tìm theo tiêu đề, nội dung...")} />
        </label>
        <select aria-label={t("Lọc theo danh mục")} className="blog-management-control min-w-0" value={categoryId}
          onChange={(event) => { setCategoryId(event.target.value); setPage(0); }}>
          <option value="">{t("Danh mục: Tất cả")}</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          <option value={BLOG_OTHER_ID}>{t("Khác")}</option>
        </select>
        <select aria-label={t("Loại yêu cầu")} className="blog-management-control min-w-0" value={requestType}
          onChange={(event) => { setRequestType(event.target.value as typeof requestType); setPage(0); }}>
          <option value="">{t("Tất cả loại yêu cầu")}</option>
          <option value="NEW_POST">{t("Bài viết mới")}</option>
          <option value="EDIT">{t("Bản chỉnh sửa")}</option>
        </select>
        <div className="blog-management-filter-actions flex flex-wrap gap-1.5">
          <BlogFilterButton
            open={advancedFilters}
            activeCount={dateFilterCount}
            controlsId="blog-management-moderation-extra-filters"
            onToggle={() => setAdvancedFilters((open) => !open)}
          />
          <button type="button" className="blog-management-control blog-management-button text-brand-primary"
            onClick={() => { setSearchInput(""); setQuery(""); setCategoryId(""); setRequestType(""); setFromDate(""); setToDate(""); setDirection("asc"); setPage(0); }}>
            <RotateCcw size={15} aria-hidden="true" />{t("Đặt lại")}
          </button>
        </div>
        <BlogDateRangePanel
          id="blog-management-moderation-extra-filters"
          open={advancedFilters}
          fromDate={fromDate}
          toDate={toDate}
          label={t("Lọc theo ngày gửi duyệt")}
          onFromChange={(value) => { setFromDate(value); setPage(0); }}
          onToChange={(value) => { setToDate(value); setPage(0); }}
          onClear={() => { setFromDate(""); setToDate(""); setPage(0); }}
        />
      </form>
      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <Hourglass className="size-5 text-brand-primary" aria-hidden="true" />{t("Danh sách chờ kiểm duyệt")} ({total})
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDirection((prev) => (prev === "asc" ? "desc" : "asc"));
                setPage(0);
              }}
              className="blog-management-control blog-management-button"
            >
              <ArrowUpDown size={15} className="text-brand-primary" aria-hidden="true" />
              {t(direction === "asc" ? "Chờ lâu nhất trước" : "Mới gửi trước")}
            </button>
            <BlogRefresh loading={loading} onRefresh={() => void loadQueue()} />
          </div>
        </div>

        <div className="blog-management-table-scroll" role="region" aria-label={t("Chờ kiểm duyệt")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`blog-management-table ${tableClassName}`} aria-busy={loading}>
            <BlogColGroup widths={widths} />
            <thead>
              <tr>
                <th scope="col" className="w-10 text-center">
                  {t("STT")}
                  <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
                </th>
                <th scope="col">
                  {t("Bài viết")}
                  <BlogResizeHandle {...resizeHandleProps(1, t("Bài viết"))} />
                </th>
                <th scope="col">
                  {t("Ban tổ chức")}
                  <BlogResizeHandle {...resizeHandleProps(2, t("Ban tổ chức"))} />
                </th>
                <th scope="col">
                  {t("Gửi lúc")}
                  <BlogResizeHandle {...resizeHandleProps(3, t("Gửi lúc"))} />
                </th>
                <th scope="col">
                  {t("Loại yêu cầu")}
                  <BlogResizeHandle {...resizeHandleProps(4, t("Loại yêu cầu"))} />
                </th>
                <th scope="col">
                  {t("Trạng thái")}
                  <BlogResizeHandle {...resizeHandleProps(5, t("Trạng thái"))} />
                </th>
                <th scope="col" className="text-right">
                  {t("Thao tác")}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading || error || items.length === 0 ? (
                <BlogTableState columns={7} loading={loading} error={error}
                  title={t(hasFilters ? "Không có bài viết nào phù hợp" : "Không có bài viết nào đang chờ kiểm duyệt")}>
                  {error ? (
                    <button type="button" onClick={() => void loadQueue()} className="blog-management-control blog-management-button">{t("Thử lại")}</button>
                  ) : !loading && !hasFilters && (
                    <p className="text-xs app-text-muted">{t("Tất cả yêu cầu kiểm duyệt từ Ban tổ chức đã được xử lý.")}</p>
                  )}
                </BlogTableState>
              ) : items.map((item, index) => {
                const submittedAt = new Date(item.submittedAt);
                return (
                  <tr key={item.revisionId} data-blog-data-row="" className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
                    <td className="text-center font-semibold tabular-nums">{page * size + index + 1}</td>
                    <td className="w-[29%]">
                      <div className="font-bold [overflow-wrap:anywhere]">{item.title}</div>
                      <div className="mt-0.5 break-all text-xs app-text-muted">/{item.slug} &middot; v{item.versionNumber}</div>
                      <div className="mt-1 text-xs app-text-muted">{categoryMap.get(item.categoryId ?? "") ?? t("Khác")}</div>
                      {item.featuredRequested && (
                        <div className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">{t("Yêu cầu nổi bật")}</div>
                      )}
                    </td>
                    <td className="max-w-40 [overflow-wrap:anywhere]">{item.organizerName || t("Ban tổ chức")}</td>
                    <td className="whitespace-nowrap text-xs app-text-muted">
                      {formatBlogDate(item.submittedAt)}
                      {!Number.isNaN(submittedAt.getTime()) && <div>{timeFormat.format(submittedAt)}</div>}
                    </td>
                    <td className="whitespace-nowrap">
                      <span data-blog-tone="info" className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.requestType === "EDIT"
                        ? "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                        : "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"}`}>
                        {item.requestType === "EDIT" ? t("Bản chỉnh sửa") : t("Bài viết mới")}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span data-blog-tone="warning" className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        {t("Chờ kiểm duyệt")}
                      </span>
                    </td>
                    <td><div className="flex justify-end gap-1.5">
                      <Link
                        to={PATHS.ADMIN_BLOG_MODERATION_DETAIL(item.revisionId)}
                        className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-primary px-2.5 text-xs font-bold text-white hover:bg-[var(--color-brand-hover)]"
                      >
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        {t("Kiểm duyệt")}
                      </Link>
                      <BlogRowMenu>
                        <button type="button" className="blog-management-action" onClick={() => setDecision({
                          revisionId: item.revisionId, version: item.version, title: item.title, approve: true,
                          featuredRequested: item.featuredRequested,
                        })}>
                          <CheckCircle2 size={15} aria-hidden="true" />{t("Duyệt nhanh")}
                        </button>
                        <button type="button" className="blog-management-action text-rose-600 dark:text-rose-300" onClick={() => setDecision({
                          revisionId: item.revisionId, version: item.version, title: item.title, approve: false,
                        })}>
                          <XCircle size={15} aria-hidden="true" />{t("Từ chối")}
                        </button>
                      </BlogRowMenu>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && !error && <BlogPagination page={page} size={size} total={total} itemsLabel={t("bài viết")}
          onPage={setPage} onSize={(value) => { setSize(value); setPage(0); }} />}
      </section>
      {decision && (
        <AdminBlogModerationDecision decision={decision} onClose={() => setDecision(null)} onRefresh={() => void loadQueue()} />
      )}
    </div>
  );
};

export default AdminBlogModerationQueuePage;
