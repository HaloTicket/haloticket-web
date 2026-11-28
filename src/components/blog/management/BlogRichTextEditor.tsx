import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
  type NodeViewProps,
} from "@tiptap/react";
import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Calendar,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  AlertTriangle,
} from "lucide-react";
import type { BlogRichTextDoc } from "@/types/blog";
import { computeBlogWordStats } from "@/utils/blogManagement";
import { resolveBlogImageUrl, sanitizeLinkUrl } from "@/utils/blogRichText";
import type { SelectableBlogEvent } from "./BlogEventSelector";

interface EditorSharedContext {
  mediaMap: Record<string, string>;
  localMedia: Record<string, string>;
  eventsById: Map<string, SelectableBlogEvent>;
  linkedEventIds: Set<string>;
}

const BlogEditorDataContext = createContext<EditorSharedContext>({
  mediaMap: {},
  localMedia: {},
  eventsById: new Map(),
  linkedEventIds: new Set(),
});

const BlogImageNodeView: React.FC<NodeViewProps> = ({ node, deleteNode, updateAttributes, editor }) => {
  const { mediaMap, localMedia } = useContext(BlogEditorDataContext);
  const mediaId = typeof node.attrs.mediaId === "string" ? node.attrs.mediaId : "";
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const resolvedSrc = resolveBlogImageUrl(
    (mediaId ? mediaMap[mediaId] : undefined) ?? node.attrs.src,
    mediaId ? localMedia[mediaId] : undefined,
  );

  return (
    <NodeViewWrapper className="my-4" data-media-id={mediaId}>
      <figure className="overflow-hidden rounded-xl border app-border app-bg-card p-2">
        <div className="relative overflow-hidden rounded-lg bg-slate-100 dark:bg-zinc-900">
          {resolvedSrc ? (
            <img
              src={resolvedSrc}
              alt={alt || caption || ""}
              className="mx-auto max-h-[420px] w-auto object-contain"
            />
          ) : (
            <div className="flex h-32 items-center justify-center text-xs app-text-muted">
              Media ID: {mediaId || "unknown"}
            </div>
          )}
          {editor.isEditable && (
            <button
              type="button"
              onClick={deleteNode}
              aria-label="Xóa hình ảnh"
              className="absolute right-2 top-2 rounded-lg bg-slate-900/80 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {editor.isEditable ? (
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <input
              type="text"
              value={alt}
              onChange={(e) => updateAttributes({ alt: e.target.value })}
              placeholder="Alt text..."
              className="rounded-md border app-border app-bg-page px-2 py-1 text-xs app-text-main focus:border-brand-primary focus:outline-none"
            />
            <input
              type="text"
              value={caption}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              placeholder="Chú thích ảnh..."
              className="rounded-md border app-border app-bg-page px-2 py-1 text-xs app-text-main focus:border-brand-primary focus:outline-none"
            />
          </div>
        ) : (
          caption && (
            <figcaption className="mt-1.5 text-center text-xs app-text-muted">{caption}</figcaption>
          )
        )}
      </figure>
    </NodeViewWrapper>
  );
};

/**
 * Custom Tiptap Image node lưu `mediaId`, `alt`, `caption`.
 * Không bao giờ lưu ảnh Base64 vào nội dung JSON; khi hiển thị trong editor tự tra cứu URL qua `BlogEditorDataContext`.
 */
const BlogImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-media-id"),
        renderHTML: (attrs) => (attrs.mediaId ? { "data-media-id": attrs.mediaId } : {}),
      },
      caption: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-caption") || "",
        renderHTML: (attrs) => (attrs.caption ? { "data-caption": attrs.caption } : {}),
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(BlogImageNodeView);
  },
});

