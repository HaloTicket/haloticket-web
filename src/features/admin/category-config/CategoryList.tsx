import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { FilterChipGroup } from "@/components/common/FilterChip";
import {
  BlogColGroup, BlogExport, BlogFilterPanel, BlogFilterSearch, BlogPagination,
  BlogRefresh, BlogResizeHandle, BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { adminConfigApi } from "@/services/adminConfigApi";
import type { Category } from "@/types/adminConfig";
import { writeAdminExcel } from "@/utils/adminExcel";
import { CategoryFormModal } from "./CategoryFormModal";
import "@/components/blog/management/blogManagement.css";
import "./categoryList.css";

type VisibilityFilter = "all" | "visible" | "hidden";
const button = "blog-management-control blog-management-button";
const columns = [
  { key: "index", label: "STT", fixed: true },
  { key: "name", label: "Danh mục" },
  { key: "slug", label: "Đường dẫn" },
  { key: "count", label: "Số sự kiện" },
  { key: "visibility", label: "Hiển thị" },
  { key: "actions", label: "Thao tác", fixed: true },
] as const;
const minimumWidths = [72, 150, 120, 100, 176, 86];

const isVisible = (item: Category) => item.status !== "INACTIVE" && item.active !== false;
const numeric = (value?: number | null): value is number => typeof value === "number" && Number.isFinite(value);
const searchText = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "")
  .toLocaleLowerCase("vi").replaceAll("đ", "d").trim();

function responseData(response: unknown) {
  return response && typeof response === "object" && "data" in response ? response.data : response;
}

function sortedCategories(response: unknown) {
  const list = responseData(response);
  if (!Array.isArray(list)) throw new Error("Invalid category list");
  return [...list as Category[]].sort((a, b) =>
    (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER),
  );
}

