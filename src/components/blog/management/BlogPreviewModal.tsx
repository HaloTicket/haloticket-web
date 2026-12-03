import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar, ChevronDown, ChevronUp, Clock, List, Monitor, Smartphone, Tag, X } from "lucide-react";
import type {
  BlogAuthorType,
  BlogLinkedEvent,
  BlogRichTextDoc,
  BlogTerm,
} from "@/types/blog";
import { BlogAuthorBadge } from "@/components/blog/BlogAuthorBadge";
import { BlogEventCard } from "@/components/blog/BlogEventCard";
import { BlogRichTextRenderer } from "@/components/blog/BlogRichTextRenderer";
import { BlogTableOfContents } from "@/features/blog/components/BlogTableOfContents";
import {
  extractBlogHeadings,
  formatBlogDate,
  resolveBlogImageUrl,
} from "@/utils/blogRichText";

export interface BlogPreviewContentProps {
  title: string;
  excerpt?: string | null;
  content: BlogRichTextDoc;
  authorType: BlogAuthorType;
  authorName?: string;
  authorAvatarUrl?: string | null;
  organizerProfileId?: string | null;
  category?: BlogTerm | null;
  tags?: BlogTerm[];
  coverUrl?: string | null;
  localCoverUrl?: string;
  coverAlt?: string | null;
  coverCaption?: string | null;
  readingTime?: number;
  updatedAt?: string | null;
  media?: Record<string, string>;
  localMedia?: Record<string, string>;
  relatedEventIds: string[];
  eventsById: ReadonlyMap<string, BlogLinkedEvent>;
  compact?: boolean;
  bodyHeading?: string;
  bodyContainerId?: string;
  bodyContainerRef?: React.Ref<HTMLDivElement>;
  collapsedBody?: boolean;
  bodyClipped?: boolean;
  onBodyFocusExpand?: () => void;
  onToggleBodyExpand?: () => void;
}

/**
 * Khối xem trước bài viết dùng CHUNG `BlogRichTextRenderer` như trang Customer `/blog/:slug`.
 * Không bao giờ gọi API tăng lượt đọc hay công khai bài viết.
 */
