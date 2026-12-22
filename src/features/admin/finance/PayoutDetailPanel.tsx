import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { AdminModal } from "@/components/admin/AdminModal";
import { Badge } from "@/components/common/Badge";
import { ModerationCard } from "@/features/admin/components/ModerationCard";
import { payoutApi } from "@/services/payoutApi";
import type { AdminPayoutDetail, AdminPayoutRow } from "@/types";
import { dateTime, money, payoutStatus, requestTypeLabel } from "./adminPayoutPresentation";

const button = "blog-management-control blog-management-button";
const primaryButton = `${button} blog-management-create`;
const actions = {
  APPROVE: {
    label: "Phê duyệt yêu cầu", title: "Phê duyệt yêu cầu rút tiền", confirm: "Xác nhận phê duyệt",
    subtitle: "Kiểm tra yêu cầu và tài khoản nhận trước khi duyệt. Việc duyệt không chuyển tiền.",
    success: "Đã phê duyệt yêu cầu rút tiền.",
  },
  DISPUTE: {
    label: "Tạm giữ để kiểm tra", title: "Tạm giữ yêu cầu rút tiền", confirm: "Xác nhận tạm giữ",
    reason: "Lý do tạm giữ", success: "Đã tạm giữ yêu cầu để kiểm tra.",
  },
  REJECT: {
    label: "Từ chối yêu cầu", title: "Từ chối yêu cầu rút tiền", confirm: "Xác nhận từ chối",
    reason: "Lý do từ chối", success: "Đã từ chối yêu cầu.",
  },
  RECORD_TRANSFER: {
    label: "Xác nhận chuyển tiền", title: "Ghi nhận kết quả chuyển tiền", confirm: "Xác nhận đã chuyển",
    subtitle: "Chỉ xác nhận sau khi ngân hàng báo giao dịch thành công.",
    success: "Đã ghi nhận giao dịch chuyển thủ công thành công.",
  },
} as const;
type PayoutAction = keyof typeof actions;
const actionKeys: PayoutAction[] = ["APPROVE", "RECORD_TRANSFER", "DISPUTE", "REJECT"];
const vietnamOffsetMs = 7 * 60 * 60 * 1000;
const transferTimestamp = () => new Date(Date.now() + vietnamOffsetMs).toISOString().replace("Z", "+07:00");

function receiptLink(value?: string) {
  try {
    if (!value) return undefined;
    const link = new URL(value);
    return ["http:", "https:"].includes(link.protocol) ? link.href : undefined;
  } catch {
    return undefined;
  }
}

function DetailField({ label, children }: { label: string; children?: ReactNode }) {
  return <div className="min-w-0">
    <dt className="text-xs app-text-muted">{label}</dt>
    <dd className="mt-1 break-words text-sm font-semibold app-text-main">{children || "—"}</dd>
  </div>;
}

function TransferQr({ id, amount }: { id: string; amount: number }) {
  const { t } = useTranslation();
  const [qr, setQr] = useState<Awaited<ReturnType<typeof payoutApi.getTransferQr>>>();
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    payoutApi.getTransferQr(id).then(value => {
      if (!active) return;
      if (value.amount !== amount) setFailure("Số tiền đã thay đổi. Hãy tải lại chi tiết yêu cầu.");
      else setQr(value);
    }).catch(error => {
      if (!active) return;
      const status = error?.response?.status;
      if (status === 409) setFailure("Trạng thái yêu cầu hoặc tài khoản đã thay đổi. Hãy kiểm tra lại trước khi chuyển tiền.");
      else if (status === 422) setFailure("Ngân hàng, số tài khoản hoặc số tiền chưa phù hợp để tạo VietQR.");
      else setFailure("Không tải được VietQR. Vui lòng thử lại.");
    });
    return () => { active = false; };
  }, [id, amount, attempt]);

  if (failure) return <div role="alert" className="space-y-2 text-sm app-text-main">
    <p>{t(failure)}</p>
    <button type="button" className={button} onClick={() => { setFailure(""); setAttempt(n => n + 1); }}>{t("Thử lại")}</button>
  </div>;
  if (!qr || qr.amount !== amount) return <p role="status" className="app-text-muted">{t("Đang tải VietQR…")}</p>;
  return <div className="flex flex-col items-center gap-4 rounded-xl border app-border p-3 sm:flex-row">
    <img className="w-48 max-w-full shrink-0 rounded-lg bg-white" width="192" height="192"
      src={`data:image/png;base64,${qr.png}`} alt={t("VietQR chuyển tiền cho Ban tổ chức")} />
    <div className="min-w-0 space-y-2 text-sm app-text-main">
      <p className="font-bold app-text-brand">{t("Quét VietQR để chuyển tiền")}</p>
      <p className="app-text-muted">{t("Nội dung chuyển khoản")}</p>
      <p className="break-all font-mono font-semibold">{qr.memo}</p>
      <p>{t("Đối chiếu tên người nhận và số tiền trên ứng dụng ngân hàng trước khi chuyển.")}</p>
    </div>
  </div>;
}

