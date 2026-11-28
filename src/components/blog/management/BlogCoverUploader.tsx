import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";
import { resolveBlogImageUrl } from "@/utils/blogRichText";

export interface BlogCoverUploaderProps {
  coverMediaId: string;
  coverUrl?: string | null;
  localCoverUrl?: string;
  coverAlt: string;
  coverCaption: string;
  disabled?: boolean;
  onImageSelected: (file: File) => void;
  onClear: () => void;
  onAltChange: (alt: string) => void;
  onCaptionChange: (caption: string) => void;
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_COVER_BYTES = 10 * 1024 * 1024;

/** Chọn và xem trước ảnh bìa trước khi lưu bài. */
export const BlogCoverUploader: React.FC<BlogCoverUploaderProps> = ({
  coverMediaId,
  coverUrl,
  localCoverUrl,
  coverAlt,
  coverCaption,
  disabled = false,
  onImageSelected,
  onClear,
  onAltChange,
  onCaptionChange,
}) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const safePreview = resolveBlogImageUrl(coverUrl, localCoverUrl);

  const handleFile = (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError(t("Chỉ hỗ trợ ảnh định dạng JPG, PNG, WEBP hoặc GIF."));
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setError(t("Kích thước ảnh bìa tối đa 10MB."));
      return;
    }

    setError(null);
    onImageSelected(file);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold app-text-main">{t("Ảnh bìa")}</span>
        {coverMediaId && !disabled && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("Xóa ảnh")}</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />

      {coverMediaId ? (
        <div className="space-y-2">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border app-border bg-slate-100 dark:bg-zinc-900">
            {safePreview ? (
              <img
                src={safePreview}
                alt={coverAlt || t("Ảnh bìa bài viết")}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center text-xs app-text-muted">
                <ImagePlus className="h-6 w-6 opacity-70" aria-hidden="true" />
                <span className="truncate max-w-full font-mono text-[11px]">{coverMediaId}</span>
              </div>
            )}
            {!disabled && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/80 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-slate-900 cursor-pointer"
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("Thay ảnh")}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed app-border bg-slate-50/60 dark:bg-zinc-900/40 px-4 py-6 text-center transition-colors hover:border-brand-primary disabled:opacity-60 cursor-pointer"
        >
          <UploadCloud className="h-6 w-6 text-brand-primary" aria-hidden="true" />
          <div className="text-xs font-semibold app-text-main">
            {t("Chọn ảnh bìa")}
          </div>
          <div className="text-[11px] app-text-muted">JPG, PNG, WEBP, GIF (tối đa 10MB)</div>
        </button>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="space-y-2">
        <input
          type="text"
          value={coverAlt}
          maxLength={300}
          disabled={disabled}
          onChange={(e) => onAltChange(e.target.value)}
          placeholder={t("Văn bản thay thế ảnh bìa (Alt text)")}
          className="w-full rounded-lg border app-border app-bg-card px-2.5 py-1.5 text-xs app-text-main focus:border-brand-primary focus:outline-none"
        />
        <input
          type="text"
          value={coverCaption}
          maxLength={500}
          disabled={disabled}
          onChange={(e) => onCaptionChange(e.target.value)}
          placeholder={t("Chú thích ảnh bìa (tùy chọn)")}
          className="w-full rounded-lg border app-border app-bg-card px-2.5 py-1.5 text-xs app-text-main focus:border-brand-primary focus:outline-none"
        />
      </div>
    </div>
  );
};

export default BlogCoverUploader;
