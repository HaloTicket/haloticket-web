import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowUpDown,
  CheckCircle2,
  Hourglass,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { BLOG_OTHER_ID } from "@/types/blog";
import type { BlogCategoryAdmin, BlogModerationItem, BlogRiskFilters } from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { formatBlogDate } from "@/utils/blogRichText";
import { mapBlogErrorMessage } from "@/utils/blogManagement";
import {
  BlogFilterSearch,
  BlogFilterPanel,
  BlogFilterSelect,
  BlogColGroup,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogRowMenu,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { BlogRiskCell, BlogRiskLevelFilter, BlogRiskStatusFilter } from "./BlogRiskControls";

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
  const [sort, setSort] = useState<"risk">();
  const [riskLevel, setRiskLevel] = useState<BlogRiskFilters["riskLevel"]>();
  const [riskStatus, setRiskStatus] = useState<BlogRiskFilters["riskStatus"]>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const [total, setTotal] = useState(0);
  const [q, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [requestType, setRequestType] = useState<BlogModerationItem["requestType"] | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const hasFilters = Boolean(q || categoryId || requestType || fromDate || toDate || riskLevel || riskStatus);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    8,
    [52, 180, 120, 115, 115, 128, 120, 140],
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

  const loadQueue = useCallback(async () => {
    const request = ++requests.current.version;
    setLoading(true);
    setError(null);
    try {
      const data = await blogManagementApi.adminModerationQueue({
        sort, direction, riskLevel, riskStatus, page, size, q: q || undefined,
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
  }, [categoryId, direction, fromDate, hasFilters, page, q, requestType, riskLevel, riskStatus, sort, size, setPendingCount, toDate]);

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
      <BlogFilterPanel
        dateLabel={t("Ngày gửi duyệt")}
        advancedFilters={{ riskLevel: <BlogRiskLevelFilter />, riskStatus: <BlogRiskStatusFilter /> }}
        onApply={(filters) => {
          setQuery(String(filters.get("keyword") ?? "").trim());
          setCategoryId(String(filters.get("category") ?? ""));
          setRequestType(String(filters.get("requestType") ?? "") as typeof requestType);
          setFromDate(String(filters.get("fromDate") ?? ""));
          setToDate(String(filters.get("toDate") ?? ""));
          setRiskLevel((filters.get("riskLevel") || undefined) as typeof riskLevel);
          setRiskStatus((filters.get("riskStatus") || undefined) as typeof riskStatus);
          setPage(0);
        }}
        onClear={() => {
          setQuery("");
          setCategoryId("");
          setRequestType("");
          setFromDate("");
          setToDate("");
          setRiskLevel(undefined);
          setRiskStatus(undefined);
          setSort(undefined);
          setDirection("asc");
          setPage(0);
        }}
      >
        <BlogFilterSearch label={t("Tìm theo tiêu đề, nội dung...")} />
        <BlogFilterSelect label={t("Danh mục")} aria-label={t("Lọc theo danh mục")} name="category">
          <option value="">{t("Tất cả")}</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          <option value={BLOG_OTHER_ID}>{t("Khác")}</option>
        </BlogFilterSelect>
        <BlogFilterSelect label={t("Loại yêu cầu")} name="requestType">
          <option value="">{t("Tất cả")}</option>
          <option value="NEW_POST">{t("Bài viết mới")}</option>
          <option value="EDIT">{t("Bản chỉnh sửa")}</option>
        </BlogFilterSelect>
      </BlogFilterPanel>
      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <Hourglass className="size-5 text-brand-primary" aria-hidden="true" />{t("Danh sách chờ kiểm duyệt")} ({total})
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDirection(sort || direction === "desc" ? "asc" : "desc");
                setSort(undefined);
                setPage(0);
              }}
              className="blog-management-control blog-management-button"
            >
              <ArrowUpDown size={15} className="text-brand-primary" aria-hidden="true" />
              {t(sort || direction === "asc" ? "Chờ lâu nhất trước" : "Mới gửi trước")}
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
                <BlogSortHeader
                  direction={sort === "risk" ? direction : undefined}
                  onSort={() => {
                    setDirection(sort === "risk" && direction === "desc" ? "asc" : "desc");
                    setSort("risk");
                    setPage(0);
                  }}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(5, t("blog.risk.column"))} />}
                >
                  {t("blog.risk.column")}
                </BlogSortHeader>
                <th scope="col">
                  {t("Trạng thái")}
                  <BlogResizeHandle {...resizeHandleProps(6, t("Trạng thái"))} />
                </th>
                <th scope="col" className="text-right">
                  {t("Thao tác")}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading || error || items.length === 0 ? (
                <BlogTableState columns={8} loading={loading} error={error}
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
                    <td><BlogRiskCell risk={item.risk} /></td>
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
                        <Link to={PATHS.ADMIN_BLOG_MODERATION_DETAIL(item.revisionId)} className="blog-management-action">
                          <CheckCircle2 size={15} aria-hidden="true" />{t("Duyệt bài viết")}
                        </Link>
                        <Link to={PATHS.ADMIN_BLOG_MODERATION_DETAIL(item.revisionId)} className="blog-management-action text-rose-600 dark:text-rose-300">
                          <XCircle size={15} aria-hidden="true" />{t("Từ chối")}
                        </Link>
                      </BlogRowMenu>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && !error && <BlogPagination compact page={page} size={size} total={total} itemsLabel={t("bài viết")}
          onPage={setPage} onSize={(value) => { setSize(value); setPage(0); }} />}
      </section>
    </div>
  );
};

export default AdminBlogModerationQueuePage;
