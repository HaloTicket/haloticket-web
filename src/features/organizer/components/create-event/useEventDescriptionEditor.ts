import { useEffect } from "react";
import { Mark, Node as TiptapNode } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { micromark } from "micromark";
import { sanitizeImageUrl, sanitizeLinkUrl } from "@/utils/blogRichText";
import type { ImageEmbedOptions, MediaEmbedOptions } from "@/utils/editorUtils";

function dimension(value: string | null | undefined) {
  return value && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

function youtubeEmbed(source: string) {
  const url = URL.parse(source);
  if (!url || !["http:", "https:"].includes(url.protocol)) return null;
  const path = url.pathname.split("/");
  const videoId = url.hostname === "youtu.be"
    ? path[1]
    : ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)
      ? (path[1] === "embed" || path[1] === "shorts" ? path[2] : url.searchParams.get("v"))
      : null;
  return videoId && /^[\w-]{11}$/.test(videoId) ? `https://www.youtube.com/embed/${videoId}` : null;
}

function videoAttributes({ source, width, height, altSource, poster }: MediaEmbedOptions) {
  const embed = youtubeEmbed(source);
  const src = embed ?? sanitizeImageUrl(source);
  if (!src) return null;
  return {
    src,
    embed: Boolean(embed),
    width: dimension(width),
    height: dimension(height),
    altSource: sanitizeImageUrl(altSource),
    poster: sanitizeImageUrl(poster),
  };
}

const EventVideo = TiptapNode.create({
  name: "eventVideo",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    // Read all media attributes through the validated rules below.
    const parseHTML = () => null;
    return {
      src: { default: null, parseHTML },
      embed: { default: false, parseHTML },
      width: { default: null, parseHTML },
      height: { default: null, parseHTML },
      altSource: { default: null, parseHTML },
      poster: { default: null, parseHTML },
    };
  },
  parseHTML() {
    return [
      {
        tag: "iframe[src]",
        getAttrs: (el) => {
          const attrs = videoAttributes({
            source: el.getAttribute("src") ?? "",
            width: el.getAttribute("width") ?? undefined,
            height: el.getAttribute("height") ?? undefined,
          });
          return attrs?.embed ? attrs : false;
        },
      },
      {
        tag: "video",
        getAttrs: (el) => {
          const sources = el.querySelectorAll("source[src]");
          return videoAttributes({
            source: el.getAttribute("src") ?? sources[0]?.getAttribute("src") ?? "",
            altSource: sources[el.hasAttribute("src") ? 0 : 1]?.getAttribute("src") ?? undefined,
            poster: el.getAttribute("poster") ?? undefined,
            width: el.getAttribute("width") ?? undefined,
            height: el.getAttribute("height") ?? undefined,
          }) ?? false;
        },
      },
    ];
  },
  renderHTML({ node }) {
    const { src, embed, width, height, altSource, poster } = node.attrs;
    const size = { width: width ?? "100%", height: height ?? 400, style: "max-width: 100%" };
    if (embed) {
      return ["iframe", { ...size, src, title: "YouTube video", allowfullscreen: "", loading: "lazy" }];
    }
    return ["video", { ...size, controls: "", poster }, ["source", { src }], ...(altSource ? [["source", { src: altSource }]] : [])];
  },
});

const EventImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: { default: null, parseHTML: el => sanitizeImageUrl(el.getAttribute("src")) },
      width: { default: null, parseHTML: el => dimension(el.getAttribute("width")) },
      height: { default: null, parseHTML: el => dimension(el.getAttribute("height")) },
    };
  },
  parseHTML() {
    return [{ tag: "img[src]", getAttrs: (el) => {
      const src = sanitizeImageUrl(el.getAttribute("src"));
      return src ? { src } : false;
    } }];
  },
}).configure({ HTMLAttributes: { loading: "lazy" } });

const TextColor = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        parseHTML: (el) => el.style.color,
        renderHTML: ({ color }) => ({ style: `color: ${color}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[style]", getAttrs: (el) => el.style.color ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

function formatDescription(value: string) {
  const template = document.createElement("template");
  template.innerHTML = micromark(value.replace(/^([ \t]*)• /gm, "$1- "), { allowDangerousHtml: true });
  for (const div of template.content.querySelectorAll("div[align]")) {
    const paragraph = document.createElement("p");
    paragraph.style.textAlign = div.getAttribute("align") ?? "";
    paragraph.append(...div.childNodes);
    div.replaceWith(paragraph);
  }
  for (const paragraph of template.content.querySelectorAll("p")) {
    const media = paragraph.firstElementChild;
    if (paragraph.childElementCount === 1 && !paragraph.textContent?.trim() && media?.matches("img, iframe, video")) {
      paragraph.replaceWith(media);
      continue;
    }
    // Preserve single line breaks in descriptions saved by the old textarea.
    for (const text of Array.from(paragraph.childNodes)) {
      if (text.nodeType !== Node.TEXT_NODE) continue;
      const lines = (text.textContent ?? "").split(/\r?\n/);
      if (lines.length > 1) {
        text.replaceWith(...lines.flatMap((line, index) => index ? [document.createElement("br"), line] : [line]));
      }
    }
  }
  return template.innerHTML;
}

export function useEventDescriptionEditor(value: string, onChange: (value: string) => void, label: string) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, isAllowedUri: href => sanitizeLinkUrl(href) !== null } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      EventImage,
      EventVideo,
      TextColor,
    ],
    content: "",
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        class: "prose prose-sm prose-slate dark:prose-invert min-h-64 max-w-none break-words px-5 py-4 app-text-main outline-none [&_img]:mx-auto [&_img]:max-h-[420px] [&_img]:max-w-full [&_img]:rounded-xl [&_img]:object-contain [&_iframe]:rounded-xl [&_video]:rounded-xl",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  useEffect(() => {
    if (!editor || value === (editor.isEmpty ? "" : editor.getHTML())) return;
    editor.commands.setContent(formatDescription(value), { emitUpdate: false });
  }, [editor, value]);

  return editor;
}

export function insertDescriptionImage(editor: ReturnType<typeof useEditor>, image: ImageEmbedOptions) {
  const src = sanitizeImageUrl(image.source);
  if (!src || !editor) return false;
  return editor.chain().focus().insertContentAt(editor.state.selection.to, {
    type: "image",
    attrs: { src, alt: image.alt, width: dimension(image.width), height: dimension(image.height) },
  }).run();
}

export function insertDescriptionVideo(editor: ReturnType<typeof useEditor>, video: MediaEmbedOptions) {
  const attrs = videoAttributes(video);
  if (!attrs || !editor) return false;
  return editor.chain().focus().insertContentAt(editor.state.selection.to, { type: "eventVideo", attrs }).run();
}
