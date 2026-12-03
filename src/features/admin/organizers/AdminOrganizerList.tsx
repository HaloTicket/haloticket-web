import { useEffect, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  BlogColGroup, BlogExport, BlogFilterPanel, BlogFilterSearch, BlogPagination, BlogRefresh,
  BlogResizeHandle, BlogRowMenu, BlogSortHeader, BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { FilterChipGroup } from "@/components/common/FilterChip";
import { adminOrganizerApi, type AdminOrganizer, type AdminOrganizerDetail, type OrganizerStatus } from "@/services/adminOrganizerApi";
import { writeAdminExcel } from "@/utils/adminExcel";
import {
  OrganizerDecisionDialog, OrganizerHeader, OrganizerLogo, OrganizerStatusBadge,
} from "./OrganizerPresentation";
import { formatOrganizerDate, organizerDetailPath } from "./organizerFormatting";
import "@/components/blog/management/blogManagement.css";
import "./adminOrganizers.css";

const columns = [
  { key: "index", label: "STT" },
  { key: "name", label: "Ban tổ chức", sortable: true },
  { key: "owner", label: "Chủ sở hữu" },
  { key: "memberCount", label: "Thành viên", sortable: true },
  { key: "eventCount", label: "Sự kiện", sortable: true },
  { key: "status", label: "Trạng thái" },
  { key: "createdAt", label: "Ngày thành lập", sortable: true },
  { key: "actions", label: "Thao tác" },
] as const;
const minimumWidths = [48, 172, 135, 95, 85, 99, 125, 108];
const storageKey = "admin-organizers-column-widths";
type SortKey = Extract<(typeof columns)[number], { sortable: true }>["key"];
type StatusFilter = "ALL" | OrganizerStatus;
type Filters = { query?: string; from?: string; to?: string };
const initialSort = { key: "createdAt", direction: "desc" } as const;
const rowMenuItem = "block w-full rounded-md px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/10";

function storedWidths(): number[] | null {
  try {
    const widths: unknown = JSON.parse(localStorage.getItem(storageKey) || "null");
    return Array.isArray(widths) && widths.every((width, index) =>
      typeof width === "number" && Number.isFinite(width) && width >= minimumWidths[index]) ? widths : null;
  } catch {
    return null;
  }
}

function saveWidths(widths: number[] | null) {
  try {
    if (widths) localStorage.setItem(storageKey, JSON.stringify(widths));
    else localStorage.removeItem(storageKey);
  } catch {
    // Column resizing remains available for the current page.
  }
}

function normalized(value: string, locale: string) {
  return value.toLocaleLowerCase(locale).normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

export default function AdminOrganizerList() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || "vi";
  const [rows, setRows] = useState<AdminOrganizer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [filters, setFilters] = useState<Filters>({});
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>(initialSort);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const [exporting, setExporting] = useState(false);
  const [decisionId, setDecisionId] = useState<string>();
  const [decision, setDecision] = useState<AdminOrganizerDetail>();
  const { tableRef, tableStyle, tableClassName, widths, resizeHandleProps } = useResizableColumns(
    columns.length, minimumWidths, { initialWidths: storedWidths(), onWidthsChange: saveWidths },
  );

  useEffect(() => {
    const controller = new AbortController();
    adminOrganizerApi.list(controller.signal).then(data => {
      if (!controller.signal.aborted) setRows(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!decisionId) return;
    const controller = new AbortController();
    adminOrganizerApi.detail(decisionId, controller.signal).then(data => {
      if (!controller.signal.aborted) setDecision(data);
    }).catch(() => {
      if (!controller.signal.aborted) {
        toast.error(t("Không thể tải chi tiết Ban tổ chức."));
        setDecisionId(undefined);
      }
    });
    return () => controller.abort();
  }, [decisionId, t]);

  const refresh = () => {
    setError(false);
    setLoading(true);
    setRevision(current => current + 1);
  };
  const closeDecision = () => { setDecisionId(undefined); setDecision(undefined); };

  const matching = useMemo(() => {
    const query = normalized(filters.query || "", locale);
    return rows.filter(row => {
      const date = row.createdAt?.slice(0, 10);
      if (filters.from && (!date || date < filters.from)) return false;
      if (filters.to && (!date || date > filters.to)) return false;
      return !query || [row.name, row.email, row.owner.name, row.owner.email]
        .some(value => value && normalized(value, locale).includes(query));
    });
  }, [filters, locale, rows]);

  const sorted = useMemo(() => {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    return matching.filter(row => status === "ALL" || row.status === status).sort((a, b) => {
      const first = a[sort.key];
      const next = b[sort.key];
      if (first == null || next == null) return first == null ? (next == null ? 0 : 1) : -1;
      const order = typeof first === "number" && typeof next === "number"
        ? first - next : collator.compare(String(first), String(next));
      return (sort.direction === "asc" ? order : -order) || a.id.localeCompare(b.id);
    });
  }, [locale, matching, sort, status]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(sorted.length / size) - 1));
  const portion = sorted.slice(currentPage * size, (currentPage + 1) * size);

  async function exportRows() {
    setExporting(true);
    try {
      await writeAdminExcel([
        [t("STT"), t("Ban tổ chức"), t("Email liên hệ"), t("Chủ sở hữu"), t("Thành viên"), t("Sự kiện"), t("Trạng thái"), t("Ngày thành lập")],
        ...sorted.map((row, index) => [index + 1, row.name || "", row.email || "", row.owner.name || "",
          row.memberCount, row.eventCount, t(row.status === "ACTIVE" ? "Hoạt động" : "Đình chỉ"), formatOrganizerDate(row.createdAt, locale)]),
      ], "Organizers", "HaloTicket-Organizers.xlsx");
    } catch {
      toast.error(t("Không thể xuất file Excel. Vui lòng thử lại."));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="blog-management-workspace min-w-0 space-y-3 pb-24">
      <OrganizerHeader />
      <BlogFilterPanel dateLabel={t("Ngày thành lập")}
        dateRangeLabels={{ from: t("Từ ngày"), to: t("Đến ngày") }}
        onApply={form => {
          setFilters({ query: String(form.get("keyword") ?? "").trim(), from: String(form.get("fromDate") ?? ""), to: String(form.get("toDate") ?? "") });
          setPage(0);
        }}
        onClear={() => { setFilters({}); setSort(initialSort); setStatus("ALL"); setPage(0); }}
        chips={<FilterChipGroup<StatusFilter> label={t("Lọc theo trạng thái")}
          options={[
            { value: "ALL", label: t("Tất cả"), count: matching.length },
            { value: "ACTIVE", label: t("Hoạt động"), count: matching.filter(row => row.status === "ACTIVE").length, semanticColor: "success" },
            { value: "SUSPENDED", label: t("Đình chỉ"), count: matching.filter(row => row.status === "SUSPENDED").length, semanticColor: "failure" },
          ]} value={status} onChange={next => { setStatus(next); setPage(0); }} />}
      >
        <BlogFilterSearch label={t("Tìm theo tên Ban tổ chức, chủ sở hữu hoặc email...")} />
      </BlogFilterPanel>
      <section className="blog-management-panel space-y-2.5 p-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-tight sm:text-lg">{t("Danh sách Ban tổ chức")} ({sorted.length})</h2>
          <div className="flex flex-wrap gap-2">
            <BlogRefresh loading={loading} onRefresh={refresh} />
            <BlogExport loading={exporting} disabled={loading || error || !sorted.length} onExport={() => void exportRows()} />
          </div>
        </header>
        <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách Ban tổ chức")} tabIndex={0}>
          <table ref={tableRef} style={tableStyle} className={`blog-management-table admin-organizer-table ${tableClassName}`} aria-busy={loading}>
            {widths ? <BlogColGroup widths={widths} /> : <colgroup>{columns.map(column =>
              <col key={column.key} className={`organizer-column-${column.key}`} />,
            )}</colgroup>}
            <thead><tr>{columns.map((column, index) => {
              const label = t(column.label);
              const handle = index > 0 && index < columns.length - 1 ? <BlogResizeHandle {...resizeHandleProps(index, label)} /> : undefined;
              if ("sortable" in column) return <BlogSortHeader key={column.key} resizeHandle={handle}
                direction={sort.key === column.key ? sort.direction : undefined}
                onSort={() => {
                  setSort({ key: column.key, direction: sort.key === column.key && sort.direction === "asc" ? "desc" : "asc" });
                  setPage(0);
                }}>{label}</BlogSortHeader>;
              return <th scope="col" key={column.key} className={index === 0 || index === columns.length - 1 ? "text-center" : undefined}>{label}{handle}</th>;
            })}</tr></thead>
            <tbody>
              {loading || error || !portion.length ? <BlogTableState columns={columns.length} loading={loading}
                error={error ? t("Không thể tải danh sách Ban tổ chức.") : null}
                title={t("Không tìm thấy Ban tổ chức phù hợp.")}>
                {error && <button type="button" className="blog-management-control blog-management-button" onClick={refresh}>{t("Thử lại")}</button>}
              </BlogTableState> : portion.map((row, index) => {
                const path = organizerDetailPath(row.id);
                return <tr key={row.id}>
                  <td className="text-center tabular-nums">{currentPage * size + index + 1}</td>
                  <td><div className="flex min-w-0 items-center gap-2.5">
                    <OrganizerLogo logoUrl={row.logoUrl} />
                    <div className="min-w-0">
                      <Link to={path} title={row.name || undefined} className="block truncate font-semibold hover:text-brand-primary">{row.name || "—"}</Link>
                      {row.email && <div title={row.email} className="truncate text-xs app-text-muted">{row.email}</div>}
                    </div>
                  </div></td>
                  <td><div title={row.owner.name || undefined} className="truncate font-medium">{row.owner.name || "—"}</div>
                    {row.owner.email && <div title={row.owner.email} className="truncate text-xs app-text-muted">{row.owner.email}</div>}</td>
                  <td className="tabular-nums">{row.memberCount}</td>
                  <td className="tabular-nums">{row.eventCount}</td>
                  <td><OrganizerStatusBadge status={row.status} /></td>
                  <td className="whitespace-nowrap">{formatOrganizerDate(row.createdAt, locale)}</td>
                  <td><div className="flex flex-nowrap justify-center gap-1.5">
                    <Link className="blog-management-icon" to={path} title={t("Xem chi tiết")} aria-label={t("Xem chi tiết")}><Eye size={16} aria-hidden="true" /></Link>
                    <BlogRowMenu>
                      <Link to={path} className={rowMenuItem}>{t("Xem chi tiết")}</Link>
                      <button type="button" className={rowMenuItem} disabled={!!decisionId} onClick={() => setDecisionId(row.id)}>
                        {t(row.status === "ACTIVE" ? "Đình chỉ hoạt động" : "Khôi phục hoạt động")}
                      </button>
                    </BlogRowMenu>
                  </div></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <BlogPagination compact page={currentPage} size={size} total={sorted.length} itemsLabel={t("Ban tổ chức")}
          onPage={setPage} onSize={next => { setSize(next); setPage(0); }} />
      </section>
      {decision && <OrganizerDecisionDialog detail={decision} onClose={closeDecision}
        onChanged={() => { closeDecision(); refresh(); }} />}
    </div>
  );
}
