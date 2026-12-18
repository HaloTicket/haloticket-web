import { type AxiosError } from "axios";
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
import { FLAG_FIELDS, buildRejectionNotes, flagLabel, parseRejectionNotes, quotesFromRisk, type FlaggedQuote } from "@/utils/rejectionFeedback";
import { MAX_EVENT_REASON_CHARS, MAX_EVENT_SERIALIZED_NOTES_CHARS } from "./eventApprovalHelpers";

const approvalConflicts: Record<string, string> = {
  ORGANIZER_NAME_ALREADY_EXISTS: "Tên Ban tổ chức đã được tài khoản khác sử dụng. Hãy yêu cầu người nộp chọn đúng Ban tổ chức hoặc đổi tên.",
  ORGANIZER_NAME_AMBIGUOUS: "Có nhiều Ban tổ chức trùng tên. Hãy yêu cầu người nộp chọn Ban tổ chức hiện có.",
  ORGANIZER_PROFILE_KIND_INVALID: "Tên này thuộc hồ sơ nghệ sĩ. Hãy chọn hồ sơ Ban tổ chức.",
  ORGANIZER_OWNER_INACTIVE: "Người nộp không còn quyền chủ sở hữu đang hoạt động tại Ban tổ chức này.",
  ORGANIZER_SUSPENDED: "Ban tổ chức đang bị đình chỉ nên chưa thể phê duyệt sự kiện.",
  ORGANIZER_PAYOUT_SYNC_PENDING: "Thông tin nhận tiền chưa đồng bộ. Hãy chờ đồng bộ hoàn tất rồi duyệt lại.",
  ORGANIZER_APPLICANT_NOT_FOUND: "Hồ sơ thiếu thông tin người đăng ký Ban tổ chức.",
  ORGANIZER_REGISTRATION_CONFLICT: "Dữ liệu đăng ký Ban tổ chức bị xung đột. Hãy tải lại hồ sơ và kiểm tra tên Ban tổ chức.",
  EVENT_APPROVAL_NOT_PENDING: "Sự kiện không còn ở trạng thái chờ duyệt. Hãy tải lại danh sách.",
};

/** Các lý do được tính (có phát hiện và trọng số lớn hơn 0), mỗi lý do một dòng; nếu không có thì dùng danh sách `reasons` dạng chuỗi thuần. */
function reasonLines(score: AiRiskScoreResponse): string[] {
  const items = (score.reason_items ?? []).filter((item) => item.status !== "not_assessed" && item.weight > 0 && item.message.trim());
  if (items.length > 0) return items.map((item) => item.message.trim());
  return (score.reasons ?? []).filter((reason) => reason.trim());
}

const DECISION_BUTTON =
  "inline-flex min-h-10 w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors disabled:opacity-50 enabled:cursor-pointer";

/** Props của cụm thao tác duyệt sự kiện: sự kiện đang xét, callback sau khi thành công và các mục rủi ro làm bằng chứng. */
interface EventApprovalActionsProps {
  event: ApprovalEventItem;
  onSuccess: () => void;
  riskItems?: RiskReasonItem[];
  externalNotes?: string;
  onExternalNotesChange?: (value: string) => void;
}

