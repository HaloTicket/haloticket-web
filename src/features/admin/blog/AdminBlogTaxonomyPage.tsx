import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, CheckCircle2, Edit3, Plus, Power, RotateCcw, Search, Tag, Trash2 } from "lucide-react";
import type { BlogCategoryAdmin, BlogTerm } from "@/types/blog";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { mapBlogErrorMessage } from "@/utils/blogManagement";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";

import {
  BlogColGroup,
  BlogDateRangePanel,
  BlogFilterButton,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { matchesDateRange } from "@/utils/blogManagement";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";

type TaxonomyTab = "categories" | "tags";

/** Trang quản lý Danh mục và Thẻ (Tags) Blog phía Admin (`/admin/blog/taxonomy`). */
export const AdminBlogTaxonomyPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<TaxonomyTab>("categories");
  const [categories, setCategories] = useState<BlogCategoryAdmin[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<"all" | "active" | "hidden">("all");
  const [advancedFilters, setAdvancedFilters] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const dateFilterCount = (fromDate ? 1 : 0) + (toDate ? 1 : 0);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps, resetWidths } = useResizableColumns(
    tab === "categories" ? 8 : 5,
    tab === "categories" ? [52, 140, 110, 96, 115, 105, 130, 130] : [52, 160, 140, 140, 100],
  );
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState<"order" | "name" | "count">("order");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);

  // Form danh mục
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catOrder, setCatOrder] = useState("");
  const [catActive, setCatActive] = useState(true);

  // Form tag
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [tagName, setTagName] = useState("");
  const [tagSlug, setTagSlug] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: TaxonomyTab;
    id: string;
    name: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [cats, tagList] = await Promise.all([
        blogManagementApi.adminListCategories(),
        blogManagementApi.adminListTags(),
      ]);
      setCategories(cats);
      setTags(tagList);
    } catch (err) {
      const info = extractBlogApiError(err);
      setLoadError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName("");
    setCatSlug("");
    setCatDesc("");
    setCatOrder("");
    setCatActive(true);
  };

  const resetTagForm = () => {
    setEditingTagId(null);
    setTagName("");
    setTagSlug("");
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: catName.trim(),
        slug: catSlug.trim() || undefined,
        description: catDesc.trim(),
        displayOrder: catOrder.trim() ? Number.parseInt(catOrder, 10) : undefined,
        active: catActive,
      };
      if (editingCatId) {
        await blogManagementApi.adminUpdateCategory(editingCatId, payload);
        toast.success(t("Đã cập nhật danh mục Blog."));
      } else {
        await blogManagementApi.adminCreateCategory(payload);
        toast.success(t("Đã tạo danh mục Blog mới."));
      }
      resetCatForm();
      setFormOpen(false);
      void loadAll();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    setSaving(true);
    try {
      const payload = { name: tagName.trim(), slug: tagSlug.trim() || undefined };
      if (editingTagId) {
        await blogManagementApi.adminUpdateTag(editingTagId, payload);
        toast.success(t("Đã cập nhật thẻ Blog."));
      } else {
        await blogManagementApi.adminCreateTag(payload);
        toast.success(t("Đã tạo thẻ Blog mới."));
      }
      resetTagForm();
      setFormOpen(false);
      void loadAll();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.kind === "categories") {
        await blogManagementApi.adminDeleteCategory(deleteTarget.id);
        toast.success(t("Đã xóa danh mục Blog."));
      } else {
        await blogManagementApi.adminDeleteTag(deleteTarget.id);
        toast.success(t("Đã xóa thẻ Blog."));
      }
      setDeleteTarget(null);
      void loadAll();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setSaving(false);
    }
  };

  const moveCategory = async (id: string, movement: "up" | "down") => {
    setSaving(true);
    try {
      setCategories(await blogManagementApi.adminMoveCategory(id, movement));
      setSort("order");
      setDirection("asc");
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setSaving(false);
    }
  };

  const categoryVisibility = [
    { value: "all", label: "Tất cả", tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200" },
    { value: "active", label: "Đang bật", tone: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200" },
    { value: "hidden", label: "Đã tắt", tone: "bg-slate-100 app-text-main dark:bg-zinc-800" },
  ] as const;
  const activeCount = categories.filter(({ active }) => active).length;
  const visibilityCounts = { all: categories.length, active: activeCount, hidden: categories.length - activeCount };
  const dateTime = new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "short" });
  const toggleSort = (column: typeof sort) => {
    setSort(column);
    setDirection(sort === column && direction === "asc" ? "desc" : "asc");
    setPage(0);
  };
  const compareNames = (first: BlogTerm, second: BlogTerm) => first.name.localeCompare(second.name, i18n.language);
  const multiplier = direction === "asc" ? 1 : -1;
  const query = search.trim().toLocaleLowerCase(i18n.language);
  const matches = ({ name, slug }: BlogTerm) =>
    name.toLocaleLowerCase(i18n.language).includes(query) || slug.toLocaleLowerCase(i18n.language).includes(query);
  const filteredCategories = categories.filter((category) =>
    matches(category) &&
    (visibility === "all" || category.active === (visibility === "active")) &&
    matchesDateRange(category.updatedAt, fromDate, toDate)
  ).sort((first, second) => {
    const comparison = sort === "count" ? (first.postCount ?? -1) - (second.postCount ?? -1)
      : sort === "name" ? compareNames(first, second) : first.displayOrder - second.displayOrder;
    return multiplier * comparison || compareNames(first, second);
  });
  const filteredTags = tags
    .filter((tag) => matches(tag) && matchesDateRange(tag.updatedAt, fromDate, toDate))
    .sort((first, second) => multiplier * compareNames(first, second));
  const filteredItems = tab === "categories" ? filteredCategories : filteredTags;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filteredItems.length / size) - 1));
  const displayedCategories = filteredCategories.slice(currentPage * size, (currentPage + 1) * size);
  const displayedTags = filteredTags.slice(currentPage * size, (currentPage + 1) * size);

  return (
    <div className="space-y-3">
      <div className="blog-management-panel blog-management-filter-panel flex flex-wrap items-center gap-1.5">
        <div role="group" aria-label={t("Danh mục & Thẻ")} className="flex gap-1.5">
          {(["categories", "tags"] as const).map((value) => {
            const active = value === tab;
            return (
              <button key={value} type="button" aria-pressed={active} disabled={saving}
                className={`blog-management-control blog-management-button ${active ? "blog-management-selected" : "app-text-main hover:text-brand-primary"}`}
                onClick={() => {
                  setTab(value);
                  setSearch("");
                  setFromDate("");
                  setToDate("");
                  resetWidths();
                  setSort(value === "categories" ? "order" : "name");
                  setDirection("asc");
                  setPage(0);
                  setFormOpen(false);
                }}>
                {value === "tags" && <Tag size={16} aria-hidden="true" />}
                {t(value === "categories" ? "Danh mục" : "Thẻ")}
              </button>
            );
          })}
        </div>

        <label className="relative min-w-36 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }}
            aria-label={t(tab === "categories" ? "Tìm danh mục..." : "Tìm thẻ...")}
            placeholder={t(tab === "categories" ? "Tìm danh mục..." : "Tìm thẻ...")} className="blog-management-control w-full !pl-9" />
        </label>

        {tab === "categories" && (
          <div role="group" aria-label={t("Trạng thái")} className="flex flex-wrap gap-1.5">
            {categoryVisibility.map(({ value, label, tone }) => (
              <button key={value} type="button" aria-pressed={visibility === value} className={`blog-management-pill ${tone}`}
                onClick={() => { setVisibility(value); setPage(0); }}>
                {t(label)}
                {!loading && <span className="blog-management-pill-count">{visibilityCounts[value]}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="ml-auto flex flex-wrap gap-1.5">
          <BlogFilterButton
            open={advancedFilters}
            activeCount={dateFilterCount}
            controlsId="blog-management-taxonomy-extra-filters"
            onToggle={() => setAdvancedFilters((open) => !open)}
          />
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setVisibility("all");
              setFromDate("");
              setToDate("");
              setPage(0);
            }}
            className="blog-management-control blog-management-button text-brand-primary"
          >
            <RotateCcw size={15} aria-hidden="true" />{t("Đặt lại")}
          </button>
          <button type="button" aria-haspopup="dialog" disabled={saving}
            onClick={() => {
              if (tab === "categories") resetCatForm();
              else resetTagForm();
              setFormOpen(true);
            }}
            className="blog-management-control blog-management-button blog-management-selected hover:bg-[var(--color-brand-hover)]">
            <Plus size={16} aria-hidden="true" />{t(tab === "categories" ? "Thêm danh mục" : "Thêm thẻ")}
          </button>
        </div>

        <div className="basis-full" hidden={!advancedFilters}>
          <BlogDateRangePanel
            id="blog-management-taxonomy-extra-filters"
            open={advancedFilters}
            fromDate={fromDate}
            toDate={toDate}
            label={t("Lọc theo ngày cập nhật")}
            onFromChange={(value) => { setFromDate(value); setPage(0); }}
            onToChange={(value) => { setToDate(value); setPage(0); }}
            onClear={() => { setFromDate(""); setToDate(""); setPage(0); }}
          />
        </div>
      </div>

      {formOpen && (
        <AdminModal
          title={t(tab === "categories"
            ? (editingCatId ? "Chỉnh sửa danh mục" : "Thêm danh mục mới")
            : (editingTagId ? "Chỉnh sửa thẻ" : "Thêm thẻ mới"))}
          pending={saving}
          onClose={() => setFormOpen(false)}
        >
          {tab === "categories" ? (
            <form
              onSubmit={(e) => void handleSaveCategory(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label htmlFor="blog-catName" className="text-xs font-semibold app-text-main">
                  {t("Tên danh mục")} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  id="blog-catName"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="blog-catSlug" className="text-xs font-semibold app-text-main">{t("Slug (tùy chọn)")}</label>
                <input
                  type="text"
                  id="blog-catSlug"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder={t("Tự sinh từ tên nếu để trống")}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="blog-catDesc" className="text-xs font-semibold app-text-main">{t("Mô tả")}</label>
                <textarea
                  rows={2}
                  id="blog-catDesc"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="blog-catOrder" className="text-xs font-semibold app-text-main">{t("Thứ tự")}</label>
                  <input
                    type="number"
                    id="blog-catOrder"
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 text-xs font-semibold app-text-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catActive}
                    onChange={(e) => setCatActive(e.target.checked)}
                  />
                  <span>{t("Hiển thị")}</span>
                </label>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{editingCatId ? t("Cập nhật") : t("Tạo danh mục")}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => { resetCatForm(); setFormOpen(false); }}
                  className="rounded-xl border app-border px-3 py-2 text-xs font-semibold app-text-muted cursor-pointer"
                >
                  {t("Hủy")}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={(e) => void handleSaveTag(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label htmlFor="blog-tagName" className="text-xs font-semibold app-text-main">
                  {t("Tên thẻ")} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  id="blog-tagName"
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="blog-tagSlug" className="text-xs font-semibold app-text-main">{t("Slug (tùy chọn)")}</label>
                <input
                  type="text"
                  id="blog-tagSlug"
                  value={tagSlug}
                  onChange={(e) => setTagSlug(e.target.value)}
                  placeholder={t("Tự sinh từ tên nếu để trống")}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{editingTagId ? t("Cập nhật") : t("Tạo thẻ")}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => { resetTagForm(); setFormOpen(false); }}
                  className="rounded-xl border app-border px-3 py-2 text-xs font-semibold app-text-muted cursor-pointer"
                >
                  {t("Hủy")}
                </button>
              </div>
            </form>
          )}
        </AdminModal>
      )}

      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <Tag className="size-5 text-brand-primary" aria-hidden="true" />
            {t(tab === "categories" ? "Danh sách danh mục" : "Danh sách thẻ")} ({filteredItems.length})
          </h2>
          <BlogRefresh loading={loading} disabled={saving} onRefresh={() => void loadAll()} />
        </div>
        <div className="blog-management-table-scroll" role="region" aria-label={t(tab === "categories" ? "Danh mục" : "Thẻ")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`blog-management-table ${tableClassName}`} aria-busy={loading}>
            <BlogColGroup widths={widths} />
            <thead>
              <tr>
                <th scope="col">
                  {t("STT")}
                  <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
                </th>
                <BlogSortHeader
                  direction={sort === "name" ? direction : undefined}
                  onSort={() => toggleSort("name")}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(1, tab === "categories" ? t("Tên danh mục") : t("Tên thẻ"))} />}
                >
                  {tab === "categories" ? t("Tên danh mục") : t("Tên thẻ")}
                </BlogSortHeader>
                <th scope="col">
                  Slug
                  <BlogResizeHandle {...resizeHandleProps(2, "Slug")} />
                </th>
                {tab === "categories" ? (
                  <>
                    <BlogSortHeader
                      className="text-center"
                      direction={sort === "count" ? direction : undefined}
                      onSort={() => toggleSort("count")}
                      resizeHandle={<BlogResizeHandle {...resizeHandleProps(3, t("Số bài viết"))} />}
                    >
                      {t("Số bài viết")}
                    </BlogSortHeader>
                    <BlogSortHeader
                      className="text-center"
                      direction={sort === "order" ? direction : undefined}
                      onSort={() => toggleSort("order")}
                      resizeHandle={<BlogResizeHandle {...resizeHandleProps(4, t("Thứ tự hiển thị"))} />}
                    >
                      {t("Thứ tự hiển thị")}
                    </BlogSortHeader>
                    <th scope="col">
                      {t("Trạng thái")}
                      <BlogResizeHandle {...resizeHandleProps(5, t("Trạng thái"))} />
                    </th>
                    <th scope="col" className="whitespace-nowrap">
                      {t("Cập nhật lần cuối")}
                      <BlogResizeHandle {...resizeHandleProps(6, t("Cập nhật lần cuối"))} />
                    </th>
                    <th scope="col" className="text-right">
                      {t("Thao tác")}
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="whitespace-nowrap">
                      {t("Cập nhật lần cuối")}
                      <BlogResizeHandle {...resizeHandleProps(3, t("Cập nhật lần cuối"))} />
                    </th>
                    <th scope="col" className="text-right">
                      {t("Thao tác")}
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {loading || loadError || filteredItems.length === 0 ? (
                <BlogTableState columns={tab === "categories" ? 8 : 5} loading={loading} error={loadError}
                  title={t(query || fromDate || toDate || (tab === "categories" && visibility !== "all")
                    ? "Không tìm thấy kết quả"
                    : tab === "categories" ? "Chưa có danh mục nào" : "Chưa có thẻ nào")}>
                  {loadError && <button type="button" onClick={() => void loadAll()} className="blog-management-control blog-management-button">{t("Thử lại")}</button>}
                </BlogTableState>
              ) : tab === "categories" ? displayedCategories.map((cat, index) => {
                const position = categories.findIndex(({ id }) => id === cat.id);
                const date = cat.updatedAt ? new Date(cat.updatedAt) : null;
                return (
                  <tr key={cat.id} data-blog-data-row="" className="hover:bg-blue-50/45 dark:hover:bg-blue-950/15">
                    <td className="tabular-nums font-semibold">{currentPage * size + index + 1}</td>
                    <td className="min-w-24 max-w-56"><div className="font-bold [overflow-wrap:anywhere]">{cat.name}</div>{cat.description && <p className="truncate text-xs app-text-muted" title={cat.description}>{cat.description}</p>}</td>
                    <td className="max-w-32 text-xs [overflow-wrap:anywhere]">{cat.slug}</td>
                    <td className="text-center">
                      {cat.postCount == null ? "—" : <span data-blog-tone="info" className="inline-flex min-w-8 justify-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold tabular-nums text-blue-700 dark:bg-blue-950/60 dark:text-blue-200">{cat.postCount}</span>}
                    </td>
                    <td className="text-center tabular-nums">{cat.displayOrder}</td>
                    <td>
                      <span data-blog-tone={cat.active ? "success" : "neutral"} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${cat.active
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200"}`}>
                        {cat.active ? <CheckCircle2 size={13} /> : <Power size={13} />}{t(cat.active ? "Đang bật" : "Đã tắt")}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-xs">{date && !Number.isNaN(date.getTime()) ? dateTime.format(date) : "—"}</td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" aria-label={t("Chỉnh sửa")} className="blog-management-icon" disabled={saving}
                          onClick={() => {
                            setFormOpen(true);
                            setEditingCatId(cat.id);
                            setCatName(cat.name);
                            setCatSlug(cat.slug);
                            setCatDesc(cat.description || "");
                            setCatOrder(String(cat.displayOrder));
                            setCatActive(cat.active);
                          }}><Edit3 size={16} aria-hidden="true" /></button>
                        <button type="button" aria-label={t("Đưa lên")} title={t("Đưa lên")} className="blog-management-icon text-brand-primary" disabled={saving || position <= 0} onClick={() => void moveCategory(cat.id, "up")}><ArrowUp size={16} aria-hidden="true" /></button>
                        <button type="button" aria-label={t("Đưa xuống")} title={t("Đưa xuống")} className="blog-management-icon text-brand-primary" disabled={saving || position >= categories.length - 1} onClick={() => void moveCategory(cat.id, "down")}><ArrowDown size={16} aria-hidden="true" /></button>
                        <button type="button" aria-label={t("Xóa")} className="blog-management-icon text-rose-600 dark:text-rose-300" disabled={saving}
                          onClick={() => setDeleteTarget({ kind: "categories", id: cat.id, name: cat.name })}><Trash2 size={16} aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                );
              }) : displayedTags.map((tag, index) => {
                const date = tag.updatedAt ? new Date(tag.updatedAt) : null;
                return (
                  <tr key={tag.id} data-blog-data-row="" className="hover:bg-blue-50/45 dark:hover:bg-blue-950/15">
                  <td className="tabular-nums font-semibold">{currentPage * size + index + 1}</td>
                  <td className="font-bold [overflow-wrap:anywhere]">#{tag.name}</td>
                  <td className="text-xs [overflow-wrap:anywhere]">{tag.slug}</td>
                  <td className="whitespace-nowrap text-xs">{date && !Number.isNaN(date.getTime()) ? dateTime.format(date) : "—"}</td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      <button type="button" aria-label={t("Chỉnh sửa")} className="blog-management-icon" disabled={saving}
                        onClick={() => { setFormOpen(true); setEditingTagId(tag.id); setTagName(tag.name); setTagSlug(tag.slug); }}><Edit3 size={16} aria-hidden="true" /></button>
                      <button type="button" aria-label={t("Xóa")} className="blog-management-icon text-rose-600 dark:text-rose-300" disabled={saving}
                        onClick={() => setDeleteTarget({ kind: "tags", id: tag.id, name: tag.name })}><Trash2 size={16} aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && !loadError && <BlogPagination page={currentPage} size={size} total={filteredItems.length} itemsLabel={t(tab === "categories" ? "danh mục" : "thẻ")}
          onPage={setPage} onSize={(value) => { setSize(value); setPage(0); }} />}
      </section>

      {deleteTarget && (
        <AdminConfirmModal
          title={
            deleteTarget.kind === "categories" ? t("Xóa danh mục Blog?") : t("Xóa thẻ Blog?")
          }
          subtitle={t("{{name}} sẽ được gỡ khỏi mọi bài viết đang sử dụng. Bài viết thiếu danh mục hoặc thẻ sẽ hiển thị Khác.", { name: deleteTarget.name })}
          confirmText={t("Xóa")}
          cancelText={t("Hủy bỏ")}
          isDanger
          pending={saving}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  );
};

export default AdminBlogTaxonomyPage;
