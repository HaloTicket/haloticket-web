import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { eventApi } from "@/services/eventApi";
import { aiApi } from "@/services/aiApi";
import { getAiErrorMessage } from "@/utils/aiErrors";
import { FiZap, FiRefreshCw } from "react-icons/fi";
import type { ApprovalEventItem } from "@/types";
import type { AiRiskScoreResponse, RiskReasonItem } from "@/types/ai";
import { FLAG_FIELDS, buildRejectionNotes, quotesFromRisk, type FlaggedQuote } from "@/utils/rejectionFeedback";

/** Các lý do được tính (có phát hiện và trọng số lớn hơn 0), mỗi lý do một dòng; nếu không có thì dùng danh sách `reasons` dạng chuỗi thuần. */
function reasonLines(score: AiRiskScoreResponse): string[] {
  const items = (score.reason_items ?? []).filter((item) => item.status !== "not_assessed" && item.weight > 0 && item.message.trim());
  if (items.length > 0) return items.map((item) => item.message.trim());
  return (score.reasons ?? []).filter((reason) => reason.trim());
}

/** Props của cụm thao tác duyệt sự kiện: sự kiện đang xét, callback sau khi thành công và các mục rủi ro làm bằng chứng. */
interface EventApprovalActionsProps {
  event: ApprovalEventItem;
  onSuccess: () => void;
  riskItems?: RiskReasonItem[];
}

