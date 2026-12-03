import { useCallback, useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { Gift, Repeat2, Save } from "lucide-react";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { adminTransferApi, type TransferPolicy, type TransferPolicyImpact } from "@/services/adminTransferApi";
import { amount, parseTransferPolicy, standardDate, type DraftForm, type NumberField, type Translate } from "./transferPresentation";
import { useTransferRequest } from "./useTransferRequest";

function toForm(policy: TransferPolicy): DraftForm {
  return {
    resaleEnabled: policy.resaleEnabled, minResalePercent: String(policy.minResalePercent), maxResalePercent: String(policy.maxResalePercent),
    maxServiceFeePercent: String(policy.maxServiceFeePercent), giftEnabled: policy.giftEnabled,
    requireGiftEkyc: policy.requireGiftEkyc, maxGiftCount: String(policy.maxGiftCount),
  };
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <label className="transfer-switch-row"><span>{label}</span><input className="transfer-switch" type="checkbox" role="switch"
    checked={checked} onChange={(event) => onChange(event.target.checked)} /></label>;
}

export function TransferPolicyTab({ t }: { t: Translate }) {
  const request = useCallback((signal: AbortSignal) => adminTransferApi.policy(signal), []);
  const { data, loading, failed, refresh } = useTransferRequest(request);
  if (loading) return <div className="blog-management-panel p-5 text-sm app-text-muted" role="status">{t("Đang tải chính sách…", "Loading policy…")}</div>;
  if (failed || !data) return <section className="blog-management-panel p-5" role="alert">
    <p className="mb-3 text-sm app-text-main">{t("Không tải được chính sách chuyển nhượng.", "Could not load the transfer policy.")}</p>
    <button className="blog-management-control blog-management-button" type="button" onClick={refresh}>{t("Thử lại", "Retry")}</button>
  </section>;
  return <PolicyForm key={data.version} policy={data} refresh={refresh} t={t} />;
}

function PolicyForm({ policy, refresh, t }: { policy: TransferPolicy; refresh: () => void; t: Translate }) {
  const [baseline, setBaseline] = useState(policy);
  const [form, setForm] = useState(() => toForm(policy));
  const [busy, setBusy] = useState(false);
  const [impact, setImpact] = useState<TransferPolicyImpact>();
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(baseline));
  const draft = parseTransferPolicy(form);
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  const update = <K extends keyof DraftForm>(key: K, value: DraftForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setError("");
  };
  async function preview() {
    if (!draft || !dirty || busy) return;
    setBusy(true);
    setError("");
    try {
      setImpact(await adminTransferApi.impact(draft, baseline.version));
    } catch {
      setError(t("Không kiểm tra được tác động. Nếu chính sách đã thay đổi, hãy tải bản mới.", "Could not check the impact. If the policy has changed, reload the current version."));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!draft || !impact || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await adminTransferApi.save(draft, baseline.version);
      setBaseline(updated);
      setForm(toForm(updated));
      setImpact(undefined);
      toast.success(t("Đã lưu chính sách chuyển nhượng.", "The transfer policy has been saved."));
    } catch {
      setImpact(undefined);
      setError(t("Không thể lưu. Kiểm tra giá trị và phiên bản chính sách trước khi thử lại.", "Save failed. Check the values and policy version before trying again."));
    } finally {
      setBusy(false);
    }
  }

  const numberField = (key: NumberField, label: string, hint: string, max: number) => <label className="transfer-policy-field">
    <span><strong>{label}</strong><small>{hint}</small></span>
    <span className="transfer-number"><input className="blog-management-control" type="number" min={0} max={max}
      step={key === "maxGiftCount" ? 1 : 0.001} value={form[key]} onChange={(event) => update(key, event.target.value)} />
      {key !== "maxGiftCount" && <span aria-hidden="true">%</span>}</span>
  </label>;
  const original = 400000;
  const lower = draft ? Math.round(original * draft.minResalePercent / 100) : undefined;
  const upper = draft ? Math.round(original * draft.maxResalePercent / 100) : undefined;
  const narrower = lower !== undefined && upper !== undefined
    ? [Math.round(lower + (upper - lower) / 4), Math.round(upper - (upper - lower) / 4)] : [];
  return <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void preview(); }}>
    <fieldset className="transfer-policy-grid" disabled={busy}>
      <section className="blog-management-panel transfer-policy-card">
        <h2><Repeat2 className="size-5 app-text-brand" aria-hidden="true" />{t("Chính sách bán lại vé", "Ticket resale policy")}</h2>
        <p>{t("Thiết lập quyền và giới hạn để Ban tổ chức cấu hình bán lại vé cho từng sự kiện.", "Set the permissions and limits organizers use to configure resale for each event.")}</p>
        <Switch checked={form.resaleEnabled} onChange={(value) => update("resaleEnabled", value)}
          label={t("Cho phép bán lại vé trên toàn hệ thống", "Allow resale across the platform")} />
        {numberField("minResalePercent", t("Giới hạn dưới của giá bán lại", "Minimum resale price limit"),
          t("BTC không được đặt giá sàn thấp hơn tỷ lệ này so với giá gốc.", "Organizers cannot set a floor below this percentage of the original price."), 9999.999)}
        {numberField("maxResalePercent", t("Giới hạn trên của giá bán lại", "Maximum resale price limit"),
          t("BTC không được đặt giá trần cao hơn tỷ lệ này so với giá gốc.", "Organizers cannot set a ceiling above this percentage of the original price."), 9999.999)}
        {numberField("maxServiceFeePercent", t("Phí dịch vụ tối đa", "Maximum service fee"),
          t("Mức phí cao nhất BTC được phép đặt cho giao dịch bán lại.", "The highest service fee an organizer may set for resale."), 100)}
      </section>
      <section className="blog-management-panel transfer-policy-card">
        <h2><Gift className="size-5 text-violet-600 dark:text-violet-300" aria-hidden="true" />{t("Chính sách tặng vé", "Ticket gifting policy")}</h2>
        <p>{t("Thiết lập quyền và giới hạn tặng vé trên toàn hệ thống.", "Set gifting permissions and limits across the platform.")}</p>
        <Switch checked={form.giftEnabled} onChange={(value) => update("giftEnabled", value)}
          label={t("Cho phép tặng vé trên toàn hệ thống", "Allow gifting across the platform")} />
        <Switch checked={form.requireGiftEkyc} onChange={(value) => update("requireGiftEkyc", value)}
          label={t("Bắt buộc xác minh người nhận (eKYC)", "Require recipient identity verification (eKYC)")} />
        {numberField("maxGiftCount", t("Số lần tặng tối đa cho mỗi vé", "Maximum gifts per ticket"),
          t("Chỉ tính giao dịch tặng vé hoàn tất. Nhập 0 nếu không giới hạn.", "Counts completed gifts. Enter 0 for unlimited."), 100)}
      </section>
    </fieldset>
    {draft && <section className="blog-management-panel transfer-policy-example">
      <h2>{t("Ví dụ với vé giá gốc", "Example for a ticket originally priced at")} {amount(original)}</h2>
      <div><div><span>{t("Khoảng giá Admin cho phép", "Platform-allowed range")}</span>
        <strong>{amount(lower)} – {amount(upper)}</strong></div>
        <div><span>{t("Ví dụ khoảng giá BTC áp dụng", "Example organizer price range")}</span>
          <strong>{amount(narrower[0])} – {amount(narrower[1])}</strong></div></div>
    </section>}
    {!draft && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{t("Kiểm tra giới hạn giá, phí dịch vụ và số lần tặng.", "Check the resale price limits, service fee and gift limit.")}</p>}
    {error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm app-text-main">
      <p>{error}</p>
      <button type="button" className="blog-management-control blog-management-button" onClick={() => {
        if (window.confirm(t("Tải lại chính sách và bỏ thay đổi chưa lưu?", "Reload policy and discard unsaved changes?"))) refresh();
      }}>{t("Tải lại chính sách", "Reload policy")}</button>
    </div>}
    <footer className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs app-text-muted">{t("Phiên bản", "Version")} {baseline.version}
        {baseline.updatedAt && " · " + standardDate(baseline.updatedAt)}
        {baseline.updatedBy && " · " + baseline.updatedBy}</p>
      <button type="submit" className="blog-management-control blog-management-button blog-management-create"
        disabled={!draft || !dirty || busy}><Save className="size-4" aria-hidden="true" />
        {busy ? t("Đang xử lý…", "Working…") : t("Lưu thay đổi", "Save changes")}</button>
    </footer>
    {impact && <AdminConfirmModal title={t("Xác nhận cập nhật chính sách", "Confirm policy update")}
      subtitle={t("Kiểm tra phạm vi ảnh hưởng trước khi áp dụng.", "Review the impact before applying the change.")}
      isDanger={false} pending={busy} confirmText={t("Xác nhận lưu", "Confirm save")} cancelText={t("Hủy", "Cancel")}
      onClose={() => setImpact(undefined)} onConfirm={() => void save()}>
      <dl className="space-y-2 text-sm app-text-main">
        {([
          [impact.affectedEvents, t("Sự kiện có cấu hình cần cập nhật", "Events with settings to update")],
          [impact.activeListings, t("Tin đăng đang hoạt động bị ảnh hưởng", "Affected active listings")],
          [impact.reservedListings, t("Tin đăng đang giữ bị ảnh hưởng", "Affected reserved listings")],
          [impact.paymentInProgress, t("Giao dịch đang thanh toán hoặc chuyển vé", "Payments or transfers in progress")],
          [impact.pendingGifts, t("Yêu cầu tặng đang chờ bị ảnh hưởng", "Affected pending gift requests")],
        ] as [number | undefined, string][]).map(([value, label]) => <div key={label} className="flex items-center justify-between gap-3">
          <dt>{label}</dt><dd className="font-semibold">{value ?? t("Chưa có dữ liệu", "Unavailable")}</dd></div>)}
      </dl>
      <p className="mt-3 text-xs app-text-muted">{t("Các lượt giữ vé và giao dịch thanh toán hiện có tiếp tục theo điều khoản đã ghi nhận.", "Existing reservations and payments continue under their recorded terms.")}</p>
    </AdminConfirmModal>}
    {blocker.state === "blocked" && <AdminConfirmModal title={t("Chính sách có thay đổi chưa lưu", "Unsaved policy changes")}
      subtitle={t("Rời trang sẽ bỏ các thay đổi này.", "Leaving this page will discard those changes.")}
      confirmText={t("Rời trang", "Leave page")} cancelText={t("Ở lại", "Stay")}
      onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()} />}
  </form>;
}