export function PayoutDetailPanel({ id, row, onBack, onRefresh }: {
  id: string;
  row?: AdminPayoutRow;
  onBack: () => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<AdminPayoutDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<PayoutAction>();
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState("");
  const [verification, setVerification] = useState("");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    let active = true;
    payoutApi.getAdminPayout(id).then(value => { if (active) setDetail(value); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, revision]);

  const reload = () => {
    setError(false);
    setLoading(true);
    setRevision(value => value + 1);
  };
  const back = <button type="button" className={button} onClick={onBack} disabled={pending || verifying}>
    <ArrowLeft size={16} aria-hidden="true" />{t("Quay lại danh sách")}
  </button>;
  const errorCard = error && <div role="alert" className="blog-management-panel flex flex-wrap items-center gap-2 p-3 text-sm">
    <span>{t("Không tải được chi tiết yêu cầu.")}</span>
    <button type="button" className={button} onClick={reload}>{t("Thử lại")}</button>
  </div>;
  const payout = detail ?? row;
  if (!payout) return <section className="space-y-3">{back}{loading && <p role="status">{t("Đang tải chi tiết…")}</p>}{errorCard}</section>;

  const eventName = payout.eventName?.trim() || row?.eventName?.trim() || t("Chưa có tên sự kiện");
  const organizerName = payout.organizerName?.trim() || row?.organizerName?.trim() || t("Chưa có tên ban tổ chức");
  const status = payoutStatus(payout.status);
  const account = detail?.accountSnapshot;
  const checks = detail?.checks ?? [];
  const decisionReason = payout.disputeReason || payout.publicReason || detail?.rejectionReason;
  const current = detail && !loading && !error;
  const canRecord = payout.status === "APPROVED" || payout.status === "PROCESSING";
  const canVerify = current && detail.allowedActions?.includes("VERIFY_ACCOUNT");
  const available = current ? actionKeys.filter(key =>
    ((key !== "APPROVE" && key !== "RECORD_TRANSFER") || payout.payoutAccountVerified === true) &&
    (key === "RECORD_TRANSFER" ? canRecord : payout.status === "PENDING") && detail.allowedActions?.includes(key),
  ) : [];
  const activeAction = action && available.includes(action) ? actions[action] : undefined;
  const settled = payout.status === "COMPLETED";
  const submittedTime = Date.parse(payout.createdAt);
  // Older clients sent UTC to a backend that saved the local part without its offset.
  const ambiguousTransferTime = settled && !!payout.transferredAt && Date.parse(payout.transferredAt) < submittedTime;
  const recordedAt = ambiguousTransferTime && Date.parse(payout.updatedAt) >= submittedTime ? payout.updatedAt : undefined;
  const timeline = (payout.timeline ?? []).map(entry => entry.status === "COMPLETED" && recordedAt
    ? { ...entry, occurredAt: recordedAt }
    : entry).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const transferReference = payout.transferReference || payout.transactionReference;
  const transferReceipt = receiptLink(payout.receiptUrl || payout.transferReceiptUrl);

  const openAction = (key: PayoutAction) => {
    setReason("");
    setReference("");
    setReceipt("");
    setAction(key);
  };

  const submitAction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!action || !activeAction || pending || verifying) return;
    if ("reason" in activeAction && !reason.trim()) return;
    if (action === "RECORD_TRANSFER" && !reference.trim()) return;
    const receiptUrl = receiptLink(receipt.trim());
    if (action === "RECORD_TRANSFER" && receipt.trim() && !receiptUrl) {
      toast.error(t("Biên nhận cần là một liên kết hợp lệ."));
      return;
    }
    setPending(true);
    try {
      switch (action) {
        case "APPROVE": await payoutApi.approvePayout(id); break;
        case "DISPUTE": await payoutApi.disputePayout(id, reason.trim()); break;
        case "REJECT": await payoutApi.rejectAdminPayout(id, reason.trim()); break;
        case "RECORD_TRANSFER":
          await payoutApi.recordAdminDisbursement(id, { reference: reference.trim(), transferredAt: transferTimestamp(), receiptUrl });
          break;
      }
      toast.success(t(activeAction.success));
      setAction(undefined);
      onRefresh();
      if (action === "APPROVE") reload();
      else onBack();
    } catch {
      toast.error(t("Không thể xử lý yêu cầu. Vui lòng kiểm tra lại trạng thái."));
      onRefresh();
      reload();
    } finally {
      setPending(false);
    }
  };

  const verifyAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!current || pending || verifying || !payout.organizerUserId || !verification.trim()) return;
    setVerifying(true);
    try {
      await payoutApi.verifyAdminPayoutAccount(payout.organizerUserId, verification.trim(), id);
      toast.success(t("Đã lưu tham chiếu xác minh tài khoản."));
      setVerification("");
      onRefresh();
      reload();
    } catch {
      toast.error(t("Không thể ghi nhận xác minh tài khoản. Kiểm tra quyền và mã tham chiếu."));
    } finally {
      setVerifying(false);
    }
  };

  const accountFields = account && (
    <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
      <DetailField label={t("Ngân hàng")}>{account.bankName}</DetailField>
      <DetailField label={t("Chủ tài khoản")}>{account.accountHolder}</DetailField>
      <DetailField label={t("Số tài khoản")}><span className="tabular-nums">{account.accountNumberMasked || "—"}</span></DetailField>
    </dl>
  );
  const noAccount = <p className="text-sm app-text-muted">{t("Chưa có thông tin tài khoản nhận gắn với yêu cầu này.")}</p>;

  return (
    <section className="space-y-3" aria-busy={loading}>
      <div className="flex flex-wrap items-center gap-3">
        {back}
        <span className="min-w-0 break-all text-xs app-text-muted" title={id}>
          {t("Mã yêu cầu")} <span className="font-mono font-semibold app-text-main">{id}</span>
        </span>
      </div>
      {errorCard}

      <div className="blog-management-panel flex flex-wrap items-start justify-between gap-4 p-4">
        <div className="min-w-0 space-y-1.5">
          <Badge variant={status.tone} className={status.accent}>{t(status.label)}</Badge>
          <h2 className="break-words text-lg font-extrabold tracking-tight app-text-main sm:text-xl">{eventName}</h2>
          <p className="break-words text-sm app-text-muted">{organizerName}</p>
        </div>
        <div className="space-y-1">
          <span className="block text-xs app-text-muted">{t(settled ? "Số tiền đã chi trả" : "Số tiền yêu cầu")}</span>
          <strong className={`block text-xl font-extrabold tabular-nums sm:text-2xl ${settled ? "text-(--color-success)" : "app-text-main"}`}>
            {money(payout.netAmount)}
          </strong>
        </div>
      </div>

      {loading && <p role="status" className="text-sm app-text-muted">{t("Đang tải chi tiết…")}</p>}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-3">
          <ModerationCard title={t("Thông tin yêu cầu")}>
            <dl className="grid gap-x-4 gap-y-3 p-4 sm:grid-cols-2">
              <DetailField label={t("Loại yêu cầu")}>{t(requestTypeLabel(payout.requestType))}</DetailField>
              <DetailField label={t("Ngày gửi")}>{dateTime(payout.createdAt)}</DetailField>
              {payout.eventId && <DetailField label={t("Mã sự kiện")}>{payout.eventId}</DetailField>}
              {payout.updatedAt && <DetailField label={t("Cập nhật lần cuối")}>{dateTime(payout.updatedAt)}</DetailField>}
            </dl>
          </ModerationCard>

          <ModerationCard title={t("Lịch sử xử lý")}>
            <div className="p-4">
              {timeline.length > 0 ? (
                <ol className="space-y-4 border-s app-border ps-4">
                  {timeline.map((entry, index) => (
                    <li key={`${entry.status}-${entry.occurredAt}-${index}`} className="relative space-y-1 text-sm">
                      <span className="absolute -start-[1.3rem] top-1.5 size-2 rounded-full border app-border app-bg-subnav" aria-hidden="true" />
                      <p className="font-semibold app-text-main">{t(entry.status === "COMPLETED" && recordedAt ? "Ghi nhận đã chi trả" : payoutStatus(entry.status).label)}</p>
                      <p className="text-xs app-text-muted">{dateTime(entry.occurredAt)}</p>
                      {entry.publicMessage && <p className="break-words app-text-muted">{entry.publicMessage}</p>}
                    </li>
                  ))}
                </ol>
              ) : <p className="text-sm app-text-muted">{t("Chưa có lịch sử trạng thái.")}</p>}
            </div>
          </ModerationCard>

          {checks.length > 0 && (
            <ModerationCard title={t("Điều kiện xử lý")}>
              <ul className="space-y-3 p-4">
                {checks.map(check => <li key={check.code} className="text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold app-text-main">{check.label}</span>
                    <Badge variant={check.passed ? "success" : "warning"}>{t(check.passed ? "Đạt" : "Chưa đạt")}</Badge>
                  </div>
                  {check.detail && <p className="mt-1 break-words text-xs app-text-muted">{check.detail}</p>}
                </li>)}
              </ul>
            </ModerationCard>
          )}
        </div>

        <aside className="min-w-0 space-y-3">
          <ModerationCard title={t("Thông tin chi trả")}>
            <dl className="grid gap-x-4 gap-y-3 p-4 sm:grid-cols-2">
              <DetailField label={t("Doanh thu gộp ghi nhận")}>{money(payout.grossAmount)}</DetailField>
              <DetailField label={t("Phí nền tảng")}>{money(payout.platformFee)}</DetailField>
              {settled && <>
                <DetailField label={t(recordedAt ? "Ghi nhận chi trả lúc" : "Thời điểm chuyển tiền")}>
                  {dateTime(recordedAt ?? payout.transferredAt)}
                </DetailField>
                {recordedAt && <DetailField label={t("Giờ chuyển lưu trong hồ sơ cũ")}>
                  {dateTime(payout.transferredAt)}
                </DetailField>}
                <DetailField label={t("Mã giao dịch ngân hàng")}>{transferReference}</DetailField>
                {transferReceipt && (
                  <DetailField label={t("Biên nhận")}>
                    <a href={transferReceipt} rel="noreferrer" target="_blank" className="app-text-brand underline">{t("Xem biên nhận")}</a>
                  </DetailField>
                )}
              </>}
            </dl>
          </ModerationCard>

          {detail && (
            <ModerationCard title={t("Tài khoản nhận lúc gửi yêu cầu")}>
              <div className="space-y-3 p-4">
                {accountFields || noAccount}
                {payout.payoutAccountVerified !== undefined && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t app-border pt-3 text-xs app-text-muted">
                    <span>{t("Xác minh tài khoản hiện tại của BTC")}</span>
                    <Badge variant={payout.payoutAccountVerified ? "success" : "warning"}>
                      {t(payout.payoutAccountVerified ? "Đã xác minh" : "Chưa xác minh")}
                    </Badge>
                  </div>
                )}
                {current && payout.payoutAccountVerified === false && !canVerify && (payout.status === "PENDING" || canRecord) && (
                  <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{t("Tài khoản đã thay đổi hoặc thiếu thông tin. Không thể duyệt hoặc chi trả theo yêu cầu này.")}</p>
                )}
                {canVerify && payout.payoutAccountVerified === false && payout.organizerUserId && (
                  <form className="space-y-2" onSubmit={verifyAccount}>
                    <p className="text-sm app-text-muted">{t("Đối chiếu ngân hàng, số tài khoản và tên người nhận với chứng từ ngân hàng trước khi nhập mã tham chiếu.")}</p>
                    <label className="blog-filter-date">{t("Mã tham chiếu xác minh")}
                      <input className="blog-management-control w-full" maxLength={200} value={verification} onChange={event => setVerification(event.target.value)} />
                    </label>
                    <button type="submit" className={primaryButton} disabled={pending || verifying || !verification.trim()}>
                      {t(verifying ? "Đang lưu…" : "Ghi nhận đã xác minh")}
                    </button>
                  </form>
                )}
              </div>
            </ModerationCard>
          )}

          {(available.length > 0 || decisionReason) && (
            <ModerationCard title={t("Xử lý yêu cầu")}>
              <div className="space-y-2 p-4">
                {decisionReason && <p className="break-words text-sm app-text-main">{decisionReason}</p>}
                {available.map(key => <button key={key} type="button" disabled={pending || verifying} onClick={() => openAction(key)}
                  className={`${key === "APPROVE" || key === "RECORD_TRANSFER" ? primaryButton : button} w-full justify-center ${key === "REJECT" ? "text-(--color-danger)" : ""}`}>
                  {t(actions[key].label)}
                </button>)}
              </div>
            </ModerationCard>
          )}
        </aside>
      </div>

      {activeAction && (
        <AdminModal title={t(activeAction.title)} subtitle={"subtitle" in activeAction ? t(activeAction.subtitle) : eventName}
          onClose={() => setAction(undefined)} pending={pending} maxWidth="xl">
          <form className="space-y-4" onSubmit={submitAction}>
            <div className="space-y-2 rounded-lg app-bg-subnav p-3">
              <p className="break-words text-sm font-bold app-text-main">{eventName}</p>
              <p className="text-sm tabular-nums app-text-main">{t("Số tiền yêu cầu")} <strong>{money(payout.netAmount)}</strong></p>
            </div>
            {(action === "APPROVE" || action === "RECORD_TRANSFER") && (accountFields || noAccount)}
            {"reason" in activeAction && (
              <label className="blog-filter-date">{t(activeAction.reason)}
                <textarea required rows={3} value={reason} onChange={event => setReason(event.target.value)}
                  className="w-full rounded-lg border app-border app-bg-card p-2.5 text-sm app-text-main" />
              </label>
            )}
            {action === "RECORD_TRANSFER" && (
              <>
                <TransferQr id={id} amount={Number(payout.netAmount)} />
                <label className="blog-filter-date">{t("Mã giao dịch ngân hàng")}
                  <input required value={reference} onChange={event => setReference(event.target.value)}
                    className="blog-management-control w-full" />
                </label>
                <label className="blog-filter-date">{t("Liên kết biên nhận (không bắt buộc)")}
                  <input type="url" value={receipt} onChange={event => setReceipt(event.target.value)}
                    className="blog-management-control w-full" placeholder="https://…" />
                </label>
              </>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t app-border pt-3">
              <button type="button" className={button} disabled={pending} onClick={() => setAction(undefined)}>{t("Hủy")}</button>
              <button type="submit" className={primaryButton}
                disabled={pending || ("reason" in activeAction && !reason.trim()) || (action === "RECORD_TRANSFER" && !reference.trim())}>
                {t(pending ? "Đang lưu…" : activeAction.confirm)}
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </section>
  );
}
