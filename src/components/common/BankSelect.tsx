import { useEffect, useId, useRef, useState } from "react";
import { FiCheck, FiChevronDown, FiCreditCard, FiSearch } from "react-icons/fi";
import { t } from "@/i18n";
import vcb from "@/assets/banks/vietcombank.png";
import tcb from "@/assets/banks/techcombank.png";
import mb from "@/assets/banks/mbbank.png";
import bidv from "@/assets/banks/bidv.png";
import icb from "@/assets/banks/vietinbank.png";
import acb from "@/assets/banks/acb.png";
import vpb from "@/assets/banks/vpbank.png";

const banks = [
  { name: "Vietcombank", code: "VCB", bin: "970436", logo: vcb },
  { name: "Techcombank", code: "TCB", bin: "970407", logo: tcb },
  { name: "MBBank", code: "MB", bin: "970422", logo: mb },
  { name: "BIDV", code: "BIDV", bin: "970418", logo: bidv },
  { name: "VietinBank", code: "CTG", bin: "970415", logo: icb },
  { name: "ACB", code: "ACB", bin: "970416", logo: acb },
  { name: "VPBank", code: "VPB", bin: "970432", logo: vpb },
];

function findBank(value: string) {
  const key = value.trim().split(" ")[0].toUpperCase();
  return banks.find(b => [b.name.toUpperCase(), b.code, b.bin].includes(key) || (key === "ICB" && b.code === "CTG"));
}

export function BankLogo({ value }: { value: string }) {
  const bank = findBank(value);
  return (
    <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border app-border app-bg-card">
      {bank ? <img src={bank.logo} alt="" className="size-full object-contain" />
        : <FiCreditCard className="size-5 text-blue-500" />}
    </span>
  );
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  options?: { name: string; code: string }[];
};

export function BankSelect({ value, onChange, disabled, error, options = banks }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const matches = options.filter(({ name, code }) =>
    [name, code, findBank(name)?.bin, code === "CTG" ? "ICB" : ""].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const selected = findBank(value);
  const selectedLabel = selected && selected.name === value && selected.code !== value
    ? `${value} (${selected.code})` : value;

  useEffect(() => {
    if (open && !disabled) search.current?.focus();
  }, [open, disabled]);

  const close = (restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    setIndex(-1);
    if (restoreFocus) trigger.current?.focus();
  };
  const select = (name: string) => {
    onChange(name);
    close(true);
  };
  const optionId = (i: number) => `${id}-option-${i}`;
  const move = (step: number) => {
    if (!matches.length) return;
    const next = index < 0 ? (step === 1 ? 0 : matches.length - 1) : (index + step + matches.length) % matches.length;
    setIndex(next);
    document.getElementById(optionId(next))?.scrollIntoView?.({ block: "nearest" });
  };

  return (
    <div className="relative min-w-0 text-sm app-text-main"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}>
      <button ref={trigger} type="button" aria-label={t("Ngân hàng")} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? id : undefined} aria-invalid={!!error} disabled={disabled}
        className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl border app-bg-card px-3 py-1 text-left font-semibold focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-60 ${error ? "border-rose-500" : open ? "border-blue-500" : "app-border"}`}
        onClick={() => open ? close() : setOpen(true)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}>
        <BankLogo value={value} />
        <span className="min-w-0 flex-1 truncate">{selectedLabel || t("Chọn ngân hàng")}</span>
        <FiChevronDown aria-hidden className={`shrink-0 app-text-muted ${open ? "rotate-180" : ""}`} />
      </button>
      {open && !disabled && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 rounded-2xl border app-border app-bg-card p-2 shadow-xl">
          <div className="mb-1.5 flex items-center gap-2 rounded-xl app-bg-subnav px-3">
            <FiSearch aria-hidden className="size-4 shrink-0 app-text-muted" />
            <input ref={search} role="combobox" autoComplete="off" aria-label={t("Tìm kiếm ngân hàng")}
              aria-expanded="true" aria-controls={id} aria-autocomplete="list"
              aria-activedescendant={matches[index] ? optionId(index) : undefined}
              placeholder={t("Tìm kiếm ngân hàng...")} value={query}
              className="min-w-0 flex-1 bg-transparent py-3 outline-none"
              onChange={event => { setQuery(event.target.value); setIndex(-1); }}
              onKeyDown={event => {
                if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
                if (event.key === "Enter") {
                  event.preventDefault();
                  const option = matches[index < 0 ? 0 : index];
                  if (option) select(option.name);
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  move(event.key === "ArrowDown" ? 1 : -1);
                }
              }} />
          </div>
          <div role="listbox" id={id} aria-label={t("Ngân hàng")} className="max-h-[min(46dvh,28rem)] space-y-0.5 overflow-y-auto">
            {matches.map(({ name, code }, i) => (
              <div key={code} id={optionId(i)} role="option" aria-selected={value === name}
                onMouseDown={event => event.preventDefault()} onClick={() => select(name)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-blue-50 dark:hover:bg-blue-950 ${value === name || i === index ? "bg-blue-50 dark:bg-blue-950" : ""}`}>
                <BankLogo value={name} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{findBank(name)?.name || name}</span>
                  <span className="block text-xs app-text-muted">{code}</span>
                </span>
                {value === name && <FiCheck aria-hidden className="size-4 shrink-0 text-blue-500" />}
              </div>
            ))}
          </div>
          {!matches.length && <p role="status" className="p-3 app-text-muted">{t("Không tìm thấy ngân hàng")}</p>}
        </div>
      )}
    </div>
  );
}
