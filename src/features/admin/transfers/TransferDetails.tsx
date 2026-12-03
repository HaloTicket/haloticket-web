import { useCallback, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { Badge } from "@/components/common/Badge";
import { PATHS } from "@/routes/paths";
import { adminTransferApi, type TransferAction, type TransferGift, type TransferIssue, type TransferList, type TransferListing } from "@/services/adminTransferApi";
import { aiApi } from "@/services/aiApi";
import { actionLabel, actionNames, allowedActions, amount, issueDescription, issueLabel, standardDate, statusInfo, transferChangedEvent, type Translate } from "./transferPresentation";
import { useTransferRequest } from "./useTransferRequest";

export function TransferStatus({ status, kind, t }: { status: string; kind?: TransferList; t: Translate }) {
  const [vi, en, tone] = statusInfo(status, kind);
  return <Badge variant={tone} size="sm" className="whitespace-nowrap">{t(vi, en)}</Badge>;
}

function DetailsSection({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return <section className="blog-management-panel transfer-detail-section">
    <h3>{title}</h3>
    <dl>{rows.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value ?? "—"}</dd></div>)}</dl>
  </section>;
}

function ListingDetails({ row, t }: { row: TransferListing; t: Translate }) {
  const verified = (value?: boolean | null) => value == null ? "—" : value ? t("Đã xác minh", "Verified") : t("Chưa xác minh", "Not verified");
  return <>
    <DetailsSection title={t("Thông tin tin đăng", "Listing information")} rows={[
      [t("Mã tin đăng", "Listing code"), row.code],
      [t("Trạng thái", "Status"), <TransferStatus status={row.status} kind="listings" t={t} />],
      [t("Thời gian đăng", "Listed at"), standardDate(row.createdAt)],
      [t("Thời gian cập nhật", "Updated at"), standardDate(row.updatedAt)],
      [t("Thời hạn đăng bán", "Expires at"), standardDate(row.expiresAt)],
    ]} />
    <TicketDetails row={row} t={t} />
    <DetailsSection title={t("Người tham gia", "Participants")} rows={[
      [t("Người bán", "Seller"), row.seller], [t("Người mua", "Buyer"), row.buyer],
      ...(row.sellerVerified != null ? [[t("Xác minh người bán", "Seller verification"), verified(row.sellerVerified)] as [string, string]] : []),
      ...(row.buyerVerified != null ? [[t("Xác minh người mua", "Buyer verification"), verified(row.buyerVerified)] as [string, string]] : []),
    ]} />
    <DetailsSection title={t("Giao dịch và chính sách áp dụng", "Payment and applied policy")} rows={[
      [t("Giá gốc", "Original price"), amount(row.originalPrice)], [t("Giá đăng bán", "Listing price"), amount(row.price)],
      [t("Phí dịch vụ", "Service fee"), row.serviceFee != null ? amount(row.serviceFee) : row.feePercent == null ? "—" : row.feePercent + "%"],
      [t("Người bán thực nhận", "Seller proceeds"), amount(row.netAmount)],
      [t("Mã đơn hàng bán lại", "Resale order code"), row.transactionId],
      [t("Trạng thái thanh toán", "Payment status"), row.paymentStatus && <TransferStatus status={row.paymentStatus} t={t} />],
      [t("Phiên bản chính sách", "Policy version"), row.policyVersion],
      [t("Giá sàn", "Floor price"), amount(row.minPrice)], [t("Giá trần", "Ceiling price"), amount(row.maxPrice)],
    ]} />
  </>;
}

function TicketDetails({ row, t }: { row: TransferGift | TransferListing; t: Translate }) {
  return <DetailsSection title={t("Thông tin vé", "Ticket information")} rows={[
    [t("Mã vé", "Ticket codes"), row.ticketIds?.join(", ") || undefined],
    [t("Sự kiện", "Event"), row.eventTitle], [t("Ban tổ chức", "Organizer"), row.organizerName],
    [t("Suất diễn", "Showtime"), row.showtime], [t("Hạng vé", "Ticket tier"), row.ticketType],
    [t("Ghế", "Seat"), row.seat], [t("Trạng thái sử dụng", "Usage status"), row.ticketStatus],
  ]} />;
}

