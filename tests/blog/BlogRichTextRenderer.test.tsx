// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BlogRichTextRenderer } from "@/components/blog/BlogRichTextRenderer";
import {
  extractBlogHeadings,
  isPublicDisplayableEvent,
  mapEventToBlogLinkedEvent,
  sanitizeImageUrl,
  sanitizeLinkUrl,
} from "@/utils/blogRichText";
import type { BlogLinkedEvent, BlogRichTextDoc } from "@/types/blog";

afterEach(() => {
  cleanup();
});

describe("BlogRichTextRenderer & blogRichText utilities", () => {
  it("renders all supported nodes, marks, media map images, tables, and allowed event cards", () => {
    const doc: BlogRichTextDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "1. Chọn nền tảng uy tín" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Đoạn mở đầu với " },
            { type: "text", text: "in đậm", marks: [{ type: "bold" }] },
            { type: "text", text: ", " },
            { type: "text", text: "in nghiêng", marks: [{ type: "italic" }] },
            { type: "text", text: ", " },
            { type: "text", text: "gạch chân", marks: [{ type: "underline" }] },
            { type: "text", text: ", " },
            { type: "text", text: "gạch ngang", marks: [{ type: "strike" }] },
            { type: "text", text: " và " },
            {
              type: "text",
              text: "liên kết an toàn",
              marks: [{ type: "link", attrs: { href: "https://haloticket.vn/events" } }],
            },
            { type: "hardBreak" },
            { type: "text", text: "Dòng thứ hai" },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Mục chấm 1" }] }],
            },
          ],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Mục số 1" }] }],
            },
          ],
        },
        {
          type: "blockquote",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Trích dẫn nổi bật" }] }],
        },
        { type: "horizontalRule" },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Hạng vé" }] }] },
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Giá" }] }] },
              ],
            },
            {
              type: "tableRow",
              content: [
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "VIP" }] }] },
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "1.200.000 ₫" }] }] },
              ],
            },
          ],
        },
        {
          type: "image",
          attrs: { mediaId: "media-1", alt: "Sân khấu chính", caption: "Ảnh minh họa sân khấu" },
        },
        {
          type: "eventCard",
          attrs: { eventId: "evt-allowed" },
        },
      ],
    };

    const allowedEvent: BlogLinkedEvent = {
      id: "evt-allowed",
      title: "The Last Leaf — Live Concert",
      image: "https://cdn.haloticket.vn/events/leaf.jpg",
      dateLabel: "07/12/2026",
      locationLabel: "Hà Nội",
      priceLabel: "Từ 500.000 ₫",
      canBuyTickets: true,
      isEnded: false,
      isSoldOut: false,
      isUpcomingSale: false,
    };

    const headings = extractBlogHeadings(doc);
    expect(headings).toEqual([
      { id: "1-chon-nen-tang-uy-tin", level: 2, text: "1. Chọn nền tảng uy tín" },
    ]);

    const { container } = render(
      <MemoryRouter>
        <BlogRichTextRenderer
          content={doc}
          media={{ "media-1": "https://cdn.haloticket.vn/blog/stage.jpg" }}
          allowedEventIds={["evt-allowed"]}
          eventsById={{ "evt-allowed": allowedEvent }}
        />
      </MemoryRouter>,
    );

    const h2 = screen.getByRole("heading", { level: 2, name: "1. Chọn nền tảng uy tín" });
    expect(h2.id).toBe("1-chon-nen-tang-uy-tin");

    expect(screen.getByText("in đậm").tagName).toBe("STRONG");
    expect(screen.getByText("in nghiêng").tagName).toBe("EM");
    expect(screen.getByText("gạch chân").tagName).toBe("U");
    expect(screen.getByText("gạch ngang").tagName).toBe("S");

    const safeLink = screen.getByRole("link", { name: "liên kết an toàn" });
    expect(safeLink.getAttribute("href")).toBe("https://haloticket.vn/events");
    expect(safeLink.getAttribute("rel")).toContain("noopener");

    expect(screen.getByText("Mục chấm 1")).toBeTruthy();
    expect(screen.getByText("Mục số 1")).toBeTruthy();
    expect(screen.getByText("Trích dẫn nổi bật")).toBeTruthy();
    expect(container.querySelector("hr")).toBeTruthy();
    expect(container.querySelector("table")).toBeTruthy();

    const img = screen.getByAltText("Sân khấu chính");
    expect(img.getAttribute("src")).toBe("https://cdn.haloticket.vn/blog/stage.jpg");
    expect(screen.getByText("Ảnh minh họa sân khấu")).toBeTruthy();

    expect(screen.getByText("The Last Leaf — Live Concert")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mua vé" }).getAttribute("href")).toBe(
      "/events/evt-allowed",
    );
  });

  it("blocks unsafe URLs, unknown/raw HTML nodes, and arbitrary non-linked eventCard IDs", () => {
    expect(sanitizeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeLinkUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeLinkUrl("//evil.example/phish")).toBeNull();
    expect(sanitizeImageUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeImageUrl("data:image/svg+xml,<svg/>")).toBeNull();

    const doc: BlogRichTextDoc = {
      type: "doc",
      content: [
        { type: "script", content: [{ type: "text", text: "alert(1)" }] },
        { type: "iframe", attrs: { src: "https://evil.example" } },
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Invalid H1" }] },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Liên kết độc hại",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
        {
          type: "image",
          attrs: { mediaId: "bad-media", alt: "Ảnh độc hại" },
        },
        {
          type: "eventCard",
          attrs: { eventId: "evt-unauthorized" },
        },
      ],
    };

    const unlinkedEvent: BlogLinkedEvent = {
      id: "evt-unauthorized",
      title: "Sự kiện không nằm trong danh sách liên kết",
      image: "https://cdn.haloticket.vn/events/x.jpg",
      dateLabel: "01/01/2027",
      locationLabel: "HCM",
      canBuyTickets: true,
      isEnded: false,
      isSoldOut: false,
      isUpcomingSale: false,
    };

    const { container } = render(
      <MemoryRouter>
        <BlogRichTextRenderer
          content={doc}
          media={{ "bad-media": "javascript:alert(1)" }}
          allowedEventIds={["evt-only-this"]}
          eventsById={{ "evt-unauthorized": unlinkedEvent }}
        />
      </MemoryRouter>,
    );

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.queryByText("Invalid H1")).toBeNull();
    expect(screen.getByText("Liên kết độc hại")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Liên kết độc hại" })).toBeNull();
    expect(screen.queryByAltText("Ảnh độc hại")).toBeNull();
    expect(screen.queryByText("Sự kiện không nằm trong danh sách liên kết")).toBeNull();
  });

  it("assigns unique anchors when a numbered heading overlaps a repeated heading", () => {
    const doc: BlogRichTextDoc = {
      type: "doc",
      content: ["Events", "Events 2", "Events"].map((text) => ({
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text }],
      })),
    };

    const ids = extractBlogHeadings(doc).map(({ id }) => id);
    expect(ids).toEqual(["events", "events-2", "events-3"]);
    render(<BlogRichTextRenderer content={doc} />);
    expect(screen.getAllByRole("heading").map(({ id }) => id)).toEqual(ids);
  });

  it("filters out cancelled/private/unapproved events while allowing ended events without buy CTA", () => {
    expect(isPublicDisplayableEvent({ id: "private", title: "Private", isPrivate: true })).toBe(false);
    expect(isPublicDisplayableEvent({ id: "1", title: "A", eventStatus: "CANCELLED" })).toBe(false);
    expect(isPublicDisplayableEvent({ id: "2", title: "B", eventStatus: "DRAFT" })).toBe(false);
    expect(
      isPublicDisplayableEvent({ id: "3", title: "C", eventApprovalStatus: "PENDING" }),
    ).toBe(false);
    expect(isPublicDisplayableEvent({ id: "4", title: "D", isPublic: false })).toBe(false);

    const ended = mapEventToBlogLinkedEvent({
      id: "evt-ended",
      title: "Concert 2025",
      eventStatus: "ENDED",
      locationName: "Hà Nội",
      endTime: "2025-01-01T20:00:00Z",
    });
    expect(ended).not.toBeNull();
    expect(ended?.isEnded).toBe(true);
    expect(ended?.canBuyTickets).toBe(false);
  });
});
