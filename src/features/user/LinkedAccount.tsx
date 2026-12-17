import { useEffect, useState } from "react";
import { FiCheck, FiEdit2, FiInfo, FiSave } from "react-icons/fi";
import { t } from "@/i18n";
import { BankLogo } from "@/components/common/BankSelect";
import { organizerApi } from "@/services/organizerApi";
import type { PayoutAccount } from "@/types";
import Step5PaymentInfo from "@/features/organizer/components/create-event/Step5PaymentInfo";

type Account = PayoutAccount & {
  bankBranch?: string;
  businessType?: "individual" | "company";
  taxName?: string;
  taxAddress?: string;
  taxCode?: string;
  verifiedAt?: string;
};

export function LinkedAccount({ section }: { section: "bank" | "tax" }) {
  const [saved, setSaved] = useState<Account | null>(null);
  const [draft, setDraft] = useState<Account>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const bank = section === "bank";

  useEffect(() => {
    let current = true;
    organizerApi.getPayoutAccountFromServer().then(account => {
      if (!current) return;
      setSaved(account);
      setDraft(account || {});
    }).catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [retry]);

  if (loading) return <p role="status" className="app-text-muted">{t("Đang tải…")}</p>;
  if (failed) return <p role="alert" className="text-rose-600 dark:text-rose-400">
    {t("Không tải được thông tin tài khoản.")}
    <button className="ml-3 font-bold underline" onClick={() => { setFailed(false); setLoading(true); setRetry(retry + 1); }}>{t("Thử lại")}</button>
  </p>;

  const field = (key: keyof Account) => (value: string) => {
    setMessage("");
    setDraft(old => ({ ...old, [key]: value }));
  };
  const { accountHolder = "", accountNumber = "", bankName = "", bankBranch = "", businessType = "individual", taxName = "", taxAddress = "", taxCode = "" } = draft;
  const canSave = bank ? !!(accountHolder?.trim() && accountNumber?.trim() && bankName?.trim()) : !!(saved && taxName?.trim() && taxAddress?.trim());
  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const result = await organizerApi.savePayoutAccountForFinance(bank
        ? { accountHolder: accountHolder.trim(), accountNumber: accountNumber.trim(), bankName, bankBranch }
        : { businessType, taxName, taxAddress, taxCode });
      setSaved(result);
      setDraft(result);
      setEditing(false);
      setMessage(t("Đã lưu thông tin."));
    } catch {
      setMessage(t("Không lưu được thông tin. Vui lòng kiểm tra và thử lại."));
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-4 app-text-main">
    {bank && saved && !editing ? (
      <div className="space-y-5">
        {saved.verified ? <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900">
          <FiCheck className="size-10 rounded-full bg-emerald-600 p-2 text-white" />
          <strong>{t("Tài khoản đã được xác minh")}</strong>
        </div> : <p className="rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">{t("Đã lưu tài khoản, chưa xác minh.")}</p>}
        <dl className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border app-border px-4">
          {[[t("Ngân hàng"), saved.bankName], [t("Tên chủ tài khoản"), saved.accountHolder],
            [t("Số tài khoản"), saved.accountNumberMasked], [t("Chi nhánh ngân hàng"), saved.bankBranch],
            [t("Ngày xác minh"), saved.verified && saved.verifiedAt ? new Date(saved.verifiedAt).toLocaleDateString() : null]
          ].map(([label, value], index) => value && <div key={label} className="grid gap-1 py-3 text-sm sm:grid-cols-[40%_1fr] items-center">
            <dt className="app-text-muted">{label}</dt>
            <dd className="flex items-center gap-2 font-bold break-all">{index === 0 && <BankLogo value={value} />}{value}</dd>
          </div>)}
        </dl>
        <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-blue-400 px-4 py-2 text-sm font-bold text-blue-600 dark:text-blue-400"
          onClick={() => { setDraft({ ...saved, accountNumber: "" }); setMessage(""); setEditing(true); }}>
          <FiEdit2 />{t("Thay đổi tài khoản")}
        </button>
      </div>
    ) : <>
      <fieldset disabled={saving} className="min-w-0">
        <Step5PaymentInfo section={section} errors={{}} isSubmitting={saving}
          accountHolder={accountHolder || ""} setAccountHolder={field("accountHolder")}
          accountNumber={accountNumber || ""} setAccountNumber={field("accountNumber")}
          bankName={bankName || ""} setBankName={field("bankName")}
          bankBranch={bankBranch || ""} setBankBranch={field("bankBranch")}
          businessType={businessType || "individual"} setBusinessType={field("businessType")}
          taxName={taxName || ""} setTaxName={field("taxName")}
          taxAddress={taxAddress || ""} setTaxAddress={field("taxAddress")}
          taxCode={taxCode || ""} setTaxCode={field("taxCode")} />
      </fieldset>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {editing && <button disabled={saving} className="px-4 py-2 font-semibold" onClick={() => { setEditing(false); setMessage(""); }}>{t("Hủy")}</button>}
        <button disabled={saving || !canSave} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
          <FiSave />{saving ? t("Đang lưu…") : t("Lưu thông tin")}
        </button>
      </div>
    </>}
    {message && <p role="status" className="text-sm font-medium">{message}</p>}
    <div className="flex items-start gap-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 p-4 text-sm text-blue-900 dark:text-blue-200">
      <FiInfo className="mt-0.5 size-5 shrink-0" />
      {bank ? t("Chỉ nhập thông tin tài khoản nhận tiền. Không cung cấp mật khẩu hoặc mã OTP. Khi đổi tài khoản, bạn cần xác minh lại.")
        : !saved ? t("Hãy lưu tài khoản ngân hàng trước khi lưu thông tin hóa đơn trong hồ sơ.")
        : t("Thông tin xuất hóa đơn do bạn khai báo. Hãy kiểm tra kỹ trước khi lưu.")}
    </div>
  </div>;
}