/** Cụm nút phê duyệt, từ chối hoặc hoàn tác phê duyệt một sự kiện, kèm hộp thoại xác nhận, lý do, các mục bị đánh dấu và đoạn trích gửi cho ban tổ chức. */
export function EventApprovalActions({
  event,
  onSuccess,
  riskItems,
  externalNotes,
  onExternalNotesChange,
}: EventApprovalActionsProps) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"approve" | "reject" | "changes" | "revert" | null>(null);
  const [reason, setReason] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState("");
  const notes = externalNotes !== undefined ? externalNotes : internalNotes;
  const setNotes = (value: string) => {
    if (onExternalNotesChange) onExternalNotesChange(value);
    else setInternalNotes(value);
  };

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
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const pendingRef = useRef(false);
  const actionable = event.eventApprovalStatus === "PENDING" || event.eventApprovalStatus === "UPDATE_PENDING";
  const isApproved = event.eventApprovalStatus === "APPROVED";
  const payoutPending = event.registerNewOrganizer && event.draftPayoutSynced === false;
  const requestsChanges = dialog === "changes";
  const needsReason = requestsChanges || dialog === "reject";
  const decodedRejection = event.rejectionNotes ? parseRejectionNotes(event.rejectionNotes) : null;

  const trimmedReasonLength = reason.trim().length;
  const reasonTooLong = (needsReason || dialog === "revert") && trimmedReasonLength > MAX_EVENT_REASON_CHARS;
  const serializedFeedback = buildRejectionNotes(flaggedFields, notes, sentQuotes);
  const serializedLength = serializedFeedback.length;
  const notesTooLong = needsReason && serializedLength > MAX_EVENT_SERIALIZED_NOTES_CHARS;

  /** Đóng hộp thoại và xóa lỗi, trừ khi đang gửi yêu cầu. */
  const close = () => {
    if (pendingRef.current) return;
    setDialog(null);
    setError(null);
  };

  /** Thực hiện hành động đang mở (duyệt, hoàn tác hoặc từ chối), ghi nhận quyết định cho AI và báo danh sách duyệt tải lại. */
  const confirm = async () => {
    if (!dialog || pendingRef.current || (dialog === "approve" && event.organizerSuspended)) return;
    if (needsReason && !reason.trim()) return;
    if (reasonTooLong || notesTooLong) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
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
        if (requestsChanges) await eventApi.rejectEvent(event.id, reason.trim(), serializedFeedback, "CHANGES_REQUESTED");
        else await eventApi.rejectEvent(event.id, reason.trim(), serializedFeedback);
        void aiApi.recordRiskDecision(event.id, "REJECTED", reason);
        toast.success(t(requestsChanges ? "Đã gửi yêu cầu chỉnh sửa" : "Đã từ chối sự kiện"));
      }
      window.dispatchEvent(new CustomEvent("approval-events-updated"));
      setDialog(null);
      onSuccess();
    } catch (err) {
      const response = (err as AxiosError<{ code?: string }>)?.response;
      const code = response?.data?.code;
      if (action === "approve" && response?.status === 409) {
        setError(code && Object.hasOwn(approvalConflicts, code)
          ? approvalConflicts[code]
          : "Hồ sơ đang có xung đột dữ liệu. Hãy tải lại hồ sơ để kiểm tra.");
      } else {
        setError(action === "approve" ? "Không thể phê duyệt sự kiện. Vui lòng thử lại."
          : "Không thể từ chối sự kiện. Ghi chú của bạn vẫn được giữ; vui lòng thử lại.");
      }
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        {actionable ? (
          <>
            {event.organizerSuspended && <p className="text-xs app-text-muted">{t("Tạm dừng phê duyệt vì Ban tổ chức đang bị đình chỉ.")}</p>}
            <button
              type="button"
              disabled={payoutPending || event.organizerSuspended}
              onClick={() => { setError(null); setDialog("approve"); }}
              className={`${DECISION_BUTTON} bg-emerald-600 text-white shadow-xs hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500`}
            >
              {event.eventApprovalStatus === "UPDATE_PENDING" ? t("Phê duyệt cập nhật") : t("Phê duyệt sự kiện")}
            </button>
            <button
              type="button"
              onClick={() => { setError(null); setDialog("changes"); }}
              className={`${DECISION_BUTTON} border border-blue-400 bg-blue-50/30 text-blue-600 hover:bg-blue-50 dark:border-blue-600 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50`}
            >
              {t("Yêu cầu chỉnh sửa")}
            </button>
            <button
              type="button"
              onClick={() => { setError(null); setDialog("reject"); }}
              className={`${DECISION_BUTTON} border border-rose-300 bg-rose-50/40 text-rose-600 hover:bg-rose-50 dark:border-rose-500/50 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50`}
            >
              {t("Từ chối duyệt")}
            </button>
          </>
        ) : isApproved ? (
          <div className="space-y-2.5">
            <p className="text-xs app-text-muted">{t("Sự kiện đã được phê duyệt.")}</p>
            <button
              type="button"
              onClick={() => { setError(null); setReason(""); setDialog("revert"); }}
              className={`${DECISION_BUTTON} border border-amber-500/50 bg-amber-50/60 text-amber-700 hover:bg-amber-100/70 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/50`}
            >
              {t("Hoàn tác phê duyệt")}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs app-text-muted">{t("Hồ sơ này không còn chờ duyệt.")}</p>
            {event.eventApprovalStatus === "REJECTED" && (event.rejectionReason || event.rejectionNotes) && (
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200">
                {event.rejectionReason && (
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {t("Lý do chính")}
                    </span>
                    <p className="mt-0.5 font-medium wrap-anywhere">{event.rejectionReason}</p>
                  </div>
                )}
                {decodedRejection?.noteText && (
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {t("Chi tiết bổ sung")}
                    </span>
                    <p className="mt-0.5 whitespace-pre-wrap wrap-anywhere">{decodedRejection.noteText}</p>
                  </div>
                )}
                {decodedRejection && decodedRejection.flaggedFields.length > 0 && (
                  <p className="text-[11px] opacity-90">
                    {t("Mục đánh dấu")}: {decodedRejection.flaggedFields.map((id) => t(flagLabel(id))).join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {actionable && payoutPending && (
        <p className="mt-2.5 text-xs text-amber-700 dark:text-amber-300">
          {t("Thông tin nhận tiền chưa đồng bộ. Hồ sơ chỉ có thể duyệt sau khi đồng bộ thành công.")}
        </p>
      )}

      {dialog && (
        <AdminConfirmModal
          title={dialog === "approve" ? t("Xác nhận phê duyệt sự kiện") : dialog === "revert" ? t("Xác nhận hoàn tác phê duyệt") : t(requestsChanges ? "Yêu cầu chỉnh sửa" : "Từ chối duyệt sự kiện")}
          subtitle={event.title}
          confirmText={dialog === "approve" ? t("Xác nhận phê duyệt") : dialog === "revert" ? t("Xác nhận hoàn tác") : t(requestsChanges ? "Gửi yêu cầu chỉnh sửa" : "Xác nhận từ chối")}
          isDanger={dialog === "revert" || dialog === "reject"}
          pending={pending}
          confirmDisabled={reasonTooLong || notesTooLong}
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
                <div className="flex items-center justify-between gap-2">
                  <span>{t("Lý do hoàn tác phê duyệt")}</span>
                  <span className={`text-[11px] tabular-nums ${reasonTooLong ? "font-bold text-rose-600 dark:text-rose-400" : "app-text-muted"}`}>
                    {reason.trim().length}/{MAX_EVENT_REASON_CHARS}
                  </span>
                </div>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={pending}
                  rows={3}
                  placeholder={t("Nhập lý do thu hồi phê duyệt (ví dụ: Phê duyệt nhầm, cần bổ sung giấy phép)...")}
                  className="min-h-11 w-full rounded-lg border app-border app-bg-card p-3 text-sm focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                />
              </label>
              {reasonTooLong && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {t("Lý do vượt quá giới hạn {{max}} ký tự.", { max: MAX_EVENT_REASON_CHARS })}
                </p>
              )}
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
                    } catch (err) {
                      toast.error(t("Không thể tạo lý do bằng AI"), { description: getAiErrorMessage(err) });
                    } finally {
                      setIsGeneratingAI(false);
                    }
                  }} disabled={pending || isGeneratingAI} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
                    {isGeneratingAI ? <FiRefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <FiZap className="w-3.5 h-3.5" />}
                    {t("Để AI tự động viết")}
                  </button>
                </div>
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={pending || isGeneratingAI}
                  rows={3}
                  placeholder={t("Nhập lý do từ chối (bắt buộc)...")}
                  className="min-h-11 w-full rounded-lg border app-border app-bg-card p-3 text-sm focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  {reasonTooLong ? (
                    <span role="alert" className="font-medium text-rose-600 dark:text-rose-400">
                      {t("Lý do vượt quá giới hạn {{max}} ký tự.", { max: MAX_EVENT_REASON_CHARS })}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className={`tabular-nums ${reasonTooLong ? "font-bold text-rose-600 dark:text-rose-400" : "app-text-muted"}`}>
                    {trimmedReasonLength}/{MAX_EVENT_REASON_CHARS}
                  </span>
                </div>
              </label>
              <fieldset disabled={pending} className="space-y-2">
                <legend className="text-sm font-medium app-text-main">{t("Đánh dấu các mục không chấp nhận")}</legend>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {FLAG_FIELDS.map((field) => (
                    <label key={field.id} className="flex min-h-11 items-center gap-2 text-sm app-text-main">
                      <input
                        type="checkbox"
                        checked={flaggedFields.includes(field.id)}
                        onChange={(e) => setFlaggedFields((current) => e.target.checked ? [...current, field.id] : current.filter((id) => id !== field.id))}
                      />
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
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={pending}
                  rows={3}
                  className="w-full rounded-lg border app-border app-bg-card p-3 text-sm"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={notesTooLong ? "font-medium text-rose-600 dark:text-rose-400" : "app-text-muted"} role={notesTooLong ? "alert" : undefined}>
                    {notesTooLong
                      ? t("Nội dung phản hồi (bao gồm ghi chú, mục đánh dấu và trích dẫn) vượt quá giới hạn {{max}} ký tự.", { max: MAX_EVENT_SERIALIZED_NOTES_CHARS })
                      : t("Tổng dữ liệu phản hồi gồm mục đánh dấu và trích dẫn: {{count}}/{{max}} ký tự", { count: serializedLength, max: MAX_EVENT_SERIALIZED_NOTES_CHARS })}
                  </span>
                </div>
              </label>
            </div>
          )}
          {error && (
            <p role="alert" aria-label={dialog === "approve" ? t("Không thể phê duyệt sự kiện") : t("Không thể từ chối sự kiện")} className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
              {t(error)}
            </p>
          )}
        </AdminConfirmModal>
      )}
    </>
  );
}
