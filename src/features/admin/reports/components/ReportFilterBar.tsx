import { useEffect, useId, useState, type ReactNode } from "react";
import { Filter, RotateCcw, Search } from "lucide-react";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { FilterChipGroup, type FilterChipOption } from "@/components/common/FilterChip";
import { formatReportPeriod, hcmToday, isValidReportPeriod, shiftDate, type ReportPreset, type SharedReportUrlState } from "@/utils/reportUtils";
import { useReportTranslation } from "./useReportTranslation";

export interface SelectOption {
  value: string;
  label: string;
}

export interface FilterSelectConfig {
  id: string;
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}

export type StatusChipOption = FilterChipOption & { value: string };

export interface ReportFilterBarProps {
  state: SharedReportUrlState;
  searchPlaceholder: string;
  primarySelects: FilterSelectConfig[];
  advancedFilters?: ReactNode;
  hasActiveAdvanced?: boolean;
  statusChips?: {
    label: string;
    value: string;
    options: readonly StatusChipOption[];
    onChange: (value: string) => void;
  };
  periodBasisLabel: string;
  extraChipRowSlot?: ReactNode;
  onPatch: (patch: Partial<SharedReportUrlState>) => void;
  onReset: () => void;
}

export function ReportFilterBar({
  state,
  searchPlaceholder,
  primarySelects,
  advancedFilters,
  hasActiveAdvanced = false,
  statusChips,
  periodBasisLabel,
  extraChipRowSlot,
  onPatch,
  onReset,
}: ReportFilterBarProps) {
  const { t } = useReportTranslation();
  const [draftSearch, setDraftSearch] = useState({ base: state.q, value: state.q });
  const searchText = draftSearch.base === state.q ? draftSearch.value : state.q;
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const advancedId = useId();
  const today = hcmToday();

  // Debounce từ khóa tìm kiếm 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchText !== state.q) {
        onPatch({ q: searchText, page: 1 });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText, state.q, onPatch]);

  const validPeriod = isValidReportPeriod(state.from, state.to) && state.to <= today;
  const showAdvanced = advancedOpen || hasActiveAdvanced;

  const periodOptions: Array<FilterChipOption & { value: ReportPreset }> = [
    { value: "7d", label: t("7 ngày"), showDot: false },
    { value: "30d", label: t("30 ngày"), showDot: false },
    { value: "90d", label: t("90 ngày"), showDot: false },
    { value: "custom", label: t("Tùy chỉnh"), showDot: false },
  ];

  const handlePresetChange = (preset: ReportPreset) => {
    if (preset === "custom") {
      onPatch({ preset: "custom" });
      return;
    }
    const days = preset === "7d" ? 6 : preset === "90d" ? 89 : 29;
    const to = hcmToday();
    const from = shiftDate(to, -days);
    onPatch({ preset, from, to, page: 1 });
  };

  return (
    <section
      aria-label={t("Bộ lọc báo cáo")}
      className="blog-management-panel blog-management-filter-panel blog-filter-panel"
    >
      {/* Hàng 1: Tìm kiếm, dropdown nghiệp vụ chính, Bộ lọc nâng cao, Đặt lại */}
      <div className="blog-filter-fields">
        <label className="blog-filter-search relative min-w-0">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={searchText}
            onChange={(event) => setDraftSearch({ base: state.q, value: event.target.value })}
            className="blog-management-control w-full !pl-9"
          />
        </label>

        {primarySelects.map((select) => (
          <BlogFilterSelect
            key={select.id}
            label={select.label}
            value={select.value}
            data-filter-active={select.value ? "true" : "false"}
            onChange={(event) => select.onChange(event.target.value)}
          >
            {select.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </BlogFilterSelect>
        ))}

        <div className="blog-filter-actions">
          {advancedFilters && (
            <button
              type="button"
              aria-expanded={showAdvanced}
              aria-controls={advancedId}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="blog-management-control blog-management-button blog-filter-toggle"
            >
              <Filter className="size-3.5" aria-hidden="true" />
              <span>{t("Bộ lọc")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDraftSearch({ base: "", value: "" });
              onReset();
            }}
            className="blog-management-control blog-management-button blog-filter-clear"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{t("Đặt lại")}</span>
          </button>
        </div>
      </div>

      {/* Hàng 2: Kỳ báo cáo pill chip + chip trạng thái (nếu tab hỗ trợ) + chú thích mốc thời gian */}
      <div className="blog-filter-chips flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold app-text-muted">{t("Kỳ báo cáo")}:</span>
            <FilterChipGroup
              label={t("Kỳ báo cáo")}
              options={periodOptions}
              value={state.preset}
              onChange={handlePresetChange}
            />
          </div>

          {state.preset === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium app-text-muted">
                <span>{t("Từ ngày")}</span>
                <input
                  type="date"
                  aria-label={t("Từ ngày")}
                  value={state.from}
                  max={state.to || today}
                  onChange={(event) =>
                    onPatch({ from: event.target.value, preset: "custom", page: 1 })
                  }
                  className="blog-management-control"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs font-medium app-text-muted">
                <span>{t("Đến ngày")}</span>
                <input
                  type="date"
                  aria-label={t("Đến ngày")}
                  value={state.to}
                  min={state.from}
                  max={today}
                  onChange={(event) =>
                    onPatch({ to: event.target.value, preset: "custom", page: 1 })
                  }
                  className="blog-management-control"
                />
              </label>
            </div>
          )}

          {statusChips && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold app-text-muted">{statusChips.label}:</span>
              <FilterChipGroup
                label={statusChips.label}
                options={statusChips.options}
                value={statusChips.value}
                onChange={statusChips.onChange}
              />
            </div>
          )}

          {extraChipRowSlot}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] app-text-muted">
          {validPeriod && (
            <span className="font-semibold tabular-nums">{formatReportPeriod(state.from, state.to)}</span>
          )}
          <span className="font-medium">{periodBasisLabel}</span>
        </div>
      </div>

      {!validPeriod && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
          {t("Chọn khoảng ngày hợp lệ trong tối đa 366 ngày và không sau hôm nay.")}
        </p>
      )}

      {/* Hàng 3: Bộ lọc nâng cao mở inline trong cùng Filter Panel */}
      {advancedFilters && showAdvanced && (
        <div
          id={advancedId}
          className="flex flex-wrap items-center gap-2 border-t app-border pt-2.5"
        >
          {advancedFilters}
        </div>
      )}
    </section>
  );
}
