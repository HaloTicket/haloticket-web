import { useTranslation } from "react-i18next";
import React, { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FiCheckCircle, FiImage, FiTrash2, FiX } from "react-icons/fi";
import { toast } from "sonner";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import type { MediaInputDto, MyReviewItem } from "@/types/interaction";
import { StarRating } from "./StarRating";
import { formatInteractionDate } from "./interactionHelpers";

interface UploadedPreview {
  objectKey: string;
  previewUrl: string;
}

export interface ReviewModalTarget {
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizerName?: string | null;
  attendedAt?: string | null;
  attendanceVerified?: boolean;
}

interface ReviewModalProps {
  open: boolean;
  mode: "create" | "edit";
  target: ReviewModalTarget;
  initialReview?: MyReviewItem | null;
  onClose: () => void;
  onSaved: (saved: MyReviewItem) => void;
}

const MAX_IMAGES = 5;
const MAX_CONTENT_LENGTH = 2000;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const ReviewModal: React.FC<ReviewModalProps> = ({
  open,
  mode,
  target,
  initialReview,
  onClose,
  onSaved,
}) => {
  const { t, i18n } = useTranslation();
  const [rating, setRating] = useState<number>(initialReview?.rating ?? 5);
  const [content, setContent] = useState<string>(initialReview?.content ?? "");
  const [media, setMedia] = useState<UploadedPreview[]>(() =>
    (initialReview?.media ?? []).map((m) => ({
      objectKey: m.objectKey,
      previewUrl: m.url || m.objectKey,
    })),
  );
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    if (media.length + files.length > MAX_IMAGES) {
      setError(t("Bạn chỉ có thể đính kèm tối đa {{max}} ảnh.", { max: MAX_IMAGES }));
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const uploaded: UploadedPreview[] = [];
      for (const file of files) {
        if (!ALLOWED_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error(t("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP dung lượng tối đa 5 MB."));
        }
        const res = await interactionApi.uploadReviewImage(file);
        if (!res?.objectKey) {
          throw new Error(t("Không thể tải ảnh lên. Vui lòng thử lại."));
        }
        uploaded.push({ objectKey: res.objectKey, previewUrl: res.url || res.objectKey });
      }
      setMedia((prev) => [...prev, ...uploaded].slice(0, MAX_IMAGES));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("Tải ảnh thất bại.");
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting || uploading) return;

    if (rating < 1 || rating > 5) {
      setError(t("Vui lòng chọn số sao từ 1 đến 5."));
      return;
    }
    if (content.length > MAX_CONTENT_LENGTH) {
      setError(t("Nội dung tối đa {{max}} ký tự.", { max: MAX_CONTENT_LENGTH }));
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);

    const payloadMedia: MediaInputDto[] = media.map((m) => ({
      objectKey: m.objectKey,
      type: "IMAGE",
    }));

    try {
      const saved =
        mode === "edit" && initialReview?.id
          ? await interactionApi.updateReview(initialReview.id, {
              rating,
              content: content.trim(),
              media: payloadMedia,
            })
          : await interactionApi.createReview(target.eventId, {
              rating,
              content: content.trim(),
              media: payloadMedia,
            });
      toast.success(
        mode === "edit"
          ? t("Đã cập nhật đánh giá sự kiện.")
          : t("Cảm ơn bạn đã gửi đánh giá sự kiện!"),
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      const msg = getInteractionErrorMessage(err, t("Không thể lưu đánh giá. Vui lòng thử lại."));
      setError(msg);
      toast.error(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-2xl border app-border app-bg-card p-5 sm:p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-extrabold app-text-main">
                {mode === "edit" ? t("Chỉnh sửa đánh giá") : t("Viết đánh giá sự kiện")}
              </Dialog.Title>
              <Dialog.Description className="text-xs app-text-muted mt-0.5">
                {t("Chia sẻ trải nghiệm thực tế của bạn về sự kiện đã tham dự.")}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t("Đóng")}
                className="p-1.5 rounded-lg app-text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl border app-border bg-slate-50 dark:bg-slate-800/50 p-3">
            {target.eventThumbnail ? (
              <img
                src={target.eventThumbnail}
                alt={target.eventTitle}
                className="w-16 h-12 rounded-xl object-cover shrink-0 border app-border"
              />
            ) : (
              <div className="w-16 h-12 rounded-xl bg-slate-200 dark:bg-slate-700 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold app-text-main truncate">{target.eventTitle}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] app-text-muted">
                {target.organizerName && <span>{target.organizerName}</span>}
                {target.attendedAt && (
                  <span>{t("· Tham dự")}{" "}{formatInteractionDate(target.attendedAt, i18n?.language)}</span>
                )}
              </div>
              {target.attendanceVerified !== false && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <FiCheckCircle className="w-3 h-3" />
                  {t("Đã xác thực tham gia sự kiện")}
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider app-text-muted mb-2">
                {t("Mức độ hài lòng của bạn *")}
              </label>
              <StarRating
                value={rating}
                onChange={setRating}
                size="lg"
                interactive
                showLabel
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="review-content-input" className="text-xs font-bold app-text-sub">
                  {t("Nhận xét chi tiết (không bắt buộc)")}
                </label>
                <span className="text-[11px] font-mono app-text-muted">
                  {content.length} / {MAX_CONTENT_LENGTH}
                </span>
              </div>
              <textarea
                id="review-content-input"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={MAX_CONTENT_LENGTH}
                rows={4}
                placeholder={t("Âm thanh, sân khấu, công tác tổ chức hoặc trải nghiệm check-in như thế nào?")}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2.5 text-sm app-text-main focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold app-text-sub">
                  {t("Hình ảnh thực tế (")}{media.length}/{MAX_IMAGES})
                </span>
                {media.length < MAX_IMAGES && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border app-border text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-50 cursor-pointer"
                  >
                    <FiImage className="w-3.5 h-3.5" />
                    <span>{uploading ? t("Đang tải...") : t("Thêm ảnh")}</span>
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              {media.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {media.map((item, idx) => (
                    <div
                      key={`${item.objectKey}-${idx}`}
                      className="relative w-20 h-20 rounded-xl overflow-hidden border app-border group"
                    >
                      <img
                        src={item.previewUrl}
                        alt={t("Ảnh {{number}}", { number: idx + 1 })}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMedia((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={t("Xóa ảnh {{number}}", { number: idx + 1 })}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                      >
                        <FiTrash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2 border-t app-border">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border app-border text-xs sm:text-sm font-bold app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t("Hủy")}
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
              >
                {submitting
                  ? t("Đang gửi...")
                  : mode === "edit"
                  ? t("Lưu thay đổi")
                  : t("Gửi đánh giá")}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default ReviewModal;
