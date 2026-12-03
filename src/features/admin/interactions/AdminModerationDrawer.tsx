import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiEye,
  FiEyeOff,
  FiShield,
  FiX,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { StarRating, formatInteractionDate } from "@/components/interaction";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { SesiScanRiskCard } from "@/features/admin/components/SesiScanRiskCard";
import type { AdminInteractionDetail, InteractionRiskAssessment } from "@/types/interaction";
import {
  INTERACTION_STATUS_BADGE,
  MODERATION_ACTION_LABELS,
  REPORT_REASON_LABELS,
  REPORT_STATUS_BADGE,
  REPORT_TARGET_LABELS,
} from "./adminInteractionHelpers";

interface AdminModerationDrawerProps {
  targetType: string;
  targetId: string;
  reportId?: string | null;
  onClose: () => void;
  onModerated: () => void;
}

type RiskSlot = "risk" | "replyRisk";

function scanInProgress(assessment?: InteractionRiskAssessment | null) {
  return assessment?.status === "QUEUED" || assessment?.status === "RUNNING" || assessment?.status === "STALE";
}

export function AdminModerationDrawer(props: AdminModerationDrawerProps) {
  const [replyId, setReplyId] = useState<string | null>(null);

  return (
    <ModerationDrawerContent
      {...props}
      key={replyId ? `reply-${replyId}` : `${props.targetType}-${props.targetId}`}
      targetType={replyId ? "REVIEW_REPLY" : props.targetType}
      targetId={replyId ?? props.targetId}
      reportId={replyId ? null : props.reportId}
      onOpenReply={setReplyId}
      onBack={replyId ? () => setReplyId(null) : undefined}
    />
  );
}

interface ModerationDrawerContentProps extends AdminModerationDrawerProps {
  onOpenReply: (id: string) => void;
  onBack?: () => void;
}

