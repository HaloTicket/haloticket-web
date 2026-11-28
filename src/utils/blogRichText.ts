import type {
  BlogLinkedEvent,
  BlogRichTextDoc,
  BlogRichTextNode,
  BlogTocHeading,
} from "@/types/blog";
import { getTicketsMinPrice, toDate } from "@/features/events/eventSearchFilters";
import { formatCurrency, formatDate, parseVndAmount } from "@/utils/formatters";
import { getLocale, t as translate } from "@/i18n";

/** Định dạng ngày xuất bản ngắn gọn dạng DD/MM/YYYY theo ngôn ngữ hiện tại. */
export function formatBlogDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

const SAFE_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const SAFE_IMAGE_PROTOCOLS = new Set(["http:", "https:"]);
const BLOCKED_EVENT_STATUSES = new Set([
  "CANCELLED",
  "CANCELED",
  "DELETED",
  "DRAFT",
  "UNPUBLISHED",
  "PRIVATE",
  "REJECTED",
  "PENDING",
  "ARCHIVED",
  "HIDDEN",
  "REMOVED",
]);

/**
 * Kiểm tra và chuẩn hóa URL liên kết: chỉ chấp nhận http/https/mailto/tel, đường dẫn tương đối `/` (không phải `//`) hoặc `#`.
 * Trả về `null` nếu URL không an toàn (như `javascript:`, `data:`, `vbscript:`).
 */
export function sanitizeLinkUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("#")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (SAFE_LINK_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Kiểm tra URL hình ảnh an toàn: chỉ chấp nhận `http:`, `https:` hoặc đường dẫn tương đối bắt đầu bằng `/` (không phải `//`).
 */
export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (SAFE_IMAGE_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Ưu tiên URL blob do trình soạn thảo tạo cho ảnh cục bộ. */
export function resolveBlogImageUrl(raw: unknown, localPreview?: string | null): string | null {
  return localPreview?.startsWith("blob:") ? localPreview : sanitizeImageUrl(raw);
}

/** Kiểm tra xem URL có phải liên kết ngoài (`http:` / `https:`) hay không. */
export function isExternalHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Kiểm tra đối tượng có đúng cấu trúc gốc `{ type: "doc", content?: [...] }` hay không. */
export function isBlogRichTextDoc(value: unknown): value is BlogRichTextDoc {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.type !== "doc") return false;
  if (record.content !== undefined && !Array.isArray(record.content)) return false;
  return true;
}

/** Trích xuất toàn bộ văn bản thuần từ một node rich text (dùng cho TOC và slug heading). */
export function extractNodePlainText(node: BlogRichTextNode | null | undefined): string {
  if (!node || typeof node !== "object") return "";
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content.map((child) => extractNodePlainText(child)).join("");
}

/** Chuyển tiêu đề tiếng Việt/Anh thành định danh neo URL thân thiện. */
export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  return normalized || "section";
}

/**
 * Tạo danh sách mục lục (TOC) từ các heading H2–H4 với ID ổn định và không trùng lặp.
 * Dùng chung cho cả renderer và component Mục lục để neo cuộn luôn khớp chính xác.
 */
export function extractBlogHeadings(doc: BlogRichTextDoc | null | undefined): BlogTocHeading[] {
  if (!isBlogRichTextDoc(doc) || !Array.isArray(doc.content)) return [];
  const headings: BlogTocHeading[] = [];
  const usedIds = new Set<string>();

  const walk = (nodes: BlogRichTextNode[]) => {
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (node.type === "heading") {
        const rawLevel = Number(node.attrs?.level);
        if (rawLevel === 2 || rawLevel === 3 || rawLevel === 4) {
          const text = extractNodePlainText(node).trim();
          if (text) {
            const baseId = slugifyHeading(text);
            let id = baseId;
            let suffix = 2;
            while (usedIds.has(id)) {
              id = `${baseId}-${suffix++}`;
            }
            usedIds.add(id);
            headings.push({ id, level: rawLevel, text });
          }
        }
      }
      if (Array.isArray(node.content)) {
        walk(node.content);
      }
    }
  };

  walk(doc.content);
  return headings;
}