/** Cụm nút phê duyệt, từ chối hoặc hoàn tác phê duyệt một sự kiện, kèm hộp thoại xác nhận, lý do, các mục bị đánh dấu và đoạn trích gửi cho ban tổ chức. */
export function EventApprovalActions({ event, onSuccess, riskItems }: EventApprovalActionsProps) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"approve" | "reject" | "changes" | "revert" | null>(null);
  const [reason, setReason] = useState<string>("");
  const [notes, setNotes] = useState("");
  // các mục và đoạn trích ban đầu lấy từ bằng chứng rủi ro, sau khi quản trị viên chỉnh sửa thì do họ quyết định
  const candidateQuotes = quotesFromRisk(riskItems);
  const hasEvidence = (riskItems ?? []).some((item) => item.status !== "not_assessed" && item.weight > 0 && (item.evidence?.length ?? 0) > 0);
  const defaultFlags = candidateQuotes.length > 0 ? ["title"] : hasEvidence ? [] : ["posterImage"];
  const [manualFlags, setManualFlags] = useState<string[] | null>(null);
  const flaggedFields = manualFlags ?? defaultFlags;
  /** Ghi đè danh sách mục bị đánh dấu bằng kết quả của hàm cập nhật (thay cho giá trị mặc định). */
  const setFlaggedFields = (update: (current: string[]) => string[]) => setManualFlags(update(flaggedFields));
  const [unchecked, setUnchecked] = useState<string[]>([]);
  /** Khóa nhận dạng một đoạn trích gồm trường và nội dung. */
  const quoteKey = (quote: FlaggedQuote) => `${quote.field}|${quote.text}`;
  const sentQuotes = candidateQuotes.filter((quote) => !unchecked.includes(quoteKey(quote)));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const pendingRef = useRef(false);
  const actionable = event.eventApprovalStatus === "PENDING" || event.eventApprovalStatus === "UPDATE_PENDING";
  const isApproved = event.eventApprovalStatus === "APPROVED";
  const payoutPending = event.registerNewOrganizer && event.draftPayoutSynced === false;
  const requestsChanges = dialog === "changes";
  const needsReason = requestsChanges || dialog === "reject";

  /** Đóng hộp thoại và xóa lỗi, trừ khi đang gửi yêu cầu. */
  const close = () => {
    if (pendingRef.current) return;
    setDialog(null);
    setError(false);
  };

  /** Thực hiện hành động đang mở (duyệt, hoàn tác hoặc từ chối), ghi nhận quyết định cho AI và báo danh sách duyệt tải lại. */
  const confirm = async () => {
    if (!dialog || pendingRef.current || (needsReason && !reason.trim())) return;
    pendingRef.current = true;
    setPending(true);
    setError(false);
    const action = dialog;
    try {
      if (action === "approve") {
        await eventApi.approveEvent(event.id);
        void aiApi.recordRiskDecision(event.id, "APPROVED", "");
        toast.success(t("Đã phê duyệt sự kiện"));
      } else if (action === "revert") {
        await eventApi.revertApproval(event.id, reason || t("Hoàn tác phê duyệt nhầm"));
        toast.success(t("Đã hoàn tác phê duyệt, đưa sự kiện về trạng thái chờ duyệt"));
      } else {
        const feedback = buildRejectionNotes(flaggedFields, notes, sentQuotes);
        if (requestsChanges) await eventApi.rejectEvent(event.id, reason.trim(), feedback, "CHANGES_REQUESTED");
        else await eventApi.rejectEvent(event.id, reason.trim(), feedback);
        void aiApi.recordRiskDecision(event.id, "REJECTED", reason);
        toast.success(t(requestsChanges ? "Đã gửi yêu cầu chỉnh sửa" : "Đã từ chối sự kiện"));
      }
      window.dispatchEvent(new CustomEvent("approval-events-updated"));
      setDialog(null);
      onSuccess();
    } catch {
      setError(true);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {actionable && (
          <>
            <button type="button" onClick={() => { setError(false); setDialog("reject"); }} className="min-h-11 rounded-lg border app-border px-4 text-sm font-semibold text-rose-600 disabled:opacity-50 dark:text-rose-400 cursor-pointer">
              {t("Từ chối duyệt")}
            </button>
            <button type="button" onClick={() => { setError(false); setDialog("changes"); }} className="min-h-11 rounded-lg border app-border px-4 text-sm font-semibold text-blue-600 dark:text-blue-400 cursor-pointer">
              {t("Yêu cầu chỉnh sửa")}
            </button>
            <button type="button" disabled={payoutPending} onClick={() => { setError(false); setDialog("approve"); }} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer">
              {event.eventApprovalStatus === "UPDATE_PENDING" ? t("Phê duyệt cập nhật") : t("Phê duyệt sự kiện")}
            </button>
          </>
        )}
        {isApproved && (
          <button type="button" onClick={() => { setError(false); setReason(""); setDialog("revert"); }} className="min-h-11 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 text-sm font-semibold text-amber-600 hover:bg-amber-500/20 dark:text-amber-400 cursor-pointer">
            {t("Hoàn tác phê duyệt")}
          </button>
        )}
        {!actionable && !isApproved && <span className="text-sm app-text-muted">{t("Hồ sơ này không còn chờ duyệt.")}</span>}
      </div>

      {actionable && payoutPending && (
        <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">{t("Thông tin nhận tiền chưa đồng bộ. Hồ sơ chỉ có thể duyệt sau khi đồng bộ thành công.")}</p>
      )}

      {dialog && (
        <AdminConfirmModal
          title={dialog === "approve" ? t("Xác nhận phê duyệt sự kiện") : dialog === "revert" ? t("Xác nhận hoàn tác phê duyệt") : t(requestsChanges ? "Yêu cầu chỉnh sửa" : "Từ chối duyệt sự kiện")}
          subtitle={event.title}
          confirmText={dialog === "approve" ? t("Xác nhận phê duyệt") : dialog === "revert" ? t("Xác nhận hoàn tác") : t(requestsChanges ? "Gửi yêu cầu chỉnh sửa" : "Xác nhận từ chối")}
          isDanger={dialog === "revert"}
          pending={pending}
          dismissible={!pending}
          onClose={close}
          onConfirm={confirm}
        >
          {dialog === "revert" && (
            <div className="space-y-4">
              <p className="text-sm app-text-muted">
                {t("Hành động này sẽ chuyển trạng thái sự kiện từ ĐÃ PHÊ DUYỆT về CHỜ DUYỆT. Ban tổ chức sẽ được thông báo để kiểm tra lại thông tin.")}
              </p>
              <label className="block space-y-2 text-sm font-medium app-text-main">
                <span>{t("Lý do hoàn tác phê duyệt")}</span>
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={pending}
                  rows={3}
                  placeholder={t("Nhập lý do thu hồi phê duyệt (ví dụ: Phê duyệt nhầm, cần bổ sung giấy phép)...")}
                  className="min-h-11 w-full rounded-lg border app-border app-bg-card p-3 text-sm focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                />
              </label>
            </div>
          )}
          {needsReason && (
            <div className="space-y-4">
              <label className="block space-y-2 text-sm font-medium app-text-main">
                <div className="flex items-center justify-between">
                  <span>{t(requestsChanges ? "Nội dung cần chỉnh sửa" : "Lý do chính từ chối")} <span className="text-rose-500">*</span></span>
                  <button type="button" onClick={async () => {
                    setIsGeneratingAI(true);
                    try {
                      const score = await aiApi.analyzeRiskScore(event.id, event.title || "", event.description || "", event.organizerName || "");
                      const lines = reasonLines(score);
                      if (lines.length > 0) {
                        setReason(lines.join("\n"));
                      } else {
                        setReason(t("Sự kiện có một số thông tin chưa đạt chuẩn theo quy định hệ thống. Vui lòng kiểm tra lại."));
                      }
                    } catch (error) {
                      toast.error(t("Không thể tạo lý do bằng AI"), { description: getAiErrorMessage(error) });
                    } finally {
                      setIsGeneratingAI(false);
                    }
                  }} disabled={pending || isGeneratingAI} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
                    {isGeneratingAI ? <FiRefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <FiZap className="w-3.5 h-3.5" />}
                    {t("Để AI tự động viết")}
                  </button>
                </div>
                <textarea required value={reason} onChange={(event) => setReason(event.target.value)} disabled={pending || isGeneratingAI} rows={3} placeholder={t("Nhập lý do từ chối (bắt buộc)...")} className="min-h-11 w-full rounded-lg border app-border app-bg-card p-3 text-sm focus:border-rose-500 focus:ring-1 focus:ring-rose-500" />
              </label>
              <fieldset disabled={pending} className="space-y-2">
                <legend className="text-sm font-medium app-text-main">{t("Đánh dấu các mục không chấp nhận")}</legend>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {FLAG_FIELDS.map((field) => (
                    <label key={field.id} className="flex min-h-11 items-center gap-2 text-sm app-text-main">
                      <input type="checkbox" checked={flaggedFields.includes(field.id)} onChange={(event) => setFlaggedFields((current) => event.target.checked ? [...current, field.id] : current.filter((id) => id !== field.id))} />
                      {t(field.label)}
                    </label>
                  ))}
                </div>
              </fieldset>
              {candidateQuotes.length > 0 && (
                <fieldset disabled={pending} className="space-y-2">
                  <legend className="text-sm font-medium app-text-main">{t("Đoạn nội dung sẽ gửi kèm cho ban tổ chức")}</legend>
                  <ul className="space-y-1">
                    {candidateQuotes.map((quote) => (
                      <li key={quoteKey(quote)}>
                        <label className="flex min-h-11 items-start gap-2 text-sm app-text-main">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={!unchecked.includes(quoteKey(quote))}
                            onChange={(change) => setUnchecked((current) => (change.target.checked ? current.filter((key) => key !== quoteKey(quote)) : [...current, quoteKey(quote)]))}
                          />
                          <span className="min-w-0 break-words">
                            <span className="mr-2 text-[10px] font-bold uppercase opacity-70">{quote.field === "title" ? t("Tên sự kiện") : t("Mô tả")}</span>
                            <q>{quote.text}</q>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              )}
              <label className="block space-y-1 text-sm font-medium app-text-main">
                <span>{t("Ghi chú cho Ban Tổ Chức")}</span>
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} disabled={pending} rows={3} className="w-full rounded-lg border app-border app-bg-card p-3 text-sm" />
              </label>
            </div>
          )}
          {error && <p role="alert" aria-label={dialog === "approve" ? t("Không thể phê duyệt sự kiện") : t("Không thể từ chối sự kiện")} className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
            {dialog === "approve" ? t("Không thể phê duyệt sự kiện. Vui lòng thử lại.") : t("Không thể từ chối sự kiện. Ghi chú của bạn vẫn được giữ; vui lòng thử lại.")}
          </p>}
        </AdminConfirmModal>
      )}
    </>
  );
}