function ModerationDrawerContent({
  targetType,
  targetId,
  reportId,
  onClose,
  onModerated,
  onOpenReply,
  onBack,
}: ModerationDrawerContentProps) {
  const { t, i18n } = useTranslation();
  const [detail, setDetail] = useState<AdminInteractionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rescanning, setRescanning] = useState({ risk: false, replyRisk: false });
  const [rescanErrors, setRescanErrors] = useState<Record<RiskSlot, string | null>>({ risk: null, replyRisk: null });
  const isRiskPending = scanInProgress(detail?.risk);
  const isReplyRiskPending = scanInProgress(detail?.replyRisk);
  const pendingReport = detail?.reports?.some((report) => report.id === reportId && report.status === "PENDING");
  const actionBusy = busy || rescanning.risk || rescanning.replyRisk;
  const notifyRiskSettled = useEffectEvent(onModerated);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await interactionApi.adminGetInteractionDetail(targetType, targetId);
      setDetail(res);
    } catch (err) {
      setLoadError(getInteractionErrorMessage(err, t("Không thể tải chi tiết nội dung.")));
    } finally {
      setLoading(false);
    }
  }, [t, targetId, targetType]);

  useEffect(() => {
    void Promise.resolve().then(() => loadDetail());
  }, [loadDetail]);

  useEffect(() => {
    if ((!isRiskPending && !isReplyRiskPending) || loading || actionBusy) return;
    let cancelled = false;
    let timer = window.setTimeout(pollRisk, 1500);

    async function pollRisk() {
      try {
        const updated = await interactionApi.adminGetInteractionDetail(targetType, targetId);
        if (cancelled) return;
        setDetail(updated);
        if ((isRiskPending && !scanInProgress(updated.risk)) || (isReplyRiskPending && !scanInProgress(updated.replyRisk))) {
          notifyRiskSettled();
        }
        if (!scanInProgress(updated.risk) && !scanInProgress(updated.replyRisk)) return;
      } catch {
        // Khi lỗi đọc tạm thời, vẫn hiển thị kết quả phân tích và biểu mẫu hiện tại.
      }
      if (!cancelled) timer = window.setTimeout(pollRisk, 1500);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [actionBusy, isReplyRiskPending, isRiskPending, loading, targetId, targetType]);

  const rescan = async (slot: RiskSlot, type: string, id: string) => {
    if (busy || rescanning[slot] || scanInProgress(detail?.[slot])) return;
    setRescanning((current) => ({ ...current, [slot]: true }));
    setRescanErrors((current) => ({ ...current, [slot]: null }));
    try {
      const risk = await interactionApi.adminRescanInteractionRisk(type, id);
      setDetail((current) => current ? { ...current, [slot]: risk } : current);
      onModerated();
    } catch (err) {
      const message = getInteractionErrorMessage(err, t("Không thể chấm lại nội dung."));
      setRescanErrors((current) => ({ ...current, [slot]: message }));
    } finally {
      setRescanning((current) => ({ ...current, [slot]: false }));
    }
  };

  const validateReason = (): string | null => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setFormError(t("Vui lòng nhập lý do kiểm duyệt bắt buộc để ghi audit log."));
      return null;
    }
    setFormError(null);
    return trimmed;
  };

  const handleHideOrRestore = async (action: "HIDE" | "RESTORE") => {
    const trimmed = validateReason();
    if (!trimmed || actionBusy) return;
    setBusy(true);
    try {
      const updated =
        action === "HIDE"
          ? await interactionApi.adminHideInteraction(targetType, targetId, trimmed)
          : await interactionApi.adminRestoreInteraction(targetType, targetId, trimmed);
      setDetail(updated);
      setReason("");
      toast.success(
        action === "HIDE"
          ? t("Đã ẩn nội dung vi phạm và ghi nhật ký kiểm duyệt.")
          : t("Đã khôi phục nội dung công khai và ghi nhật ký kiểm duyệt."),
      );
      onModerated();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Thao tác kiểm duyệt thất bại.")));
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReport = async (action: "HIDE_CONTENT" | "DISMISS") => {
    if (!reportId || !pendingReport) return;
    const trimmed = validateReason();
    if (!trimmed || actionBusy) return;
    setBusy(true);
    try {
      await interactionApi.adminResolveReport(reportId, {
        action,
        note: trimmed,
        resolveAllForTarget: true,
      });
      setReason("");
      toast.success(
        action === "HIDE_CONTENT"
          ? t("Đã ẩn nội dung và xử lý báo cáo vi phạm.")
          : t("Đã bác bỏ báo cáo vi phạm."),
      );
      await loadDetail();
      onModerated();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể xử lý báo cáo.")));
    } finally {
      setBusy(false);
    }
  };

  const markRiskReviewed = async () => {
    if (detail?.risk?.alertStatus !== "PENDING" || actionBusy) return;
    setBusy(true);
    try {
      const risk = await interactionApi.adminReviewRiskAlert(targetType, targetId, detail.risk.id);
      setDetail((current) => current ? { ...current, risk } : current);
      onModerated();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể cập nhật cảnh báo.")));
    } finally {
      setBusy(false);
    }
  };

  const statusBadge =
    INTERACTION_STATUS_BADGE[detail?.status || ""] ?? {
      label: detail?.status || "—",
      className: "bg-slate-100 text-slate-700 border-slate-300",
    };

  return (
    <Dialog.Root open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-2xl border-l app-border app-bg-card shadow-2xl flex flex-col focus:outline-none">
          <div className="p-5 border-b app-border flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FiShield className="w-4 h-4" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-extrabold app-text-main">
                  {t("Kiểm duyệt")}{" "}{t(REPORT_TARGET_LABELS[targetType] || targetType)}
                </Dialog.Title>
                <Dialog.Description className="text-xs app-text-muted">
                  {t("Mã đối tượng:")}{" "}{targetId}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("Đóng ngăn kiểm duyệt")}
                className="p-2 rounded-xl app-text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {onBack && (
              <button type="button" onClick={onBack} className="blog-management-control blog-management-button">
                {t("Quay lại đánh giá")}
              </button>
            )}
            {loading ? (
              <p className="text-center text-sm app-text-muted py-12">{t("Đang tải chi tiết...")}</p>
            ) : loadError || !detail ? (
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-6 text-center space-y-2">
                <p className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadDetail()}
                  className="px-4 py-1.5 rounded-xl border border-rose-400 text-xs font-bold cursor-pointer"
                >
                  {t("Thử lại")}
                </button>
              </div>
            ) : (
              <>
                {/* Read-only Content Snapshot */}
                <div className="rounded-2xl border app-border p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusBadge.className}`}
                      >
                        {t(statusBadge.label)}
                      </span>
                      {detail.attendanceVerified && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <FiCheckCircle className="w-3.5 h-3.5" />
                          {t("Đã check-in")}
                        </span>
                      )}
                    </div>
                    <span className="text-xs app-text-muted">
                      {formatInteractionDate(detail.createdAt, i18n?.language)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs app-text-sub">
                    <div>
                      <span className="font-bold">{t("Tác giả:")}{" "}</span>
                      <span>{detail.authorName || detail.authorId || "—"}</span>
                    </div>
                    {detail.eventTitle && (
                      <div>
                        <span className="font-bold">{t("Sự kiện:")}{" "}</span>
                        <span>{detail.eventTitle}</span>
                      </div>
                    )}
                    {detail.organizerName && (
                      <div>
                        <span className="font-bold">{t("Ban tổ chức:")}{" "}</span>
                        <span>{detail.organizerName}</span>
                      </div>
                    )}
                  </div>

                  {detail.rating !== null && detail.rating !== undefined && (
                    <div className="flex items-center gap-2 pt-1">
                      <StarRating value={detail.rating} size="sm" showLabel />
                      <span className="text-xs font-bold app-text-muted">({detail.rating}/5)</span>
                    </div>
                  )}

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border app-border p-3.5 text-sm app-text-main leading-relaxed whitespace-pre-line">
                    {detail.content || t("Không có nội dung văn bản.")}
                  </div>

                  {detail.hiddenReason && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <FiAlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">{t("Lý do đang ẩn:")}{" "}</span>
                        <span>{detail.hiddenReason}</span>
                      </div>
                    </div>
                  )}

                  {Array.isArray(detail.media) && detail.media.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {detail.media.map((m, idx) => (
                        <img
                          key={`${m.objectKey}-${idx}`}
                          src={m.url || m.objectKey}
                          alt={t("Ảnh {{number}}", { number: idx + 1 })}
                          className="w-20 h-20 rounded-xl object-cover border app-border"
                        />
                      ))}
                    </div>
                  )}

                  {detail.reply && (
                    <div className="rounded-xl border-l-4 border-l-blue-600 border app-border bg-blue-50/40 dark:bg-blue-950/20 p-3 text-xs space-y-1">
                      <p className="font-bold app-text-main">
                        {t("Phản hồi chính thức từ")}{" "}{detail.reply.organizerName} ({t(INTERACTION_STATUS_BADGE[detail.reply.status]?.label ?? detail.reply.status)})
                      </p>
                      <p className="app-text-sub whitespace-pre-line">{detail.reply.content}</p>
                    </div>
                  )}
                </div>

                <SesiScanRiskCard
                  domain="interaction"
                  assessment={detail.risk}
                  status={detail.risk?.status ?? "UNSCORED"}
                  loading={false}
                  refreshing={rescanning.risk}
                  refreshDisabled={busy || isRiskPending}
                  error={Boolean(rescanErrors.risk) || detail.risk?.status === "FAILED"}
                  errorMessage={rescanErrors.risk}
                  onRefresh={detail.status !== "DELETED" ? () => void rescan("risk", targetType, targetId) : undefined}
                />

                {detail.reply && (
                  <div className="space-y-3">
                    <SesiScanRiskCard
                      domain="interaction"
                      title={t("Phân tích rủi ro SesiScan cho phản hồi")}
                      assessment={detail.replyRisk}
                      status={detail.replyRisk?.status ?? "UNSCORED"}
                      loading={false}
                      refreshing={rescanning.replyRisk}
                      refreshDisabled={busy || isReplyRiskPending}
                      error={Boolean(rescanErrors.replyRisk) || detail.replyRisk?.status === "FAILED"}
                      errorMessage={rescanErrors.replyRisk}
                      onRefresh={detail.reply.status !== "DELETED" ? () => {
                        if (detail.reply) void rescan("replyRisk", "REVIEW_REPLY", detail.reply.id);
                      } : undefined}
                    />
                    <button type="button" className="blog-management-control blog-management-button" onClick={() => detail.reply && onOpenReply(detail.reply.id)}>
                      {t("Kiểm duyệt phản hồi")}
                    </button>
                  </div>
                )}

                {/* Moderation Actions (NO customer rating/text editing!) */}
                {detail.status !== "DELETED" && (
                  <div className="rounded-2xl border app-border p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/30">
                    <h3 className="text-sm font-extrabold app-text-main">
                      {t("Hành động kiểm duyệt (bắt buộc nhập lý do)")}
                    </h3>
                    <textarea
                      aria-label={t("Lý do kiểm duyệt")}
                      value={reason}
                      onChange={(e) => {
                        setReason(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      rows={3}
                      maxLength={1000}
                      placeholder={t("Nhập lý do ẩn, khôi phục hoặc xử lý báo cáo (lưu vào audit log)...")}
                      className="w-full rounded-xl border app-border app-bg-card px-3.5 py-2.5 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {formError && (
                      <p role="alert" className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        {formError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      {pendingReport && (
                        <>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleResolveReport("HIDE_CONTENT")}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            <FiEyeOff className="w-3.5 h-3.5" />
                            <span>{t(detail.status === "HIDDEN" ? "Xử lý báo cáo" : "Ẩn nội dung & Xử lý báo cáo")}</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleResolveReport("DISMISS")}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border app-border app-bg-card hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold app-text-main cursor-pointer"
                          >
                            <span>{t("Bác bỏ báo cáo")}</span>
                          </button>
                        </>
                      )}

                      {detail.status === "PUBLISHED" && !pendingReport && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleHideOrRestore("HIDE")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          <FiEyeOff className="w-3.5 h-3.5" />
                          <span>{t("Ẩn nội dung")}</span>
                        </button>
                      )}

                      {detail.status === "HIDDEN" && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleHideOrRestore("RESTORE")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          <FiEye className="w-3.5 h-3.5" />
                          <span>{t("Khôi phục công khai")}</span>
                        </button>
                      )}
                      {detail.risk?.alertStatus === "PENDING" && (
                        <button type="button" disabled={actionBusy} onClick={() => void markRiskReviewed()}
                          className="blog-management-control blog-management-button disabled:opacity-50">
                          {t("Đánh dấu đã xem")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Reports List */}
                {Array.isArray(detail.reports) && detail.reports.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-extrabold app-text-main">
                      {t("Danh sách báo cáo (")}{detail.reports.length})
                    </h3>
                    <div className="space-y-2">
                      {detail.reports.map((rep) => (
                        <div
                          key={rep.id}
                          className="rounded-xl border app-border p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold app-text-main">
                              {t(REPORT_REASON_LABELS[rep.reason] || rep.reason)} · {rep.reporterName}
                            </span>
                            <span className="font-semibold app-text-muted">{t(REPORT_STATUS_BADGE[rep.status]?.label || rep.status)}</span>
                          </div>
                          {rep.description && <p className="app-text-sub">{rep.description}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Review Revision History */}
                {Array.isArray(detail.revisions) && detail.revisions.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-extrabold app-text-main">
                      {t("Lịch sử chỉnh sửa (")}{detail.revisions.length})
                    </h3>
                    <div className="space-y-2">
                      {detail.revisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-xl border app-border p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold app-text-main">
                              {t("Phiên bản v")}{rev.version} · {rev.rating}★
                            </span>
                            <span className="app-text-muted">
                              {formatInteractionDate(rev.createdAt, i18n?.language)}
                            </span>
                          </div>
                          <p className="app-text-sub whitespace-pre-line">
                            {rev.content || t("Không có nội dung văn bản.")}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Moderation Audit Logs */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-extrabold app-text-main">
                    {t("Nhật ký kiểm duyệt (")}{detail.auditLogs?.length ?? 0})
                  </h3>
                  {!detail.auditLogs || detail.auditLogs.length === 0 ? (
                    <p className="text-xs app-text-muted">{t("Chưa có thao tác kiểm duyệt nào.")}</p>
                  ) : (
                    <div className="space-y-2">
                      {detail.auditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border app-border p-3 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold app-text-main">
                              {t(MODERATION_ACTION_LABELS[log.action] || log.action)} ({t(INTERACTION_STATUS_BADGE[log.previousStatus || ""]?.label || log.previousStatus || "—")} → {t(INTERACTION_STATUS_BADGE[log.newStatus || ""]?.label || log.newStatus || "—")})
                            </span>
                            <span className="app-text-muted">
                              {formatInteractionDate(log.createdAt, i18n?.language)}
                            </span>
                          </div>
                          {log.reason && <p className="app-text-sub">{t("Lý do:")}{" "}{log.reason}</p>}
                          {log.riskId && (
                            <div className="flex flex-wrap items-center gap-2 app-text-muted">
                              <span>{t("Điểm rủi ro khi kiểm duyệt")}</span>
                              <RiskBadge assessment={{ risk_score: log.riskScore, risk_level: log.riskLevel }} showScore />
                            </div>
                          )}
                          <p className="text-[11px] app-text-muted">Actor: {log.actorId}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default AdminModerationDrawer;
