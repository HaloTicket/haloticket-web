import React, { useMemo } from "react";
import type {
  BlogLinkedEvent,
  BlogRichTextDoc,
  BlogRichTextMark,
  BlogRichTextNode,
} from "@/types/blog";
import {
  extractBlogHeadings,
  isBlogRichTextDoc,
  isExternalHttpUrl,
  resolveBlogImageUrl,
  sanitizeLinkUrl,
} from "@/utils/blogRichText";
import { BlogEventCard } from "./BlogEventCard";

export interface BlogRichTextRendererProps {
  content: BlogRichTextDoc | null | undefined;
  /** Bản đồ mediaId -> URL ảnh đã được backend cấp. */
  media?: Record<string, string>;
  localMedia?: Record<string, string>;
  /** Danh sách eventId được phép hiển thị (từ relatedEventIds của bài viết). Ngăn tra cứu sự kiện tùy ý. */
  allowedEventIds?: readonly string[];
  /** Dữ liệu sự kiện thực tế đã được nạp theo allowedEventIds. */
  eventsById?: ReadonlyMap<string, BlogLinkedEvent> | Record<string, BlogLinkedEvent>;
  className?: string;
}

const VALID_TEXT_ALIGNS = new Set(["left", "center", "right", "justify"]);

function getTextAlignClass(align: unknown): string {
  if (typeof align !== "string" || !VALID_TEXT_ALIGNS.has(align)) return "";
  switch (align) {
    case "center":
      return "text-center";
    case "right":
      return "text-right";
    case "justify":
      return "text-justify";
    default:
      return "text-left";
  }
}

function renderMarks(
  text: string,
  marks: BlogRichTextMark[] | undefined,
  keyPrefix: string,
): React.ReactNode {
  if (!Array.isArray(marks) || marks.length === 0) return text;

  return marks.reduce<React.ReactNode>((acc, mark, index) => {
    if (!mark || typeof mark !== "object") return acc;
    const key = `${keyPrefix}-m${index}`;
    switch (mark.type) {
      case "bold":
        return (
          <strong key={key} className="font-bold app-text-main">
            {acc}
          </strong>
        );
      case "italic":
        return <em key={key}>{acc}</em>;
      case "underline":
        return <u key={key}>{acc}</u>;
      case "strike":
        return <s key={key}>{acc}</s>;
      case "link": {
        const safeHref = sanitizeLinkUrl(mark.attrs?.href);
        if (!safeHref) return acc;
        const external = isExternalHttpUrl(safeHref);
        return (
          <a
            key={key}
            href={safeHref}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer nofollow" : undefined}
            className="font-semibold text-brand-primary underline decoration-brand-primary/40 underline-offset-4 transition-colors hover:text-[var(--color-brand-hover)] hover:decoration-brand-primary"
          >
            {acc}
          </a>
        );
      }
      default:
        return acc;
    }
  }, text);
}

/**
 * Trình hiển thị nội dung Rich Text JSON (Tiptap AST) dùng chung cho Customer, Admin và Organizer preview.
 * Tuyệt đối không dùng raw HTML (`dangerouslySetInnerHTML`), kiểm tra URL an toàn và chỉ hiển thị EventCard nằm trong `allowedEventIds`.
 */