function GiftDetails({ row, t }: { row: TransferGift; t: Translate }) {
  return <>
    <DetailsSection title={t("Thông tin giao dịch", "Transfer information")} rows={[
      [t("Mã giao dịch", "Transfer code"), row.code], [t("Trạng thái", "Status"), <TransferStatus status={row.status} kind="gifts" t={t} />],
      [t("Người tặng", "Sender"), row.sender], [t("Người nhận", "Recipient"), row.recipient],
      [t("Yêu cầu xác minh", "Verification required"), row.requiresEkyc == null ? "—" : row.requiresEkyc ? t("Bắt buộc", "Required") : t("Không bắt buộc", "Optional")],
      [t("Xác minh người nhận", "Recipient verification"), row.recipientVerified == null ? "—" : row.recipientVerified ? t("Đã xác minh", "Verified") : t("Chưa xác minh", "Not verified")],
      [t("Số lần vé đã tặng", "Completed gifts"), row.giftCount],
      [t("Giới hạn số lần tặng", "Gift limit"), row.maxGiftCount === 0 ? t("Không giới hạn", "Unlimited") : row.maxGiftCount],
      [t("Thời gian gửi", "Sent at"), standardDate(row.createdAt)],
      [t("Thời hạn xác nhận", "Confirmation deadline"), standardDate(row.expiresAt)],
      [t("Thời gian hoàn tất", "Completed at"), standardDate(row.completedAt)],
      [t("Trạng thái quyền sở hữu", "Ownership status"), row.ownershipStatus === "RECIPIENT" ? t("Người nhận đang sở hữu", "Owned by the recipient")
        : row.ownershipStatus === "SENDER" ? t("Người tặng đang sở hữu", "Owned by the sender")
          : row.ownershipStatus === "OTHER_OWNER" ? t("Chủ sở hữu đã thay đổi", "Ownership has since changed") : undefined],
    ]} />
    <TicketDetails row={row} t={t} />
  </>;
}

