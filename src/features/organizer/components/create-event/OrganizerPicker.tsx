import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiCheck, FiChevronDown, FiPlus, FiSearch } from "react-icons/fi";
import { normalizeText } from "@/features/events/eventSearchFilters";
import type { MyOrganizationItem } from "@/types/interaction";

type Props = {
  organizations: MyOrganizationItem[];
  value: string;
  onSelect: (org: MyOrganizationItem | null) => void;
};

export function OrganizerPicker({ organizations, value, onSelect }: Props) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const open = query !== null;
  const selected = organizations.find(org => org.id === value);
  const search = normalizeText(query).trim();
  const matches = organizations.filter(org => normalizeText(org.name).includes(search));
  const options = [...matches, null];
  const register = t("Đăng ký Ban tổ chức mới");
  const label = (org: MyOrganizationItem) => org.name + " (" + org.role + ")";

  function show() {
    if (open) return;
    setQuery("");
    setActive(-1);
  }

  function choose(org: MyOrganizationItem | null) {
    setQuery(null);
    input.current?.blur();
    if ((org?.id ?? "") !== value) onSelect(org);
  }

  return (
    <div className="relative">
      <FiSearch className="absolute left-3 top-3.5 app-text-muted pointer-events-none" />
      <input
        ref={input}
        id="select-event-organizer"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={open ? "event-organizers" : undefined}
        aria-activedescendant={open && active >= 0 ? "org-option-" + active : undefined}
        autoComplete="off"
        placeholder={t("Nhập tên Ban tổ chức để tìm kiếm")}
        className="w-full app-bg-subnav app-text-main text-sm font-semibold rounded-xl px-10 py-3 border app-border focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 outline-none"
        value={query ?? (selected ? label(selected) : register)}
        onFocus={show}
        onClick={show}
        onBlur={() => setQuery(null)}
        onChange={e => {
          const term = normalizeText(e.target.value).trim();
          setQuery(e.target.value);
          setActive(term && organizations.some(org => normalizeText(org.name).includes(term)) ? 0 : -1);
        }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            setQuery(null);
            input.current?.blur();
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (options[active] !== undefined) choose(options[active]);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
            const next = e.key === "ArrowDown" ? Math.min(active + 1, matches.length)
              : active < 0 ? matches.length : Math.max(0, active - 1);
            setActive(next);
            document.getElementById("org-option-" + next)?.scrollIntoView?.({ block: "nearest" });
          }
        }}
      />
      <FiChevronDown className={"absolute right-3 top-3.5 app-text-muted pointer-events-none " + (open ? "rotate-180" : "")} />
      {open && (
        <div id="event-organizers" role="listbox" aria-labelledby="event-organizer-label"
          className="absolute z-30 mt-1.5 w-full rounded-xl border app-border app-bg-card shadow-lg p-1.5 max-h-64 overflow-y-auto">
          {!matches.length && <p className="px-3 py-2 text-sm app-text-muted">{t("Không tìm thấy Ban tổ chức phù hợp.")}</p>}
          {options.map((org, i) => {
            const current = (org?.id ?? "") === value;
            return (
              <div key={org?.id ?? "new"} id={"org-option-" + i} role="option" aria-selected={current}
                onMouseDown={e => e.preventDefault()}
                onClick={() => choose(org)}
                className={"flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-brand-primary/10 " +
                  (active === i ? "bg-brand-primary/10 " : "") + (current || !org ? "text-brand-primary font-semibold" : "app-text-main")}>
                {!org && <FiPlus className="shrink-0" />}
                <span className="flex-1 break-words min-w-0">{org ? label(org) : register}</span>
                {current && <FiCheck className="shrink-0 text-brand-primary" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
