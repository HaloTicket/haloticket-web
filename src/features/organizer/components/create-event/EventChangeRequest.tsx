import { useTranslation } from "react-i18next";
import { FiAlertCircle } from "react-icons/fi";
import { flagLabel, type readEventFeedback } from "@/utils/rejectionFeedback";

export function EventChangeRequest({ feedback }: { feedback: ReturnType<typeof readEventFeedback> }) {
  const { t } = useTranslation();
  if (!feedback) return null;
  return (
    <section aria-live="polite" className="mb-4 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100 [overflow-wrap:anywhere]">
      <h2 className="flex items-center gap-2 font-bold">
        <FiAlertCircle className="shrink-0" aria-hidden />
        {feedback.rejected ? t("Sự kiện đã bị từ chối phê duyệt!") : t("Yêu cầu chỉnh sửa")}
      </h2>
      {feedback.reason && <p className="whitespace-pre-wrap">{feedback.reason}</p>}
      {feedback.noteText && <div>
        <h3 className="font-semibold">{t("Ghi chú hướng dẫn từ Admin")}</h3>
        <p className="whitespace-pre-wrap">{feedback.noteText}</p>
      </div>}
      {feedback.flaggedFields.length > 0 && <ul className="flex flex-wrap gap-2">
        {[...new Set(feedback.flaggedFields)].map(field => <li key={field} className="rounded-md bg-amber-500/15 px-2 py-1 text-xs font-semibold">{t(flagLabel(field))}</li>)}
      </ul>}
      {feedback.flaggedQuotes.map(({ field, text }, index) =>
        <blockquote key={field + index} className="border-l-2 border-amber-500 pl-3 italic">{text}</blockquote>)}
    </section>
  );
}