function IssueDetails({ row, onRelated, t }: { row: TransferIssue; onRelated: (kind: TransferList, id: string) => void; t: Translate }) {
  const [analysis, setAnalysis] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(false);
  const linked = row.actionUrl?.startsWith(PATHS.ADMIN_RECONCILIATION + "?") || row.actionUrl === PATHS.ADMIN_RECONCILIATION;
  const related = row.referenceType === "LISTING" ? "listings" : row.referenceType === "GIFT" ? "gifts" : null;
  const referenceId = row.referenceId;
  async function analyze() {
    setAnalyzing(true);
    setError(false);
    try {
      const facts = [issueLabel(row.type, t), issueDescription(row, t),
        ...[row.severity, row.status, row.ticketStatus, row.transferStatus, row.paymentStatus].filter(Boolean).map((status) => {
          const [vi, en] = statusInfo(status!);
          return t(vi, en);
        })];
      const response = await aiApi.chatAdminAssistant(t(
        "Hãy đề xuất các bước Admin nên kiểm tra cho vấn đề chuyển nhượng vé sau. Chỉ sử dụng dữ kiện đã cho. Nêu rõ dữ kiện còn thiếu; không thực hiện thao tác và không kết luận có gian lận. Loại, mức độ, trạng thái: ",
        "Suggest what an administrator should inspect for this ticket transfer issue. Use only these facts. State what evidence is missing; do not take actions or conclude fraud occurred. Category, severity, status: ",
      ) + facts.join(" · "));
      setAnalysis(response.reply);
    } catch {
      setError(true);
    } finally {
      setAnalyzing(false);
    }
  }
  return <>
    <DetailsSection title={t("Thông tin vấn đề", "Issue information")} rows={[
      [t("Loại vấn đề", "Issue type"), issueLabel(row.type, t)],
      [t("Mô tả", "Description"), issueDescription(row, t)],
      [t("Giao dịch liên quan", "Related transfer"), row.referenceId],
      [t("Sự kiện", "Event"), row.eventTitle], [t("Ban tổ chức", "Organizer"), row.organizerName],
      [t("Thời gian phát hiện", "Detected at"), standardDate(row.detectedAt)],
      [t("Mức độ", "Severity"), <TransferStatus status={row.severity} t={t} />],
      [t("Trạng thái", "Status"), <TransferStatus status={row.status} t={t} />],
      ...(row.ticketStatus ? [[t("Trạng thái vé", "Ticket status"), <TransferStatus status={row.ticketStatus} t={t} />] as [string, ReactNode]] : []),
      ...(row.transferStatus ? [[t("Trạng thái giao dịch", "Transfer status"), <TransferStatus status={row.transferStatus} t={t} />] as [string, ReactNode]] : []),
      ...(row.paymentStatus ? [[t("Trạng thái thanh toán", "Payment status"), <TransferStatus status={row.paymentStatus} t={t} />] as [string, ReactNode]] : []),
    ]} />
    {linked && row.actionUrl && <Link to={row.actionUrl}
      className="blog-management-control blog-management-button transfer-link-button w-fit">
      {t("Mở đối soát đơn hàng", "Open order reconciliation")} <ArrowRight className="size-4" aria-hidden="true" />
    </Link>}
    {related && referenceId && <button type="button"
      onClick={() => onRelated(related, referenceId)} className="blog-management-control blog-management-button transfer-link-button w-fit">
      {related === "listings" ? t("Mở tin đăng liên quan", "Open the related listing") : t("Mở giao dịch tặng liên quan", "Open the related gift")}
      <ArrowRight className="size-4" aria-hidden="true" />
    </button>}
    <section className="blog-management-panel transfer-detail-section">
      <h3>{t("AI hỗ trợ phân tích", "AI analysis assistance")}</h3>
      <p className="text-xs app-text-muted">{t("Phân loại sự cố đến từ hệ thống nghiệp vụ. Gợi ý AI chỉ dùng để tham khảo.", "Issue classification comes from the transfer system. Use AI suggestions as guidance.")}</p>
      <button type="button" className="blog-management-control blog-management-button mt-3" disabled={analyzing} onClick={() => void analyze()}>
        <Sparkles className="size-4" aria-hidden="true" />{analyzing ? t("Đang phân tích…", "Analyzing…") : t("Gợi ý hướng xử lý", "Suggest next steps")}
      </button>
      {analysis && <p className="mt-3 whitespace-pre-wrap text-sm app-text-main">{analysis}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-300">{t("Trợ lý AI chưa phản hồi. Vui lòng thử lại.", "The AI assistant is unavailable. Try again.")}</p>}
    </section>
  </>;
}

export function TransferDetails({ kind, id, initialAction, onClose, onChange, onRelated, t }: {
  kind: TransferList; id: string; initialAction?: TransferAction; onClose: () => void;
  onChange: () => void; onRelated: (kind: TransferList, id: string) => void; t: Translate;
}) {
  const request = useCallback((signal: AbortSignal) => adminTransferApi.detail(kind, id, signal), [kind, id]);
  const { data, loading, failed, refresh } = useTransferRequest(request);
  const [action, setAction] = useState(initialAction);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const actions = data ? allowedActions(data) : [];
  const title = kind === "listings" ? t("Chi tiết tin đăng bán lại", "Resale listing details")
    : kind === "gifts" ? t("Chi tiết giao dịch tặng vé", "Gift transfer details") : t("Chi tiết vấn đề chuyển nhượng", "Transfer issue details");
  async function confirm() {
    if (!action || !actions.includes(action) || !reason.trim() || pending) return;
    setPending(true);
    try {
      await adminTransferApi.act(kind, id, action, reason.trim());
      toast.success(t("Đã cập nhật giao dịch chuyển nhượng.", "The transfer was updated."));
      setAction(undefined);
      setReason("");
      refresh();
      onChange();
      window.dispatchEvent(new Event(transferChangedEvent));
    } catch {
      toast.error(t("Không thể cập nhật. Tải lại chi tiết và kiểm tra trạng thái trước khi thử lại.", "Update failed. Refresh the details and check the status before retrying."));
      refresh();
    } finally {
      setPending(false);
    }
  }
  return <>
    <Dialog.Root open onOpenChange={(open) => { if (!open && !pending && !(action && actions.includes(action))) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="transfer-detail fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l app-border app-bg-card shadow-xl focus:outline-none">
          <header className="flex items-center justify-between gap-3 border-b app-border p-4">
            <div><Dialog.Title className="font-bold app-text-main">{title}</Dialog.Title>
              <Dialog.Description className="text-xs app-text-muted">{data && ("code" in data ? data.code : issueLabel(data.type, t))}</Dialog.Description></div>
            <Dialog.Close className="blog-management-icon" aria-label={t("Đóng", "Close")} disabled={pending}><X className="size-4" aria-hidden="true" /></Dialog.Close>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {loading && !data && <p role="status" className="text-sm app-text-muted">{t("Đang tải chi tiết…", "Loading details…")}</p>}
            {failed && <div role="alert"><p className="mb-2 text-sm app-text-main">{t("Không tải được chi tiết.", "Could not load details.")}</p>
              <button type="button" className="blog-management-control blog-management-button" onClick={refresh}>{t("Thử lại", "Retry")}</button></div>}
            {data && <>
              {"type" in data ? <IssueDetails row={data} onRelated={onRelated} t={t} /> : "canCancel" in data ? <GiftDetails row={data} t={t} /> : <ListingDetails row={data} t={t} />}
              <section className="blog-management-panel transfer-detail-section">
                <h3>{t("Lịch sử hoạt động", "Activity history")}</h3>
                {data.history?.length ? <ol className="space-y-2">{data.history.map(({ action: name, at, reason: note, actor }, index) => <li key={name + at + index} className="border-t app-border pt-2 text-sm">
                  <span className="font-semibold app-text-main">{actionLabel(name, t)}</span>
                  <span className="ml-2 app-text-muted">{standardDate(at)}</span>
                  {actor && <span className="ml-2 app-text-muted">{actor}</span>}
                  {note && <p className="app-text-muted">{note}</p>}
                </li>)}</ol> : <p className="text-xs app-text-muted">{t("Chưa có lịch sử.", "No recorded activity.")}</p>}
              </section>
            </>}
          </div>
          {actions.length > 0 && <footer className="flex flex-wrap justify-end gap-2 border-t app-border p-4">
            {actions.map((name) => <button key={name} type="button" disabled={loading} className="blog-management-control blog-management-button"
              onClick={() => setAction(name)}>{t(...actionNames[name])}</button>)}
          </footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {action && actions.includes(action) && <AdminConfirmModal title={t(...actionNames[action])}
      confirmText={t("Xác nhận", "Confirm")} cancelText={t("Hủy", "Cancel")} pending={pending}
      isDanger={action === "remove" || action === "pause" || action === "cancel"} confirmDisabled={!reason.trim()}
      onClose={() => { setReason(""); setAction(undefined); }} onConfirm={() => void confirm()}>
      <label className="grid gap-2 text-sm font-semibold app-text-main">{t("Lý do", "Reason")}
        <textarea className="blog-management-control min-h-24 w-full" required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
    </AdminConfirmModal>}
  </>;
}
