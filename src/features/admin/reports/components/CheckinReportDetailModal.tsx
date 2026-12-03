import { FiX } from "react-icons/fi";
import type { CheckinEventRow } from "@/services/adminReportsApi";
import { formatPercent, number } from "@/utils/reportUtils";
import { ReportStatusBadge } from "./ReportStatusBadge";
import { useReportTranslation } from "./useReportTranslation";

interface CheckinReportDetailModalProps {
  event: CheckinEventRow | null;
  hasFailedScanLogs: boolean;
  onClose: () => void;
}

/** Modal xem chi tiết check-in của một sự kiện ở chế độ chỉ đọc (theo suất diễn, hạng vé và lý do quét lỗi nếu có). */
export function CheckinReportDetailModal({
  event,
  hasFailedScanLogs,
  onClose,
}: CheckinReportDetailModalProps) {
  const { t, locale } = useReportTranslation();
  if (!event) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-xs" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-detail-title"
        className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border app-border app-bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b app-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="checkin-detail-title" className="text-base font-extrabold app-text-main truncate">
                {event.title}
              </h3>
              <ReportStatusBadge status={event.status} />
            </div>
            <p className="mt-0.5 text-xs app-text-muted">
              {t("Ban tổ chức")}: <strong className="app-text-main">{event.organizer || "—"}</strong> ·{" "}
              {t("Mã sự kiện")}: <span className="font-mono">{event.eventId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Đóng")}
            className="rounded-lg border app-border p-1.5 app-text-muted hover:app-text-main cursor-pointer"
          >
            <FiX className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Tóm tắt 4 chỉ số của sự kiện */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border app-border p-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Vé hợp lệ")}</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-blue-700 dark:text-blue-300">
                {number(event.eligibleTickets, locale)}
              </div>
            </div>
            <div className="rounded-lg border app-border p-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Đã check-in")}</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                {number(event.checkedInTickets, locale)}
              </div>
            </div>
            <div className="rounded-lg border app-border p-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Chưa check-in")}</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                {number(event.notCheckedInTickets, locale)}
              </div>
            </div>
            <div className="rounded-lg border app-border p-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Tỷ lệ check-in")}</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums app-text-main">
                {formatPercent(event.checkinRate, locale)}
              </div>
            </div>
          </div>

          {/* Bảng theo suất diễn */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide app-text-muted">{t("Theo suất diễn")}</h4>
            <div className="overflow-x-auto rounded-lg border app-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b app-border bg-slate-50/70 dark:bg-slate-800/50">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t("Suất diễn")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Vé hợp lệ")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Đã check-in")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Tỷ lệ check-in")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y app-border">
                  {event.byShowtime.length ? (
                    event.byShowtime.map((st) => (
                      <tr key={st.id}>
                        <td className="px-3 py-2 font-semibold app-text-main">{st.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{number(st.eligibleTickets, locale)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-300 font-semibold">
                          {number(st.checkedInTickets, locale)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">
                          {formatPercent(st.checkinRate, locale)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center app-text-muted">
                        {t("Chưa có dữ liệu")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bảng theo hạng vé */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide app-text-muted">{t("Theo hạng vé")}</h4>
            <div className="overflow-x-auto rounded-lg border app-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b app-border bg-slate-50/70 dark:bg-slate-800/50">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t("Hạng vé")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Vé hợp lệ")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Đã check-in")}</th>
                    <th className="px-3 py-2 text-right font-bold">{t("Tỷ lệ check-in")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y app-border">
                  {event.byTicketType.length ? (
                    event.byTicketType.map((tt) => (
                      <tr key={tt.id}>
                        <td className="px-3 py-2 font-semibold app-text-main">{tt.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{number(tt.eligibleTickets, locale)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-300 font-semibold">
                          {number(tt.checkedInTickets, locale)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">
                          {formatPercent(tt.checkinRate, locale)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center app-text-muted">
                        {t("Chưa có dữ liệu")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lượt quét lỗi nếu có dữ liệu nhật ký */}
          {hasFailedScanLogs && event.failedReasons.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide app-text-muted">{t("Nhật ký quét lỗi")}</h4>
              <div className="flex flex-wrap gap-2">
                {event.failedReasons.map((item) => (
                  <span
                    key={item.result}
                    className="inline-flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <span>{item.result}</span>
                    <strong className="tabular-nums">{number(item.count, locale)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
