import { useId, useState, type ReactNode } from "react";
import { Filter, RotateCcw, Search } from "lucide-react";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { FilterChipGroup, type FilterChipOption } from "@/components/common/FilterChip";
import type { TransferFilters, TransferOption } from "@/services/adminTransferApi";
import { validFilters, type Translate } from "./transferPresentation";

export type TransferChip = FilterChipOption & { value: string };
export interface TransferSelect {
  field: keyof TransferFilters; label: string; options: TransferOption[];
}

interface Props {
  filters: TransferFilters;
  options: TransferSelect[];
  extra?: ReactNode;
  chips?: { value: string; options: TransferChip[]; onChange: (value: string) => void; label: string };
  placeholder: string;
  advanced?: ReactNode;
  patch: (patch: Partial<TransferFilters>) => void;
  reset: () => void;
  t: Translate;
}

export function TransferFilterSelect({ filter, value, patch, t }: {
  filter: TransferSelect; value?: string; patch: Props["patch"]; t: Translate;
}) {
  return <BlogFilterSelect label={filter.label} value={value ?? ""}
    onChange={(event) => patch(filter.field === "organizerId"
      ? { organizerId: event.target.value, eventId: "" }
      : { [filter.field]: event.target.value })}>
    <option value="">{t("Tất cả", "All")}</option>
    {value && !filter.options.some((option) => option.id === value) && <option value={value}>{t("Đã chọn", "Selected")}</option>}
    {filter.options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
  </BlogFilterSelect>;
}

export function TransferFilterField({ name, label, type, filters, patch }: {
  name: "from" | "to" | "minPrice" | "maxPrice" | "ticketType"; label: string;
  type: "date" | "number" | "text"; filters: TransferFilters; patch: Props["patch"];
}) {
  return <label className="transfer-filter-field"><span>{label}</span>
    <input className="blog-management-control" type={type} value={filters[name] ?? ""}
      min={type === "number" ? 0 : undefined} step={type === "number" ? 1 : undefined}
      onChange={(event) => patch({ [name]: event.target.value })} />
  </label>;
}

export function TransferFiltersPanel({ filters, options, extra, chips, placeholder, advanced, patch, reset, t }: Props) {
  const [expanded, setExpanded] = useState(false);
  const advancedId = useId();
  return <section className="blog-management-panel blog-management-filter-panel blog-filter-panel" aria-label={t("Bộ lọc chuyển nhượng", "Transfer filters")}>
    <div className="blog-filter-fields">
      <label className="blog-filter-search relative min-w-0">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
        <input type="search" aria-label={placeholder} placeholder={placeholder} value={filters.q ?? ""} maxLength={160}
          onChange={(event) => patch({ q: event.target.value })} className="blog-management-control w-full !pl-9" />
      </label>
      {options.map((filter) => <TransferFilterSelect key={filter.field} filter={filter} value={String(filters[filter.field] ?? "")} patch={patch} t={t} />)}
      <div className="blog-filter-actions">
        {advanced && <button type="button" aria-expanded={expanded} aria-controls={advancedId}
          onClick={() => setExpanded((open) => !open)} className="blog-management-control blog-management-button blog-filter-toggle">
          <Filter className="size-3.5" aria-hidden="true" />{t("Bộ lọc", "Filters")}
        </button>}
        <button type="button" onClick={() => { setExpanded(false); reset(); }} className="blog-management-control blog-management-button blog-filter-clear">
          <RotateCcw className="size-3.5" aria-hidden="true" />{t("Đặt lại", "Reset")}
        </button>
      </div>
    </div>
    {advanced && expanded && <div id={advancedId} className="transfer-filter-extra">{advanced}</div>}
    {(extra || chips) && <div className="blog-filter-chips flex flex-wrap items-center gap-2">
      {extra}
      {chips && <FilterChipGroup {...chips} />}
    </div>}
    {!validFilters(filters) && <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-300">
      {t("Giá trị đầu khoảng phải nhỏ hơn hoặc bằng giá trị cuối khoảng.", "The start of a range must not exceed its end.")}
    </p>}
  </section>;
}