export const BlogRichTextRenderer: React.FC<BlogRichTextRendererProps> = ({
  content,
  media,
  localMedia,
  allowedEventIds,
  eventsById,
  className = "",
}) => {
  const headingIds = useMemo(() => {
    return extractBlogHeadings(content).map((h) => h.id);
  }, [content]);

  const allowedEventIdSet = useMemo(() => {
    return new Set(
      (allowedEventIds ?? [])
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean),
    );
  }, [allowedEventIds]);

  const lookupEvent = (eventId: string): BlogLinkedEvent | undefined => {
    if (!eventsById) return undefined;
    if (eventsById instanceof Map) return eventsById.get(eventId);
    return (eventsById as Record<string, BlogLinkedEvent>)[eventId];
  };

  if (!isBlogRichTextDoc(content) || !Array.isArray(content.content)) {
    return null;
  }

  let headingCursor = 0;

  const renderNodes = (
    nodes: BlogRichTextNode[] | undefined,
    path: string,
  ): React.ReactNode => {
    if (!Array.isArray(nodes) || nodes.length === 0) return null;
    return nodes.map((node, idx) => renderNode(node, `${path}-${idx}`));
  };

  const renderNode = (
    node: BlogRichTextNode | null | undefined,
    key: string,
  ): React.ReactNode => {
    if (!node || typeof node !== "object") return null;

    switch (node.type) {
      case "text": {
        if (typeof node.text !== "string") return null;
        return (
          <React.Fragment key={key}>
            {renderMarks(node.text, node.marks, key)}
          </React.Fragment>
        );
      }

      case "hardBreak":
        return <br key={key} />;

      case "horizontalRule":
        return (
          <hr
            key={key}
            className="my-8 border-t border-slate-200 dark:border-zinc-700"
          />
        );

      case "paragraph": {
        const alignClass = getTextAlignClass(node.attrs?.textAlign);
        return (
          <p
            key={key}
            className={`my-4 text-[15.5px] leading-7.5 app-text-main/90 ${alignClass}`}
          >
            {renderNodes(node.content, key)}
          </p>
        );
      }

      case "heading": {
        const level = Number(node.attrs?.level);
        if (level !== 2 && level !== 3 && level !== 4) return null;
        const alignClass = getTextAlignClass(node.attrs?.textAlign);
        const children = renderNodes(node.content, key);
        const hasText = Array.isArray(node.content) && node.content.length > 0;
        const id = hasText ? headingIds[headingCursor++] : undefined;

        if (level === 2) {
          return (
            <h2
              key={key}
              id={id}
              className={`scroll-mt-28 mt-9 mb-4 border-l-4 border-brand-primary pl-3.5 text-xl sm:text-2xl font-extrabold tracking-tight app-text-main ${alignClass}`}
            >
              {children}
            </h2>
          );
        }
        if (level === 3) {
          return (
            <h3
              key={key}
              id={id}
              className={`scroll-mt-28 mt-7 mb-3 text-lg sm:text-xl font-bold app-text-main ${alignClass}`}
            >
              {children}
            </h3>
          );
        }
        return (
          <h4
            key={key}
            id={id}
            className={`scroll-mt-28 mt-5 mb-2 text-base sm:text-lg font-bold app-text-main ${alignClass}`}
          >
            {children}
          </h4>
        );
      }

      case "bulletList":
        return (
          <ul
            key={key}
            className="my-4 list-disc space-y-2 pl-6 text-[15.5px] leading-7 app-text-main/90"
          >
            {renderNodes(node.content, key)}
          </ul>
        );

      case "orderedList":
        return (
          <ol
            key={key}
            className="my-4 list-decimal space-y-2 pl-6 text-[15.5px] leading-7 app-text-main/90"
          >
            {renderNodes(node.content, key)}
          </ol>
        );

      case "listItem":
        return (
          <li key={key} className="[&>p]:my-1">
            {renderNodes(node.content, key)}
          </li>
        );

      case "blockquote":
        return (
          <blockquote
            key={key}
            className="my-6 rounded-r-xl border-l-4 border-brand-primary bg-slate-100/80 dark:bg-zinc-900/70 px-5 py-3.5 italic app-text-main/90 [&>p]:my-1.5"
          >
            {renderNodes(node.content, key)}
          </blockquote>
        );

      case "table":
        return (
          <div
            key={key}
            className="my-6 w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-700"
          >
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <tbody>{renderNodes(node.content, key)}</tbody>
            </table>
          </div>
        );

      case "tableRow":
        return (
          <tr
            key={key}
            className="border-b border-slate-200 dark:border-zinc-700 last:border-b-0"
          >
            {renderNodes(node.content, key)}
          </tr>
        );

      case "tableHeader": {
        const colSpan =
          typeof node.attrs?.colspan === "number" ? node.attrs.colspan : undefined;
        const rowSpan =
          typeof node.attrs?.rowspan === "number" ? node.attrs.rowspan : undefined;
        const alignClass = getTextAlignClass(node.attrs?.align);
        return (
          <th
            key={key}
            colSpan={colSpan}
            rowSpan={rowSpan}
            className={`bg-slate-100/90 dark:bg-zinc-800/80 px-4 py-2.5 font-bold app-text-main [&>p]:my-0 ${alignClass}`}
          >
            {renderNodes(node.content, key)}
          </th>
        );
      }

      case "tableCell": {
        const colSpan =
          typeof node.attrs?.colspan === "number" ? node.attrs.colspan : undefined;
        const rowSpan =
          typeof node.attrs?.rowspan === "number" ? node.attrs.rowspan : undefined;
        const alignClass = getTextAlignClass(node.attrs?.align);
        return (
          <td
            key={key}
            colSpan={colSpan}
            rowSpan={rowSpan}
            className={`px-4 py-2.5 app-text-main/90 [&>p]:my-0 ${alignClass}`}
          >
            {renderNodes(node.content, key)}
          </td>
        );
      }

      case "image": {
        const mediaId =
          typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId.trim() : "";
        const rawSrc = mediaId ? media?.[mediaId] : node.attrs?.src;
        const safeSrc = resolveBlogImageUrl(rawSrc, mediaId ? localMedia?.[mediaId] : undefined);
        if (!safeSrc) return null;

        const alt =
          typeof node.attrs?.alt === "string" ? node.attrs.alt.trim() : "";
        const caption =
          typeof node.attrs?.caption === "string" ? node.attrs.caption.trim() : "";

        return (
          <figure key={key} className="my-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-zinc-700/70 bg-slate-100 dark:bg-zinc-900">
              <img
                src={safeSrc}
                alt={alt || caption || ""}
                loading="lazy"
                className="w-full h-auto max-h-[560px] object-cover"
              />
            </div>
            {caption && (
              <figcaption className="mt-2 text-center text-xs app-text-muted">
                {caption}
              </figcaption>
            )}
          </figure>
        );
      }

      case "eventCard": {
        const eventId =
          typeof node.attrs?.eventId === "string" ? node.attrs.eventId.trim() : "";
        if (!eventId || !allowedEventIdSet.has(eventId)) return null;
        const linkedEvent = lookupEvent(eventId);
        if (!linkedEvent) return null;
        return <BlogEventCard key={key} event={linkedEvent} variant="inline" />;
      }

      default:
        return null;
    }
  };

  return (
    <div className={`blog-rich-text break-words ${className}`}>
      {renderNodes(content.content, "doc")}
    </div>
  );
};

export default BlogRichTextRenderer;
