import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
import "./filterChip.css";

export type FilterSemanticColor = "success" | "pending" | "review" | "processing" | "failure" | "draft" | "inactive" | "update";

export interface FilterChipOption {
  label: string;
  count?: number | string;
  reserveCount?: boolean;
  semanticColor?: FilterSemanticColor;
  showDot?: boolean;
  showCheck?: boolean;
  disabled?: boolean;
}

interface FilterChipProps extends FilterChipOption {
  value?: string;
  selected: boolean;
  onClick: () => void;
  className?: string;
  tabIndex?: number;
}

export function FilterChip({
  label, value, count, reserveCount, selected, semanticColor, showDot = true, showCheck = true,
  disabled, onClick, className = "", tabIndex,
}: FilterChipProps) {
  const hasDot = showDot && semanticColor;
  return (
    <button type="button" value={value} aria-pressed={selected} className={"filter-chip " + className}
      aria-label={count === undefined ? label : `${label} ${count}`}
      disabled={disabled} onClick={onClick} tabIndex={tabIndex}>
      {(hasDot || showCheck) && (
        <span className="filter-chip-icon" aria-hidden="true">
          {selected && showCheck
            ? <Check size={13} strokeWidth={2.5} data-filter-check="" />
            : hasDot && <span className="filter-chip-dot" data-semantic-dot={hasDot} />}
        </span>
      )}
      <span className="filter-chip-label">
        <span>{label}</span>
        <span aria-hidden="true" className="filter-chip-label-width">{label}</span>
      </span>
      {(count !== undefined || reserveCount) && (
        <span className="filter-chip-count" aria-hidden={count === undefined || undefined} data-placeholder={count === undefined || undefined}>
          {count ?? "00"}
        </span>
      )}
    </button>
  );
}

export interface FilterChipGroupProps<Value extends string> {
  label: string;
  options: readonly (FilterChipOption & { value: Value })[];
  value: Value | readonly Value[];
  onChange: (value: Value) => void;
  selectOnArrow?: boolean;
  className?: string;
}

export function FilterChipGroup<Value extends string>({
  label, options, value, onChange, selectOnArrow, className = "",
}: FilterChipGroupProps<Value>) {
  const selectedValues = typeof value === "string" ? [value] : value;
  const hasTabStop = selectOnArrow && options.some((option) => !option.disabled && selectedValues.includes(option.value));

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key, target, currentTarget } = event;
    if (!(target instanceof HTMLButtonElement) || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    const buttons = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const index = buttons.indexOf(target);
    if (index === -1) return;
    event.preventDefault();
    const next = key === "Home" ? 0 : key === "End" ? buttons.length - 1
      : (index + buttons.length + (key === "ArrowRight" ? 1 : -1)) % buttons.length;
    buttons[next].focus();
    buttons[next].click();
  };

  return (
    <div role="group" aria-label={label} className={"filter-chip-group " + className}
      onKeyDown={selectOnArrow ? handleKeyDown : undefined}>
      {options.map((option) => {
        const selected = selectedValues.includes(option.value);
        return <FilterChip key={option.value} {...option} selected={selected}
          onClick={() => onChange(option.value)} tabIndex={hasTabStop ? (selected ? 0 : -1) : undefined} />;
      })}
    </div>
  );
}
