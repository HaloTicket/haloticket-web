import type { RiskEvidence } from "@/types/ai";

export function findBlogEvidence(preview: HTMLElement, piece: RiskEvidence): Range | null {
  if (!piece.text.trim()) return null;

  const tagIndex = /^tags\[(\d+)\]$/.exec(piece.field);
  const field = tagIndex
    ? Array.from(preview.querySelectorAll('[data-blog-risk-field="tag"]'))
      .sort((left, right) => {
        const a = left.textContent ?? "";
        const b = right.textContent ?? "";
        return a === b ? 0 : a < b ? -1 : 1;
      })[Number(tagIndex[1])]
    : piece.field === "content"
      ? preview.querySelector(".blog-rich-text")
      : piece.field === "title" || piece.field === "excerpt"
        ? preview.querySelector(`[data-blog-risk-field="${piece.field}"]`)
        : null;
  if (!field) return null;

  const text = field.textContent ?? "";
  let start = text.indexOf(piece.text);
  if (start < 0) return null;
  if (text.indexOf(piece.text, start + 1) >= 0) {
    if (piece.start === undefined || !Number.isInteger(piece.start) || piece.start < 0) return null;
    // The scanner reports Unicode code points, but DOM Range offsets use UTF-16.
    const offset = Array.from(text).slice(0, piece.start).join("").length;
    if (!text.startsWith(piece.text, offset)) return null;
    start = offset;
  }

  const end = start + piece.text.length;
  const document = preview.ownerDocument;
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  let foundStart = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const stop = offset + (node as Text).length;
    if (!foundStart && stop > start) {
      range.setStart(node, start - offset);
      foundStart = true;
    }
    if (foundStart && stop >= end) {
      range.setEnd(node, end - offset);
      if (piece.field === "content") {
        const block = "p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption";
        const startElement = range.startContainer.parentElement;
        const endElement = range.endContainer.parentElement;
        if (startElement?.closest(block) !== endElement?.closest(block)) return null;
        if (startElement?.closest("article") !== preview.querySelector("article")) return null;
      }
      return range;
    }
    offset = stop;
  }
  return null;
}

export function selectBlogEvidence(range: Range) {
  const element = range.startContainer.parentElement;
  if (!element?.isConnected) return;
  element.scrollIntoView?.({ block: "center" });
  const selection = element.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