function apiError(error: unknown, fallback: string): string {
  const response = (error as { response?: { status?: number; data?: { message?: string; detail?: string; error?: string } } })?.response;
  if (response?.status === 409) return "Tên hoặc đường dẫn danh mục đã tồn tại.";
  if (response?.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  return response?.data?.message || response?.data?.detail || response?.data?.error || fallback;
}

export function CategoryList() {
  const { t, i18n } = useTranslation();
  const [categories, setCategories] = useState<Category[]>([]);
  const [savedOrder, setSavedOrder] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<VisibilityFilter>("all");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [draggedId, setDraggedId] = useState<string>();
  const [dropId, setDropId] = useState<string>();
  const [savingOrder, setSavingOrder] = useState(false);
  const [busyId, setBusyId] = useState<string>();
  const [editing, setEditing] = useState<Category | null>();
  const [hiding, setHiding] = useState<Category>();
  const [exporting, setExporting] = useState(false);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(columns.length, minimumWidths);
  const formatNumber = new Intl.NumberFormat(i18n.resolvedLanguage);
  const orderDirty = categories.some((item, index) => item.id !== savedOrder[index]);
  const busy = savingOrder || !!busyId;
  const blocked = busy || isLoading || !!loadError;
  const canReorder = !blocked && !search.trim() && filter === "all" && categories.length > 1;

  useEffect(() => {
    let active = true;
    adminConfigApi.getCategories().then(response => {
      if (!active) return;
      const list = sortedCategories(response);
      setCategories(list);
      setSavedOrder(list.map(item => item.id));
      setLoadError("");
    }).catch(error => {
      if (active) setLoadError(apiError(error, "Không tải được danh sách danh mục."));
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => { active = false; };
  }, [reloadKey]);

  const refresh = () => {
    setIsLoading(true);
    setLoadError("");
    setReloadKey(key => key + 1);
  };

  const shown = useMemo(() => {
    const query = searchText(search);
    return categories.filter(item => (
      (filter === "all" || isVisible(item) === (filter === "visible"))
      && (!query || searchText(item.name).includes(query) || searchText(item.slug ?? "").includes(query))
    ));
  }, [categories, filter, search]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(shown.length / size) - 1));
  const start = currentPage * size;
  const visibleCount = categories.filter(isVisible).length;
  const showCounts = !isLoading && !loadError;

  const move = (id: string, targetId?: string) => {
    if (!canReorder || !targetId || id === targetId) return;
    setCategories(current => {
      const from = current.findIndex(item => item.id === id);
      const to = current.findIndex(item => item.id === targetId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const moveOne = (id: string, delta: number) => {
    const target = categories.findIndex(item => item.id === id) + delta;
    if (!canReorder || !categories[target]) return;
    move(id, categories[target].id);
    setPage(Math.floor(target / size));
  };

  const stopDragging = () => { setDraggedId(undefined); setDropId(undefined); };

  const resetOrder = () => setCategories(current => {
    const byId = new Map(current.map(item => [item.id, item]));
    return savedOrder.flatMap(id => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  });

  const saveOrder = async () => {
    if (!canReorder || !orderDirty) return;
    const ids = categories.map(item => item.id);
    setSavingOrder(true);
    try {
      const response = responseData(await adminConfigApi.reorderCategories(ids));
      if (Array.isArray(response) && response.length > 0) {
        const list = sortedCategories(response);
        const old = new Map(categories.map(item => [item.id, item]));
        setCategories(list.map(item => ({ ...old.get(item.id), ...item })));
        setSavedOrder(list.map(item => item.id));
      } else {
        setSavedOrder(ids);
        refresh();
      }
      toast.success(t("Đã lưu thứ tự danh mục"));
    } catch (error) {
      resetOrder();
      toast.error(t(apiError(error, "Không lưu được thứ tự danh mục.")));
    } finally {
      setSavingOrder(false);
    }
  };

  const applyVisibility = async (category: Category, active: boolean) => {
    if (blocked) return;
    const status = active ? "ACTIVE" : "INACTIVE";
    setBusyId(category.id);
    try {
      await adminConfigApi.updateCategory(category.id, { status, active });
      setCategories(current => current.map(item => item.id === category.id ? { ...item, status, active } : item));
      toast.success(t(active ? "Đã hiển thị danh mục" : "Đã ẩn danh mục"));
    } catch (error) {
      toast.error(t(apiError(error, "Không cập nhật được trạng thái danh mục.")));
    } finally {
      setBusyId(undefined);
      setHiding(undefined);
    }
  };

  const saveCategory = async (payload: Partial<Category>) => {
    try {
      const response = editing
        ? await adminConfigApi.updateCategory(editing.id, payload)
        : await adminConfigApi.addCategory(payload);
      const saved = responseData(response) as Partial<Category> | undefined;
      if (editing) {
        setCategories(current => current.map(item => item.id === editing.id ? { ...item, ...payload, ...saved } : item));
      } else if (saved?.id) {
        const item = { ...payload, ...saved } as Category;
        setCategories(current => [...current, item]);
        setSavedOrder(current => [...current, item.id]);
      } else {
        refresh();
      }
      toast.success(t(editing ? "Cập nhật danh mục thành công" : "Thêm danh mục thành công"));
    } catch (error) {
      throw new Error(apiError(error, "Có lỗi xảy ra khi lưu danh mục."), { cause: error });
    }
  };

  const exportCategories = async () => {
    if (!shown.length || exporting || blocked) return;
    const hasOrder = shown.some(item => numeric(item.sortOrder));
    setExporting(true);
    try {
      await writeAdminExcel([
        ["Danh mục", "Đường dẫn", "Số sự kiện", "Hiển thị", ...(hasOrder ? ["Thứ tự"] : [])],
        ...shown.map(item => [
          item.name, item.slug || "", numeric(item.eventCount) ? item.eventCount : "",
          isVisible(item) ? "Đang hiển thị" : "Đã ẩn", ...(hasOrder ? [item.sortOrder ?? ""] : []),
        ]),
      ], "Danh mục", "HaloTicket-Danh-muc-su-kien.xlsx");
    } catch {
      toast.error(t("Không thể xuất danh sách danh mục."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="blog-management-workspace space-y-3">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <nav aria-label={t("Đường dẫn")} className="flex flex-wrap items-center gap-2 text-sm font-semibold app-text-muted">
            <span className="app-text-brand">{t("Quản lý nội dung")}</span><span aria-hidden="true">/</span>
            <span aria-current="page" className="app-text-main">{t("Danh mục sự kiện")}</span>
          </nav>
          <h1 className="blog-management-page-title">{t("Danh mục sự kiện")}</h1>
          <p className="text-sm app-text-muted">{t("Quản lý, phân loại và sắp xếp các danh mục sự kiện trên hệ thống.")}</p>
        </div>
        <button type="button" className={`${button} blog-management-create`} onClick={() => setEditing(null)} disabled={blocked}>
          <Plus size={16} aria-hidden="true" />{t("Thêm danh mục")}
        </button>
      </header>

      <BlogFilterPanel
        onApply={form => { setSearch(String(form.get("keyword") ?? "")); setPage(0); }}
        onClear={() => { setSearch(""); setFilter("all"); setPage(0); }}
        chips={<FilterChipGroup<VisibilityFilter>
          label={t("Lọc theo trạng thái")} value={filter}
          onChange={value => { setFilter(value); setPage(0); }}
          options={[
            { value: "all", label: t("Tất cả"), count: showCounts ? formatNumber.format(categories.length) : undefined },
            { value: "visible", label: t("Đang hiển thị"), semanticColor: "success", count: showCounts ? formatNumber.format(visibleCount) : undefined },
            { value: "hidden", label: t("Đã ẩn"), semanticColor: "draft", count: showCounts ? formatNumber.format(categories.length - visibleCount) : undefined },
          ]}
        />}
      >
        <BlogFilterSearch label={t("Tìm theo tên danh mục hoặc đường dẫn...")} />
      </BlogFilterPanel>

      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
            {t("Danh sách danh mục")}{showCounts && ` (${formatNumber.format(shown.length)})`}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <BlogRefresh onRefresh={refresh} loading={isLoading} disabled={busy || orderDirty} />
            <BlogExport onExport={() => void exportCategories()} loading={exporting}
              disabled={blocked || orderDirty || !shown.length} />
          </div>
        </div>

        {orderDirty && (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={button} onClick={resetOrder} disabled={blocked}>{t("Hoàn tác thứ tự")}</button>
            <button type="button" className={`${button} blog-management-create`}
              onClick={() => void saveOrder()} disabled={!canReorder}>
              {t(savingOrder ? "Đang lưu..." : "Lưu thứ tự")}
            </button>
          </div>
        )}

        <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách danh mục")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`blog-management-table category-config-table ${tableClassName}`} aria-busy={isLoading || savingOrder}>
            {widths ? <BlogColGroup widths={widths} /> : (
              <colgroup>{columns.map(({ key }) => <col key={key} className={`category-col-${key}`} />)}</colgroup>
            )}
            <thead><tr>{columns.map((column, index) => {
              const label = t(column.label);
              return <th key={column.key} scope="col" className={`category-col-${column.key}`}>
                {label}
                {!("fixed" in column) && <BlogResizeHandle {...resizeHandleProps(index, label)} />}
              </th>;
            })}</tr></thead>
            <tbody>
              {isLoading || loadError || !shown.length ? (
                <BlogTableState columns={columns.length} loading={isLoading} error={loadError ? t(loadError) : undefined}
                  title={t(categories.length ? "Không có danh mục phù hợp với bộ lọc." : "Chưa có danh mục nào.")}>
                  {loadError && <button type="button" className={button} onClick={refresh}>{t("Thử lại")}</button>}
                </BlogTableState>
              ) : shown.slice(start, start + size).map((category, index) => {
                const visible = isVisible(category);
                const pending = busyId === category.id;
                const editLabel = `${t("Chỉnh sửa danh mục")}: ${category.name}`;
                const orderIndex = start + index;
                return (
                  <tr key={category.id} data-category-dragging={draggedId === category.id || undefined}
                    data-category-drop={dropId === category.id && draggedId !== category.id || undefined}
                    onDragOver={event => {
                      if (!canReorder || !draggedId) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropId(category.id);
                    }}
                    onDrop={event => {
                      if (!canReorder || !draggedId) return;
                      event.preventDefault();
                      move(draggedId, category.id);
                      stopDragging();
                    }}>
                    <td>
                      <div className="flex items-center justify-center gap-1 tabular-nums">
                        {canReorder && <>
                          <button type="button" draggable aria-label={t("Sắp xếp {{name}}", { name: category.name })}
                            title={t("Kéo hoặc dùng phím mũi tên để đổi vị trí")}
                            className="category-drag-handle size-6 shrink-0 rounded app-text-muted hover:app-text-brand focus-visible:outline-2"
                            onDragStart={event => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", category.id);
                              setDraggedId(category.id);
                            }}
                            onDragEnd={stopDragging}
                            onKeyDown={event => {
                              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                              event.preventDefault();
                              moveOne(category.id, event.key === "ArrowUp" ? -1 : 1);
                            }}>
                            <GripVertical size={15} aria-hidden="true" className="mx-auto" />
                          </button>
                          <div className="category-order-touch" role="group" aria-label={t("Đổi vị trí")}>
                            {([[ChevronUp, -1, "Chuyển lên", orderIndex === 0], [ChevronDown, 1, "Chuyển xuống", orderIndex === categories.length - 1]] as const)
                              .map(([Icon, delta, label, disabled]) => (
                                <button key={delta} type="button" aria-label={t(label)} disabled={disabled}
                                  className="grid size-6 place-items-center app-text-muted disabled:opacity-30"
                                  onClick={() => moveOne(category.id, delta)}>
                                  <Icon size={14} aria-hidden="true" />
                                </button>
                              ))}
                          </div>
                        </>}
                        <span>{orderIndex + 1}</span>
                      </div>
                    </td>
                    <td>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="size-[2.375rem] shrink-0 overflow-hidden rounded-md border app-border app-bg-subnav" aria-hidden="true">
                          {category.imageUrl && <img key={category.imageUrl} src={category.imageUrl} alt="" loading="lazy" className="size-full object-cover"
                            onError={event => { event.currentTarget.style.visibility = "hidden"; }} />}
                        </span>
                        <span className="truncate font-semibold app-text-main" title={category.name}>{category.name}</span>
                      </div>
                    </td>
                    <td><span className="block truncate app-text-muted" title={category.slug || undefined}>{category.slug || "—"}</span></td>
                    <td className="text-right tabular-nums">{numeric(category.eventCount) ? formatNumber.format(category.eventCount) : "—"}</td>
                    <td>
                      <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
                        <button type="button" role="switch" aria-checked={visible} aria-busy={pending}
                          aria-label={`${t("Hiển thị")}: ${category.name}`} disabled={blocked}
                          onClick={() => { if (visible) setHiding(category); else void applyVisibility(category, true); }}
                          className="category-visibility-switch inline-flex h-5 w-9 shrink-0 items-center rounded-full focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60">
                          <span className="category-visibility-knob size-4 rounded-full" aria-hidden="true" />
                        </button>
                        <span className="truncate app-text-muted">
                          {t(pending ? "Đang cập nhật..." : visible ? "Đang hiển thị" : "Đã ẩn")}
                        </span>
                      </div>
                    </td>
                    <td className="text-center">
                      <button type="button" className="blog-management-icon app-text-brand" title={t("Chỉnh sửa danh mục")}
                        aria-label={editLabel} onClick={() => setEditing(category)} disabled={blocked}>
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loadError && <BlogPagination compact page={currentPage} size={size} total={shown.length}
          itemsLabel={t("danh mục")} onPage={setPage} onSize={value => { setSize(value); setPage(0); }} />}
      </section>

      {editing !== undefined && <CategoryFormModal category={editing} categories={categories}
        onSave={saveCategory} onClose={() => setEditing(undefined)} />}

      {hiding && (
        <AdminConfirmModal title={t("Ẩn danh mục")}
          subtitle={t('Ẩn "{{name}}"? Các sự kiện đang dùng danh mục này vẫn giữ nguyên, nhưng không thể chọn danh mục này cho sự kiện mới và danh mục không còn hiện trên trang chủ.', { name: hiding.name })}
          pending={busyId === hiding.id} onConfirm={() => void applyVisibility(hiding, false)}
          onClose={() => setHiding(undefined)} confirmText={t("Ẩn danh mục")} cancelText={t("Hủy")} />
      )}
    </div>
  );
}
