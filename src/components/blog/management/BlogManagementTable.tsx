import { useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { AlertCircle, Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileText, Filter, Loader2, MoreHorizontal, RefreshCw, X } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";

export function BlogRowMenu({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button type="button" ref={trigger} popoverTarget={id} className="blog-management-icon" aria-label={t("Thao tác khác")}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      <div id={id} ref={menu} popover="auto" className="blog-management-panel fixed inset-auto m-0 w-56 max-w-[calc(100vw-1rem)] p-1.5 text-sm app-text-main"
        onToggle={(event) => {
          if (event.newState !== "open" || !trigger.current) return;
          const panel = event.currentTarget;
          const anchor = trigger.current.getBoundingClientRect();
          panel.style.left = `${Math.max(8, anchor.right - panel.offsetWidth)}px`;
          panel.style.top = `${anchor.bottom + panel.offsetHeight + 10 < window.innerHeight
            ? anchor.bottom + 4 : Math.max(8, anchor.top - panel.offsetHeight - 4)}px`;
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button,a")) menu.current?.hidePopover?.();
        }}
      >
        {children}
      </div>
    </>
  );
}

export function BlogRefresh({ loading, disabled, onRefresh }: {
  loading: boolean;
  disabled?: boolean;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" className="blog-management-control blog-management-button" disabled={loading || disabled} onClick={onRefresh}>
      <RefreshCw size={15} className={loading ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
      {t("Làm mới")}
    </button>
  );
}

export function BlogTableState({ columns, loading, error, title, children }: {
  columns: number;
  loading?: boolean;
  error?: string | null;
  title?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = loading ? Loader2 : error ? AlertCircle : FileText;
  return (
    <tr>
      <td colSpan={columns}>
        <div className="blog-management-table-state" role={error ? "alert" : "status"}>
          <span data-blog-tone={error ? "error" : "info"} className={`grid size-10 place-items-center rounded-xl ${error ? "bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300" : "bg-blue-50 text-brand-primary dark:bg-blue-950/50"}`}>
            <Icon size={21} aria-hidden="true" className={loading ? "motion-safe:animate-spin" : ""} />
          </span>
          <span className="font-bold">{loading ? t("Đang tải") : error || title}</span>
          {children}
        </div>
      </td>
    </tr>
  );
}

export function BlogPagination({ page, size, total, onPage, onSize, itemsLabel }: {
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  itemsLabel: string;
}) {
  const { t, i18n } = useTranslation();
  const pageCount = Math.max(1, Math.ceil(total / size));
  const firstPage = Math.max(0, Math.min(page - 2, pageCount - 5));
  const formatter = new Intl.NumberFormat(i18n.language);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t app-border pt-2.5 text-sm app-text-muted">
      <span><Trans i18nKey="Hiển thị <range>{{from}} – {{to}} / {{total}}</range> {{items}}" values={{
        from: formatter.format(total ? page * size + 1 : 0),
        to: formatter.format(Math.min((page + 1) * size, total)),
        total: formatter.format(total),
        items: itemsLabel,
      }} components={{ range: <strong className="app-text-main tabular-nums" /> }} /></span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex items-center gap-2">
          {t("Số bản ghi/trang")}
          <select className="blog-management-control min-w-16" value={size} onChange={(event) => onSize(Number(event.target.value))}>
            {[5, 10, 20, 50].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-1">
          <button type="button" className="blog-management-icon" aria-label={t("Trang trước")} disabled={page === 0} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /></button>
          {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => firstPage + index).map((value) => (
            <button key={value} type="button" className={`blog-management-icon ${value === page ? "blog-management-selected" : "blog-management-page"}`}
              aria-current={value === page ? "page" : undefined} onClick={() => onPage(value)}>{value + 1}</button>
          ))}
          <button type="button" className="blog-management-icon" aria-label={t("Trang sau")} disabled={page + 1 >= pageCount} onClick={() => onPage(page + 1)}><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}

export function BlogSortHeader({ children, direction, onSort, className, resizeHandle }: {
  children: string;
  direction?: "asc" | "desc";
  onSort: () => void;
  className?: string;
  resizeHandle?: ReactNode;
}) {
  const Icon = direction === "asc" ? ChevronUp : ChevronDown;
  return (
    <th scope="col" className={className} aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}>
      <button type="button" className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap hover:text-brand-primary" onClick={onSort}>
        {children}<Icon size={14} aria-hidden="true" className={direction ? "" : "opacity-45"} />
      </button>
      {resizeHandle}
    </th>
  );
}

export function BlogColGroup({ widths }: { widths: number[] | null }) {
  if (!widths) return null;
  return (
    <colgroup>
      {widths.map((w, i) => (
        <col key={i} style={{ width: `${w}px` }} />
      ))}
    </colgroup>
  );
}

export function BlogFilterButton({
  open,
  activeCount = 0,
  controlsId,
  onToggle,
}: {
  open: boolean;
  activeCount?: number;
  controlsId: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controlsId}
      data-filter-active={activeCount > 0}
      className={`blog-management-control blog-management-button ${activeCount > 0 ? "border-brand-primary text-brand-primary" : ""}`}
      onClick={onToggle}
    >
      <Filter size={15} aria-hidden="true" />
      <span>{t("Bộ lọc")}</span>
      {activeCount > 0 && (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-primary px-1.5 py-0.2 text-[11px] text-white tabular-nums">
          {activeCount}
        </span>
      )}
    </button>
  );
}

export function BlogDateRangePanel({
  id,
  open,
  fromDate,
  toDate,
  label,
  onFromChange,
  onToChange,
  onClear,
}: {
  id: string;
  open: boolean;
  fromDate: string;
  toDate: string;
  label?: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div id={id} hidden={!open} className="blog-management-advanced-filters blog-management-date-filters">
      {label && (
        <span className="inline-flex items-center gap-1.5 self-center text-xs app-text-muted">
          <Calendar size={14} aria-hidden="true" />
          {label}
        </span>
      )}
      <label className="flex flex-col gap-1 text-xs app-text-muted">
        <span>{t("Từ ngày")}</span>
        <input
          type="date"
          value={fromDate}
          max={toDate || undefined}
          aria-label={t("Từ ngày")}
          onChange={(e) => onFromChange(e.target.value)}
          className="blog-management-control"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs app-text-muted">
        <span>{t("Đến ngày")}</span>
        <input
          type="date"
          value={toDate}
          min={fromDate || undefined}
          aria-label={t("Đến ngày")}
          onChange={(e) => onToChange(e.target.value)}
          className="blog-management-control"
        />
      </label>
      {(fromDate || toDate) && onClear && (
        <button
          type="button"
          onClick={onClear}
          className="blog-management-control blog-management-button app-text-muted hover:text-rose-600"
        >
          <X size={14} aria-hidden="true" />
          <span>{t("Xóa ngày")}</span>
        </button>
      )}
    </div>
  );
}

export function BlogResizeHandle({
  label,
  resizing,
  onPointerDown,
  onDoubleClick,
  onAdjust,
}: {
  label: string;
  resizing?: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onDoubleClick: () => void;
  onAdjust: (delta: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      data-resize-col={label}
      tabIndex={0}
      data-resizing={resizing ? "true" : undefined}
      title={t("Thay đổi độ rộng cột {{column}} — Nhấn đúp để đặt lại", { column: label })}
      className="blog-management-col-resizer"
      onPointerDown={onPointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick();
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          e.stopPropagation();
          onAdjust(-16);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          onAdjust(16);
        }
      }}
    />
  );
}
