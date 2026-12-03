import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { ReconciliationContext } from "@/services/adminReconciliationApi";
import { DASH, present, shortId } from "@/features/admin/reconciliationFilters";
import type { Tone } from "./reconciliationFormatters";

const TONES: Record<Tone, string> = {
  amber: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/80",
  rose: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/80",
  emerald: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80",
  indigo: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/80",
  blue: "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/80",
  slate: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
};

/** Huy hiệu trạng thái dùng thống nhất trên toàn trang đối soát. */
export function ReconciliationBadge({ tone, children, className = "" }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** Ô khách hàng: tên đậm, e-mail và số điện thoại ở dòng phụ; phần thiếu hiện dấu gạch. */
export function CustomerCell({ item }: { item: ReconciliationContext }) {
  return (
    <div className="min-w-0 space-y-0.5" data-testid="customer-cell">
      <p className="font-semibold app-text-main truncate" title={present(item.customerName) ?? undefined}>
        {present(item.customerName) ?? DASH}
      </p>
      <p className="text-[11px] app-text-muted truncate" title={present(item.customerEmail) ?? undefined}>
        {present(item.customerEmail) ?? DASH}
      </p>
      <p className="text-[11px] app-text-muted tabular-nums truncate" title={present(item.customerPhone) ?? undefined}>
        {present(item.customerPhone) ?? DASH}
      </p>
    </div>
  );
}

/** Mã tham chiếu rút gọn; bấm vào để sao chép đầy đủ vào clipboard. */
export function CopyRef({ value, label }: { value?: string | null; label?: string }) {
  const { t } = useTranslation();
  if (!value) return null;
  const actionLabel = label ?? t("Sao chép mã thanh toán");
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(() => toast.success(t("Đã sao chép")), () => undefined);
  };
  return (
    <button
      type="button"
      onClick={copy}
      title={actionLabel}
      aria-label={`${actionLabel} ${shortId(value)}`}
      className="font-mono text-[11px] app-text-muted underline decoration-dotted cursor-pointer hover:app-text-main"
    >
      {shortId(value)}
    </button>
  );
}
