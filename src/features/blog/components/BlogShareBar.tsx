import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Link2 } from "lucide-react";
import { toast } from "sonner";

interface BlogShareBarProps {
  title: string;
  url?: string;
  label?: string;
  className?: string;
}

/**
 * Thanh chia sẻ bài viết: chia sẻ lên Facebook, X và sao chép liên kết kèm phản hồi toast.
 */
export const BlogShareBar: React.FC<BlogShareBarProps> = ({
  title,
  url,
  label,
  className = "",
}) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const shareUrl =
    url || (typeof window !== "undefined" ? window.location.href : "");

  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const xHref = `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(title)}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      toast.success(t("Đã sao chép liên kết bài viết"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("Không thể sao chép liên kết"));
    }
  };

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      {label && (
        <span className="text-xs sm:text-sm font-semibold app-text-muted">
          {label}
        </span>
      )}

      <a
        href={facebookHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("Chia sẻ lên Facebook")}
        title={t("Chia sẻ lên Facebook")}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1877F2] text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4v2.2H8v3h2.4V21h3.1z" />
        </svg>
      </a>

      <a
        href={xHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("Chia sẻ lên X")}
        title={t("Chia sẻ lên X")}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-zinc-700 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>

      <button
        type="button"
        onClick={handleCopyLink}
        aria-label={t("Sao chép liên kết")}
        title={t("Sao chép liên kết")}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 dark:border-zinc-700 app-bg-card app-text-main transition-colors hover:border-brand-primary hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
        ) : (
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};

export default BlogShareBar;
