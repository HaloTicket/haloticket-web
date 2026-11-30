import { useTranslation } from "react-i18next";
import React, { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import {
  FiCheckCircle,
  FiEdit2,
  FiFlag,
  FiSend,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { StarRating, formatInteractionDate } from "@/components/interaction";
import type { OrganizerReviewItem } from "@/types/interaction";

interface ReviewDetailDrawerProps {
  review: OrganizerReviewItem;
  focusReply?: boolean;
  onClose: () => void;
  onChanged: () => void;
  onReport: (review: OrganizerReviewItem) => void;
}

const MAX_REPLY_LENGTH = 2000;

export const ReviewDetailDrawer: React.FC<ReviewDetailDrawerProps> = ({
  review,
  focusReply = false,
  onClose,
  onChanged,
  onReport,
}) => {
  const { t, i18n } = useTranslation();
  const existingReply =
    review.reply && review.reply.status === "PUBLISHED" ? review.reply : null;

  const [replyContent, setReplyContent] = useState(existingReply?.content ?? "");
  const [editingReply, setEditingReply] = useState(focusReply || !existingReply);
  const replyInput = useRef<HTMLTextAreaElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const lockRef = useRef(false);

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyContent.trim();
    if (!trimmed || lockRef.current || submitting) return;
    lockRef.current = true;
    setSubmitting(true);
    try {
      if (existingReply) {
        await interactionApi.updateReviewReply(review.id, trimmed);
        toast.success(t("Đã cập nhật phản hồi chính thức của Ban tổ chức."));
      } else {
        await interactionApi.createReviewReply(review.id, trimmed);
        toast.success(t("Đã gửi phản hồi chính thức của Ban tổ chức."));
      }
      setEditingReply(false);
      onChanged();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể gửi phản hồi.")));
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDeleteReply = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await interactionApi.deleteReviewReply(review.id);
      toast.success(t("Đã xóa phản hồi của Ban tổ chức."));
      setConfirmDeleteOpen(false);
      setReplyContent("");
      setEditingReply(true);
      onChanged();
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, t("Không thể xóa phản hồi.")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-xl border-l app-border app-bg-card shadow-2xl flex flex-col focus:outline-none"
          onOpenAutoFocus={(event) => {
            if (!focusReply || !replyInput.current) return;
            event.preventDefault();
            replyInput.current.focus();
          }}>
          <div className="p-5 border-b app-border flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-extrabold app-text-main">
                {t("Chi tiết đánh giá")}
              </Dialog.Title>
              <Dialog.Description className="text-xs app-text-muted mt-0.5">
                {review.eventTitle}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("Đóng chi tiết đánh giá")}
                className="p-2 rounded-xl app-text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            <div className="flex items-center gap-3 rounded-2xl border app-border bg-slate-50 dark:bg-slate-800/50 p-3.5">
              {review.eventThumbnail ? (
                <img
                  src={review.eventThumbnail}
                  alt={review.eventTitle}
                  className="w-16 h-12 rounded-xl object-cover shrink-0 border app-border"
                />
              ) : (
                <div className="w-16 h-12 rounded-xl bg-slate-200 dark:bg-slate-700 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold app-text-main truncate">
                  {review.eventTitle}
                </p>
                {review.organizerName && (
                  <p className="text-xs app-text-muted truncate">
                    {t("Ban tổ chức:")}{" "}{review.organizerName}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border app-border p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold app-text-main">
                    {review.reviewerName}
                  </span>
                  {review.attendanceVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                      <FiCheckCircle className="w-3 h-3" />
                      {t("Đã tham gia sự kiện")}
                    </span>
                  )}
                </div>
                <span className="text-xs app-text-muted">
                  {formatInteractionDate(review.createdAt, i18n?.language)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <StarRating value={review.rating} size="sm" showLabel />
                <span className="text-xs font-bold app-text-muted">({review.rating}/5)</span>
              </div>

              <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
                {review.content || t("Khách hàng không để lại bình luận văn bản.")}
              </p>

              {Array.isArray(review.media) && review.media.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {review.media.map((m, idx) => {
                    const url = m.url || m.objectKey;
                    return (
                      <button
                        key={`${m.objectKey}-${idx}`}
                        type="button"
                        onClick={() => setPreviewUrl(url)}
                        className="w-20 h-20 rounded-xl overflow-hidden border app-border cursor-pointer hover:opacity-90"
                      >
                        <img
                          src={url}
                          alt={t("Ảnh {{number}}", { number: idx + 1 })}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {previewUrl && (
                <div className="rounded-xl border app-border p-2 bg-slate-950/90 relative">
                  <img
                    src={previewUrl}
                    alt={t("Xem trước")}
                    className="max-h-72 mx-auto rounded-lg object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(null)}
                    className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    {t("Đóng ảnh")}
                  </button>
                </div>
              )}

              <div className="pt-2 border-t app-border flex items-center justify-between gap-2 text-xs app-text-muted">
                <span>{t("Hữu ích:")}{" "}{review.helpfulCount}</span>
                <button
                  type="button"
                  onClick={() => onReport(review)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <FiFlag className="w-3.5 h-3.5" />
                  <span>{t("Báo cáo vi phạm")}</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold app-text-main">
                    {t("Phản hồi chính thức từ Ban tổ chức")}
                  </h3>
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mt-0.5">
                    {t("Phản hồi chính thức với tư cách:")}{" "}{review.organizerName || t("Ban tổ chức")}
                  </p>
                </div>

                {existingReply && !editingReply && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyContent(existingReply.content);
                        setEditingReply(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border app-border app-bg-card text-xs font-bold app-text-main cursor-pointer"
                    >
                      <FiEdit2 className="w-3.5 h-3.5" />
                      <span>{t("Sửa")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                      <span>{t("Xóa")}</span>
                    </button>
                  </div>
                )}
              </div>

              {existingReply && !editingReply ? (
                <div className="space-y-1.5">
                  <p className="text-sm app-text-main leading-relaxed whitespace-pre-line">
                    {existingReply.content}
                  </p>
                  <p className="text-[11px] app-text-muted">
                    {t("Đăng ngày")}{" "}{formatInteractionDate(existingReply.createdAt, i18n?.language)}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSaveReply} className="space-y-3">
                  <textarea
                    ref={replyInput}
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    maxLength={MAX_REPLY_LENGTH}
                    rows={4}
                    placeholder={t("Cảm ơn khách hàng hoặc giải đáp trải nghiệm về sự kiện...")}
                    className="w-full rounded-xl border app-border app-bg-card px-3.5 py-2.5 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono app-text-muted">
                      {replyContent.length} / {MAX_REPLY_LENGTH}
                    </span>
                    <div className="flex items-center gap-2">
                      {existingReply && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyContent(existingReply.content);
                            setEditingReply(false);
                          }}
                          className="px-3.5 py-2 rounded-xl border app-border text-xs font-bold app-text-sub cursor-pointer"
                        >
                          {t("Hủy")}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting || !replyContent.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        <FiSend className="w-3.5 h-3.5" />
                        <span>
                          {submitting
                            ? t("Đang gửi...")
                            : existingReply
                            ? t("Lưu phản hồi")
                            : t("Gửi phản hồi")}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>

      <AlertDialog.Root open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border app-border app-bg-card p-6 shadow-2xl space-y-4">
            <AlertDialog.Title className="text-lg font-extrabold app-text-main">
              {t("Xóa phản hồi của Ban tổ chức?")}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm app-text-muted">
              {t("Phản hồi chính thức cho đánh giá của")}{" "}{review.reviewerName}{" "}{t("sẽ bị gỡ bỏ khỏi trang sự kiện.")}
            </AlertDialog.Description>
            <div className="flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl border app-border text-xs font-bold app-text-sub cursor-pointer"
                >
                  {t("Hủy")}
                </button>
              </AlertDialog.Cancel>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteReply()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? t("Đang xóa...") : t("Xác nhận xóa")}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </Dialog.Root>
  );
};

export default ReviewDetailDrawer;