export const BlogPreviewArticle: React.FC<BlogPreviewContentProps> = ({
  title,
  excerpt,
  content,
  authorType,
  authorName,
  authorAvatarUrl,
  organizerProfileId,
  category,
  tags = [],
  coverUrl,
  localCoverUrl,
  coverAlt,
  coverCaption,
  readingTime = 1,
  updatedAt,
  media,
  localMedia,
  relatedEventIds,
  eventsById,
  compact = false,
  bodyHeading,
  bodyContainerId,
  bodyContainerRef,
  collapsedBody = false,
  bodyClipped = false,
  onBodyFocusExpand,
  onToggleBodyExpand,
}) => {
  const { t } = useTranslation();
  const headings = useMemo(() => extractBlogHeadings(content), [content]);
  const safeCover = resolveBlogImageUrl(coverUrl, localCoverUrl);
  const linkedEvents = useMemo(
    () =>
      relatedEventIds
        .map((id) => eventsById.get(id))
        .filter((ev): ev is BlogLinkedEvent => Boolean(ev)),
    [relatedEventIds, eventsById],
  );

  return (
    <article className="space-y-5">
      <header className="space-y-3">
        <div>
          <span className="inline-flex items-center rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">
            {category?.name ?? t("Khác")}
          </span>
        </div>
        <h1 data-blog-risk-field="title" className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight app-text-main">
          {title || t("(Chưa có tiêu đề)")}
        </h1>
        {excerpt && <p data-blog-risk-field="excerpt" className="text-sm sm:text-base leading-relaxed app-text-muted">{excerpt}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y app-border py-3">
          <BlogAuthorBadge
            author={{
              name: authorName || (authorType === "ADMIN" ? "HaloTicket" : t("Ban tổ chức")),
              type: authorType,
              avatarUrl: authorAvatarUrl,
              organizerProfileId,
            }}
            variant="detailed"
          />
          <div className="flex items-center gap-3 text-xs app-text-muted">
            {updatedAt && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatBlogDate(updatedAt)}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("{{minutes}} phút đọc", { minutes: Math.max(1, readingTime) })}</span>
            </span>
          </div>
        </div>
      </header>

      {safeCover && (
        <figure className="space-y-1.5">
          <div className="overflow-hidden rounded-2xl border app-border bg-slate-100 dark:bg-zinc-900">
            <img
              src={safeCover}
              alt={coverAlt || title}
              className="aspect-[16/9] w-full object-cover"
            />
          </div>
          {coverCaption && (
            <figcaption className="text-center text-xs app-text-muted">{coverCaption}</figcaption>
          )}
        </figure>
      )}

      {bodyHeading && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900/50">
          <h4 className="inline-flex items-center gap-2 text-xs font-extrabold app-text-main">
            <List className="size-4 shrink-0 text-slate-600 dark:text-zinc-300" aria-hidden="true" />
            <span>{bodyHeading}</span>
          </h4>
          {onToggleBodyExpand && (bodyClipped || !collapsedBody) && (
            <button
              type="button"
              onClick={onToggleBodyExpand}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
            >
              <span>{t(collapsedBody ? "blog.moderation.expandShort" : "blog.moderation.collapseShort")}</span>
              {collapsedBody ? (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      )}
      {!compact && headings.length > 0 && (
        <BlogTableOfContents
          headings={headings}
          defaultCollapsed
          onSelectHeading={collapsedBody ? onBodyFocusExpand : undefined}
        />
      )}

      <div className="relative">
        <div
          id={bodyContainerId}
          ref={bodyContainerRef}
          className={collapsedBody ? "max-h-[15rem] overflow-clip" : undefined}
          onFocusCapture={(event) => {
            if (collapsedBody && bodyClipped && onBodyFocusExpand
              && event.target.getBoundingClientRect().bottom > event.currentTarget.getBoundingClientRect().bottom) {
              onBodyFocusExpand();
            }
          }}
        >
          <div className="space-y-5">
            <BlogRichTextRenderer
              content={content}
              media={media}
              localMedia={localMedia}
              allowedEventIds={relatedEventIds}
              eventsById={eventsById}
            />

            <div className="flex flex-wrap items-center gap-2 border-t app-border pt-4">
              <Tag className="h-3.5 w-3.5 app-text-muted" aria-hidden="true" />
              {(tags.length ? tags : [{ id: "", name: t("Khác") }]).map((tag) => (
                <span key={tag.id} data-blog-risk-field={tag.id ? "tag" : undefined} className="rounded-full border app-border app-bg-card px-3 py-1 text-xs font-semibold app-text-muted">
                  #{tag.name}
                </span>
              ))}
            </div>

            {linkedEvents.length > 0 && (
              <div className="space-y-2.5 border-t app-border pt-4">
                <h3 className="text-sm font-extrabold app-text-main">{t("Sự kiện liên quan")}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {linkedEvents.map((ev) => (
                    <BlogEventCard key={ev.id} event={ev} variant="sidebar" />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {collapsedBody && bodyClipped && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[var(--bg-card)] via-[var(--bg-card)]/85 to-transparent"
          />
        )}
      </div>
    </article>
  );
};

export interface BlogPreviewModalProps extends BlogPreviewContentProps {
  open: boolean;
  onClose: () => void;
}

/** Modal xem trước bài viết hỗ trợ chuyển đổi bố cục Desktop / Mobile mà không tạo lượt xem. */
export const BlogPreviewModal: React.FC<BlogPreviewModalProps> = ({
  open,
  onClose,
  ...articleProps
}) => {
  const { t } = useTranslation();
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Xem trước bài viết")}
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div data-dashboard-surface="elevated" className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border app-border app-bg-page shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b app-border app-bg-card px-5 py-3">
          <div>
            <h2 className="text-sm font-extrabold app-text-main">{t("Xem trước bài viết")}</h2>
            <p className="text-xs app-text-muted">
              {t("Chế độ xem trước không tính lượt đọc và không hiển thị công khai.")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border app-border p-0.5 app-bg-page">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  viewport === "desktop"
                    ? "bg-brand-primary text-white"
                    : "app-text-muted hover:app-text-main"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  viewport === "mobile"
                    ? "bg-brand-primary text-white"
                    : "app-text-muted hover:app-text-main"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mobile</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("Đóng xem trước")}
              className="rounded-lg border app-border p-1.5 app-text-muted hover:app-text-main cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div
            className={`mx-auto rounded-2xl border app-border app-bg-card p-6 transition-all ${
              viewport === "mobile" ? "max-w-[390px]" : "max-w-3xl"
            }`}
          >
            <BlogPreviewArticle {...articleProps} compact={viewport === "mobile"} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default BlogPreviewModal;