const BlogEventCardNodeView: React.FC<NodeViewProps> = ({ node, deleteNode, editor }) => {
  const { eventsById, linkedEventIds } = useContext(BlogEditorDataContext);
  const eventId = typeof node.attrs.eventId === "string" ? node.attrs.eventId : "";
  const ev = eventsById.get(eventId);
  const isLinked = linkedEventIds.has(eventId);

  return (
    <NodeViewWrapper className="my-4" data-event-card-id={eventId}>
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
          isLinked
            ? "border-brand-primary/35 bg-blue-50/60 dark:bg-blue-950/25"
            : "border-amber-400/70 bg-amber-50/70 dark:bg-amber-950/30"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {ev?.image ? (
            <img
              src={ev.image}
              alt={ev.title}
              className="h-12 w-16 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-zinc-800">
              <Calendar className="h-5 w-5 app-text-muted" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">
              Event Card
            </div>
            <div className="truncate text-sm font-bold app-text-main">
              {ev?.title ?? `Event #${eventId}`}
            </div>
            {!isLinked && (
              <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span>Sự kiện chưa nằm trong danh sách liên kết</span>
              </div>
            )}
          </div>
        </div>

        {editor.isEditable && (
          <button
            type="button"
            onClick={deleteNode}
            aria-label="Xóa thẻ sự kiện"
            className="shrink-0 rounded-lg border app-border app-bg-card p-1.5 text-slate-500 hover:border-rose-400 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </NodeViewWrapper>
  );
};

/**
 * Custom Tiptap EventCard node (`type: "eventCard"`, `attrs: { eventId }`).
 * Xác thực `eventId` theo danh sách sự kiện đã liên kết; hiển thị cảnh báo nếu sự kiện không còn trong danh sách liên kết.
 */
const BlogEventCardExtension = Node.create({
  name: "eventCard",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      eventId: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-event-id") || "",
        renderHTML: (attrs) => ({ "data-event-id": attrs.eventId }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-event-card]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-event-card": "true" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(BlogEventCardNodeView);
  },
});

export interface BlogRichTextEditorHandle {
  insertEventCard: (eventId: string) => void;
  setContent: (doc: BlogRichTextDoc) => void;
  replaceImageIds: (mediaIds: ReadonlyMap<string, string>) => void;
}

export interface BlogRichTextEditorProps {
  value: BlogRichTextDoc;
  mediaMap: Record<string, string>;
  localMedia: Record<string, string>;
  selectableEvents: SelectableBlogEvent[];
  linkedEventIds: string[];
  disabled?: boolean;
  editorHandleRef?: React.MutableRefObject<BlogRichTextEditorHandle | null>;
  onChange: (doc: BlogRichTextDoc) => void;
  onImageSelected: (file: File) => string;
  onLinkEventIfNeeded: (eventId: string) => void;
}

const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Trình soạn thảo Rich Text dùng chung (Tiptap v3) cho Admin và Organizer.
 * Hỗ trợ H2–H4, định dạng văn bản, căn lề, liên kết an toàn, danh sách, trích dẫn, bảng,
 * Chèn ảnh cục bộ qua nút chọn, kéo thả hoặc dán và chèn thẻ sự kiện có kiểm tra liên kết.
 */
export const BlogRichTextEditor: React.FC<BlogRichTextEditorProps> = ({
  value,
  mediaMap,
  localMedia,
  selectableEvents,
  linkedEventIds,
  disabled = false,
  editorHandleRef,
  onChange,
  onImageSelected,
  onLinkEventIfNeeded,
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [eventPickerOpen, setEventPickerOpen] = useState(false);

  const eventsById = useMemo(() => {
    const map = new Map<string, SelectableBlogEvent>();
    for (const ev of selectableEvents) map.set(ev.id, ev);
    return map;
  }, [selectableEvents]);

  const sharedContextValue = useMemo<EditorSharedContext>(
    () => ({
      mediaMap,
      localMedia,
      eventsById,
      linkedEventIds: new Set(linkedEventIds),
    }),
    [mediaMap, localMedia, eventsById, linkedEventIds],
  );

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        code: false,
        codeBlock: false,
        link: {
          openOnClick: false,
          autolink: true,
          validate: (href) => sanitizeLinkUrl(href) !== null,
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: t("Bắt đầu viết nội dung bài viết tại đây..."),
      }),
      BlogImageExtension,
      BlogEventCardExtension,
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const insertLocalImage = (file: File, targetEditor: ReturnType<typeof useEditor>) => {
    if (!targetEditor || disabled) return;
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setUploadError(t("Chỉ hỗ trợ ảnh định dạng JPG, PNG, WEBP hoặc GIF."));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError(t("Kích thước hình ảnh tối đa 10MB."));
      return;
    }

    setUploadError(null);
    targetEditor.chain().focus().insertContent({
      type: "image",
      attrs: { mediaId: onImageSelected(file), alt: file.name.replace(/\.[^.]+$/, ""), caption: "" },
    }).run();
  };

  const editor = useEditor({
    extensions,
    content: value,
    editable: !disabled,
    editorProps: {
      attributes: {
        class:
          "min-h-[360px] px-4 py-4 focus:outline-none prose prose-slate dark:prose-invert max-w-none text-[15px] leading-relaxed",
      },
      handleDrop: (_view, event) => {
        if (disabled) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          ACCEPTED_IMAGE_TYPES.has(f.type),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        for (const file of files) {
          insertLocalImage(file, editor);
        }
        return true;
      },
      handlePaste: (_view, event) => {
        if (disabled) return false;
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          ACCEPTED_IMAGE_TYPES.has(f.type),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        for (const file of files) {
          insertLocalImage(file, editor);
        }
        return true;
      },
    },
    onUpdate: ({ editor: instance }) => {
      onChange(instance.getJSON() as BlogRichTextDoc);
    },
  });

  useEffect(() => {
    if (editor) {
      editor.setEditable(!disabled, false);
    }
  }, [editor, disabled]);

  useEffect(() => {
    if (!editorHandleRef) return;
    editorHandleRef.current = {
      insertEventCard: (eventId: string) => {
        if (!editor || disabled) return;
        onLinkEventIfNeeded(eventId);
        editor
          .chain()
          .focus()
          .insertContent({ type: "eventCard", attrs: { eventId } })
          .run();
      },
      setContent: (doc: BlogRichTextDoc) => {
        if (!editor) return;
        editor.commands.setContent(doc, { emitUpdate: false });
      },
      replaceImageIds: (mediaIds) => {
        if (!editor) return;
        const transaction = editor.state.tr;
        transaction.doc.descendants((node, position) => {
          if (node.type.name !== "image") return;
          const mediaId = mediaIds.get(node.attrs.mediaId);
          if (mediaId) transaction.setNodeMarkup(position, undefined, { ...node.attrs, mediaId });
        });
        if (transaction.docChanged) {
          editor.view.dispatch(transaction.setMeta("preventUpdate", true).setMeta("addToHistory", false));
        }
      },
    };
  }, [editor, disabled, editorHandleRef, onLinkEventIfNeeded]);

  const stats = useMemo(() => computeBlogWordStats(value), [value]);

  const handleSetLink = () => {
    if (!editor || disabled) return;
    const previousUrl = (editor.getAttributes("link").href as string) || "";
    const input = window.prompt(t("Nhập đường dẫn liên kết (http/https/mailto/tel):"), previousUrl);
    if (input === null) return;
    const trimmed = input.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const safe = sanitizeLinkUrl(trimmed);
    if (!safe) {
      setUploadError(t("Liên kết không hợp lệ hoặc không an toàn."));
      return;
    }
    setUploadError(null);
    editor.chain().focus().extendMarkRange("link").setLink({ href: safe }).run();
  };

  const toolbarBtnClass = (active = false) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-40 ${
      active
        ? "bg-brand-primary text-white"
        : "app-text-main hover:bg-slate-100 dark:hover:bg-zinc-800"
    }`;

  return (
    <div className="overflow-hidden rounded-2xl border app-border app-bg-card">
      {/* Thanh công cụ soạn thảo */}
      <div className="flex flex-wrap items-center gap-1 border-b app-border bg-slate-50/80 dark:bg-zinc-900/60 px-2.5 py-2">
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          title="Heading 2"
          aria-label="Heading 2"
          className={toolbarBtnClass(editor?.isActive("heading", { level: 2 }))}
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          title="Heading 3"
          aria-label="Heading 3"
          className={toolbarBtnClass(editor?.isActive("heading", { level: 3 }))}
        >
          <Heading3 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 4 }).run()}
          title="Heading 4"
          aria-label="Heading 4"
          className={toolbarBtnClass(editor?.isActive("heading", { level: 4 }))}
        >
          <Heading4 className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />

        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBold().run()}
          title={t("In đậm")}
          aria-label={t("In đậm")}
          className={toolbarBtnClass(editor?.isActive("bold"))}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          title={t("In nghiêng")}
          aria-label={t("In nghiêng")}
          className={toolbarBtnClass(editor?.isActive("italic"))}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          title={t("Gạch chân")}
          aria-label={t("Gạch chân")}
          className={toolbarBtnClass(editor?.isActive("underline"))}
        >
          <UnderlineIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          title={t("Gạch ngang")}
          aria-label={t("Gạch ngang")}
          className={toolbarBtnClass(editor?.isActive("strike"))}
        >
          <Strikethrough className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />

        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          title={t("Danh sách chấm đầu dòng")}
          aria-label={t("Danh sách chấm đầu dòng")}
          className={toolbarBtnClass(editor?.isActive("bulletList"))}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          title={t("Danh sách đánh số")}
          aria-label={t("Danh sách đánh số")}
          className={toolbarBtnClass(editor?.isActive("orderedList"))}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          title={t("Trích dẫn")}
          aria-label={t("Trích dẫn")}
          className={toolbarBtnClass(editor?.isActive("blockquote"))}
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          title={t("Đường phân cách")}
          aria-label={t("Đường phân cách")}
          className={toolbarBtnClass(false)}
        >
          <Minus className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />

        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          title={t("Căn trái")}
          aria-label={t("Căn trái")}
          className={toolbarBtnClass(editor?.isActive({ textAlign: "left" }))}
        >
          <AlignLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          title={t("Căn giữa")}
          aria-label={t("Căn giữa")}
          className={toolbarBtnClass(editor?.isActive({ textAlign: "center" }))}
        >
          <AlignCenter className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          title={t("Căn phải")}
          aria-label={t("Căn phải")}
          className={toolbarBtnClass(editor?.isActive({ textAlign: "right" }))}
        >
          <AlignRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
          title={t("Căn đều")}
          aria-label={t("Căn đều")}
          className={toolbarBtnClass(editor?.isActive({ textAlign: "justify" }))}
        >
          <AlignJustify className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />

        <button
          type="button"
          disabled={disabled || !editor}
          onClick={handleSetLink}
          title={t("Chèn liên kết")}
          aria-label={t("Chèn liên kết")}
          className={toolbarBtnClass(editor?.isActive("link"))}
        >
          <Link2 className="h-4 w-4" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && editor) insertLocalImage(file, editor);
            if (fileInputRef.current) fileInputRef.current.value = "";
          }}
        />
        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() => fileInputRef.current?.click()}
          title={t("Tải ảnh chèn vào bài viết")}
          aria-label={t("Tải ảnh chèn vào bài viết")}
          className={toolbarBtnClass(false)}
        >
          <ImagePlus className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={disabled || !editor}
          onClick={() =>
            editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
          title={t("Chèn bảng 3x3")}
          aria-label={t("Chèn bảng 3x3")}
          className={toolbarBtnClass(editor?.isActive("table"))}
        >
          <TableIcon className="h-4 w-4" />
        </button>

        <div className="relative">
          <button
            type="button"
            disabled={disabled || !editor || selectableEvents.length === 0}
            onClick={() => setEventPickerOpen((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border app-border app-bg-card px-2 text-xs font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary disabled:opacity-40 cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Chèn sự kiện")}</span>
          </button>

          {eventPickerOpen && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-xl border app-border app-bg-card p-2 shadow-xl">
              <div className="mb-1.5 px-1 text-[11px] font-bold app-text-muted">
                {t("Chọn sự kiện để chèn vào nội dung")}
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {selectableEvents.slice(0, 20).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      onLinkEventIfNeeded(ev.id);
                      editor
                        ?.chain()
                        .focus()
                        .insertContent({ type: "eventCard", attrs: { eventId: ev.id } })
                        .run();
                      setEventPickerOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs app-text-main hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <span className="truncate font-medium">{ev.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />

        <button
          type="button"
          disabled={disabled || !editor?.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
          title={t("Hoàn tác")}
          aria-label={t("Hoàn tác")}
          className={toolbarBtnClass(false)}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || !editor?.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
          title={t("Làm lại")}
          aria-label={t("Làm lại")}
          className={toolbarBtnClass(false)}
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="border-b border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {uploadError}
        </div>
      )}

      <BlogEditorDataContext.Provider value={sharedContextValue}>
        <EditorContent editor={editor} />
      </BlogEditorDataContext.Provider>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t app-border bg-slate-50/60 dark:bg-zinc-900/40 px-4 py-2 text-xs app-text-muted">
        <span>{t("Hỗ trợ kéo thả hoặc dán trực tiếp hình ảnh vào trình soạn thảo.")}</span>
        <div className="flex items-center gap-3 font-medium">
          <span>{t("{{count}} từ", { count: stats.wordCount })}</span>
          <span>•</span>
          <span>{t("{{minutes}} phút đọc", { minutes: stats.readingTime })}</span>
        </div>
      </div>
    </div>
  );
};

export default BlogRichTextEditor;