/**
 * Kiểm tra sự kiện trả về từ API công khai có hợp lệ để hiển thị trong Blog hay không.
 * Loại bỏ sự kiện bị hủy, xóa, nháp, riêng tư hoặc chưa được duyệt. Sự kiện đã kết thúc vẫn được phép hiển thị.
 */
export function isPublicDisplayableEvent(raw: Record<string, unknown> | null | undefined): boolean {
  if (!raw || typeof raw !== "object") return false;
  if (!raw.id || !raw.title) return false;

  const status = typeof raw.eventStatus === "string" ? raw.eventStatus.toUpperCase() : "";
  if (status && BLOCKED_EVENT_STATUSES.has(status)) return false;

  const approvalStatus =
    typeof raw.eventApprovalStatus === "string" ? raw.eventApprovalStatus.toUpperCase() : "";
  if (approvalStatus && approvalStatus !== "APPROVED") return false;

  if (raw.isPrivate === true || raw.isPublic === false || raw.deletedAt) return false;
  return true;
}

/**
 * Chuẩn hóa dữ liệu sự kiện từ API sự kiện hiện tại sang thẻ sự kiện dùng trong Blog,
 * tính đúng điều kiện mở bán vé mà không sao chép nghiệp vụ đặt vé.
 */
export function mapEventToBlogLinkedEvent(
  raw: Record<string, unknown>,
): BlogLinkedEvent | null {
  if (!isPublicDisplayableEvent(raw)) return null;

  const id = String(raw.id);
  const title = String(raw.title);
  const rawImg = raw.posterImage || raw.bannerUrl || raw.thumbnailUrl || raw.image;
  const image = sanitizeImageUrl(rawImg) || "";

  const now = new Date();
  const start = toDate(raw.startTime);
  const end = toDate(raw.endTime);
  const saleStart = toDate(raw.saleStartTime ?? raw.ticketSaleStartDate);
  const saleEnd = toDate(raw.saleEndTime ?? raw.ticketSaleEndDate);
  const status = typeof raw.eventStatus === "string" ? raw.eventStatus.toUpperCase() : "";

  const isEnded = Boolean(
    status === "ENDED" || status === "COMPLETED" || (end && end < now),
  );
  const isSoldOut = Boolean(raw.isSoldOut || status === "SOLD_OUT");
  const isUpcomingSale = Boolean(saleStart && now < saleStart);
  const saleClosed = Boolean(saleEnd && now > saleEnd);

  const canBuyTickets = !isEnded && !isSoldOut && !isUpcomingSale && !saleClosed;

  let dateLabel = "";
  if (typeof raw.datesSummary === "string" && raw.datesSummary.trim()) {
    dateLabel = raw.datesSummary.trim();
  } else if (start) {
    dateLabel = formatDate(start.toISOString());
  } else if (typeof raw.startTime === "string" && raw.startTime.trim()) {
    dateLabel = formatDate(raw.startTime);
  } else if (typeof raw.date === "string" && raw.date.trim()) {
    dateLabel = raw.date.trim();
  }

  const locationLabel = String(
    raw.locationName || raw.location || raw.city || raw.address || "",
  ).trim();

  const computedMinPrice = getTicketsMinPrice(raw);
  const rawPrice = computedMinPrice ?? raw.minPrice ?? raw.price;
  const numericPrice = parseVndAmount(rawPrice);
  const priceLabel =
    numericPrice !== undefined
      ? numericPrice > 0
        ? translate("Từ {{price}}", { price: formatCurrency(numericPrice) })
        : translate("Miễn phí")
      : typeof rawPrice === "string" && rawPrice.trim()
        ? rawPrice.trim()
        : undefined;

  return {
    id,
    title,
    image,
    dateLabel,
    locationLabel,
    priceLabel,
    canBuyTickets,
    isEnded,
    isSoldOut,
    isUpcomingSale,
  };
}
