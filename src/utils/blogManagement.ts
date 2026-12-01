import type {
  BlogManagePost,
  BlogRichTextDoc,
  BlogRichTextNode,
} from "@/types/blog";
import { extractNodePlainText, isBlogRichTextDoc } from "./blogRichText";

export const EMPTY_BLOG_DOC: BlogRichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

/** Trích xuất danh sách `eventId` duy nhất từ các node `eventCard` trong nội dung Rich Text. */
export function extractEventCardIds(doc: BlogRichTextDoc | null | undefined): string[] {
  if (!isBlogRichTextDoc(doc) || !Array.isArray(doc.content)) return [];
  const ids: string[] = [];
  const seen = new Set<string>();

  const walk = (nodes: BlogRichTextNode[]) => {
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (node.type === "eventCard") {
        const eventId = typeof node.attrs?.eventId === "string" ? node.attrs.eventId.trim() : "";
        if (eventId && !seen.has(eventId)) {
          seen.add(eventId);
          ids.push(eventId);
        }
      }
      if (Array.isArray(node.content)) walk(node.content);
    }
  };

  walk(doc.content);
  return ids;
}

/** Trích xuất toàn bộ `mediaId` duy nhất từ ảnh bìa và các node `image` trong nội dung Rich Text. */
export function extractMediaIds(
  doc: BlogRichTextDoc | null | undefined,
  coverMediaId?: string | null,
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown) => {
    if (typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      ids.push(trimmed);
    }
  };
  add(coverMediaId);
  if (isBlogRichTextDoc(doc) && Array.isArray(doc.content)) {
    const walk = (nodes: BlogRichTextNode[]) => {
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        if (node.type === "image") add(node.attrs?.mediaId);
        if (Array.isArray(node.content)) walk(node.content);
      }
    };
    walk(doc.content);
  }
  return ids;
}

export function replaceBlogMediaIds(doc: BlogRichTextDoc, replacements: ReadonlyMap<string, string>): BlogRichTextDoc {
  const replace = (node: BlogRichTextNode): BlogRichTextNode => {
    const currentId = node.type === "image" ? node.attrs?.mediaId : undefined;
    const mediaId = typeof currentId === "string" ? replacements.get(currentId) : undefined;
    if (mediaId) return { ...node, attrs: { ...node.attrs, mediaId } };
    return node.content ? { ...node, content: node.content.map(replace) } : node;
  };
  return { ...doc, content: doc.content?.map(replace) };
}

/**
 * Loại bỏ các node `eventCard` tham chiếu đến `eventId` không còn trong danh sách sự kiện liên kết.
 * Giúp giữ nhất quán với ràng buộc Backend (`BLOG_EVENT_CARD_NOT_LINKED`).
 */
export function stripUnlinkedEventCards(
  doc: BlogRichTextDoc,
  allowedEventIds: readonly string[],
): BlogRichTextDoc {
  const allowed = new Set(allowedEventIds);
  const filterNodes = (nodes: BlogRichTextNode[] | undefined): BlogRichTextNode[] | undefined => {
    if (!Array.isArray(nodes)) return nodes;
    const out: BlogRichTextNode[] = [];
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (node.type === "eventCard") {
        const eventId = typeof node.attrs?.eventId === "string" ? node.attrs.eventId.trim() : "";
        if (!eventId || !allowed.has(eventId)) continue;
      }
      out.push(node.content ? { ...node, content: filterNodes(node.content) } : node);
    }
    return out;
  };
  const nextContent = filterNodes(doc.content) ?? [];
  return {
    type: "doc",
    content: nextContent.length > 0 ? nextContent : [{ type: "paragraph" }],
  };
}

const ALLOWED_SAVE_MARKS = new Set(["bold", "italic", "underline", "strike", "link"]);

/**
 * Chuẩn hóa AST Tiptap trước khi gửi lên Backend:
 * - Xóa thuộc tính `src` tạm (nếu là blob/data/url) trên node `image`, chỉ giữ `mediaId`, `alt`, `caption`.
 * - Loại bỏ node `image` không có `mediaId` hợp lệ để không bao giờ lưu Base64 vào JSONB.
 * - Chuẩn hóa mark `link` (bỏ `class`, chỉ giữ `target: "_blank"`, bỏ `title` rỗng) và lọc mark không hỗ trợ.
 */
export function sanitizeDocForSave(doc: BlogRichTextDoc): BlogRichTextDoc {
  const cleanMarks = (marks: BlogRichTextNode["marks"]): BlogRichTextNode["marks"] => {
    if (!Array.isArray(marks)) return marks;
    const seen = new Set<string>();
    const out: NonNullable<BlogRichTextNode["marks"]> = [];
    for (const mark of marks) {
      if (!mark || typeof mark !== "object" || !ALLOWED_SAVE_MARKS.has(mark.type) || seen.has(mark.type)) {
        continue;
      }
      seen.add(mark.type);
      if (mark.type === "link") {
        const href = typeof mark.attrs?.href === "string" ? mark.attrs.href.trim() : "";
        if (!href) continue;
        const nextAttrs: Record<string, unknown> = { href };
        if (mark.attrs?.target === "_blank") nextAttrs.target = "_blank";
        if (typeof mark.attrs?.rel === "string" && mark.attrs.rel.trim()) {
          nextAttrs.rel = mark.attrs.rel.trim();
        }
        if (typeof mark.attrs?.title === "string" && mark.attrs.title.trim()) {
          nextAttrs.title = mark.attrs.title.trim();
        }
        out.push({ type: "link", attrs: nextAttrs });
      } else {
        out.push({ type: mark.type });
      }
    }
    return out.length > 0 ? out : undefined;
  };

  const cleanNodes = (nodes: BlogRichTextNode[] | undefined): BlogRichTextNode[] | undefined => {
    if (!Array.isArray(nodes)) return nodes;
    const result: BlogRichTextNode[] = [];
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (node.type === "image") {
        const mediaId = typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId.trim() : "";
        if (!mediaId) continue;
        const nextAttrs: Record<string, unknown> = { mediaId };
        if (typeof node.attrs?.alt === "string" && node.attrs.alt.trim()) {
          nextAttrs.alt = node.attrs.alt.trim();
        }
        if (typeof node.attrs?.caption === "string" && node.attrs.caption.trim()) {
          nextAttrs.caption = node.attrs.caption.trim();
        }
        result.push({ type: "image", attrs: nextAttrs });
        continue;
      }
      if (node.type === "eventCard") {
        const eventId = typeof node.attrs?.eventId === "string" ? node.attrs.eventId.trim() : "";
        if (!eventId) continue;
        result.push({ type: "eventCard", attrs: { eventId } });
        continue;
      }
      if (node.type === "text") {
        const nextMarks = cleanMarks(node.marks);
        const nextNode: BlogRichTextNode = { type: "text", text: node.text };
        if (nextMarks) nextNode.marks = nextMarks;
        result.push(nextNode);
        continue;
      }
      result.push(node.content ? { ...node, content: cleanNodes(node.content) } : node);
    }
    return result;
  };

  const cleaned = cleanNodes(doc.content) ?? [];
  return {
    type: "doc",
    content: cleaned.length > 0 ? cleaned : [{ type: "paragraph" }],
  };
}

/** Đếm số từ và ước lượng thời gian đọc (phút, tốc độ 200 từ/phút). */
export function computeBlogWordStats(doc: BlogRichTextDoc | null | undefined): {
  wordCount: number;
  readingTime: number;
} {
  if (!isBlogRichTextDoc(doc) || !Array.isArray(doc.content)) {
    return { wordCount: 0, readingTime: 1 };
  }
  const fullText = doc.content.map((node) => extractNodePlainText(node)).join(" ").trim();
  if (!fullText) return { wordCount: 0, readingTime: 1 };
  const words = fullText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));
  return { wordCount, readingTime };
}

/** Tập quyền hành động hợp lệ cho một bài viết ở giao diện Organizer. */
export interface OrganizerPostActionFlags {
  canViewPublic: boolean;
  canPreview: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canWithdraw: boolean;
  canUnpublish: boolean;
  canViewRejection: boolean;
}

/**
 * Tính toán chính xác các thao tác hợp lệ theo cặp `(post.status, latestRevision.status)` phía Organizer.
 * Không hiển thị thao tác trái trạng thái (ví dụ: không sửa khi đang `PENDING_REVIEW`, không gửi duyệt khi đã `APPROVED`).
 */
export function getOrganizerPostActions(post: BlogManagePost): OrganizerPostActionFlags {
  const revStatus = post.latestRevision.status;
  const isArchived = post.status === "ARCHIVED";
  return {
    canViewPublic: post.status === "PUBLISHED",
    canPreview: true,
    canEdit: !isArchived && revStatus !== "PENDING_REVIEW",
    canSubmit: !isArchived && revStatus === "DRAFT",
    canWithdraw: !isArchived && revStatus === "PENDING_REVIEW",
    canUnpublish: post.status === "PUBLISHED",
    canViewRejection: revStatus === "REJECTED" && Boolean(post.latestRevision.rejectionReason),
  };
}

/** Tập quyền hành động hợp lệ cho một bài viết ở giao diện Admin. */
export interface AdminPostActionFlags {
  canViewPublic: boolean;
  canPreview: boolean;
  /** Chỉ bài viết chính thức (`ADMIN`) mới cho Admin chỉnh sửa trực tiếp; không ghi đè bài của BTC. */
  canEditOfficial: boolean;
  /** Xuất bản bản nháp chính thức hoặc khôi phục bài UNPUBLISHED đã duyệt. */
  canPublish: boolean;
  /** Mở trang kiểm duyệt cho phiên bản BTC đang chờ duyệt. */
  canModerate: boolean;
  canUnpublish: boolean;
  canToggleFeatured: boolean;
}

/** Tính toán thao tác hợp lệ phía Admin theo `authorType`, `post.status` và `latestRevision.status`. */
export function getAdminPostActions(post: BlogManagePost): AdminPostActionFlags {
  const revStatus = post.latestRevision.status;
  const isOfficial = post.authorType === "ADMIN";
  const isArchived = post.status === "ARCHIVED";

  const canPublishDraft = isOfficial && !isArchived && revStatus === "DRAFT";
  const canRestoreUnpublished =
    post.status === "UNPUBLISHED" &&
    revStatus === "APPROVED" &&
    post.latestRevision.id === post.publishedRevisionId;

  return {
    canViewPublic: post.status === "PUBLISHED",
    canPreview: true,
    canEditOfficial: isOfficial && !isArchived && revStatus !== "PENDING_REVIEW",
    canPublish: canPublishDraft || canRestoreUnpublished,
    canModerate: !isOfficial && revStatus === "PENDING_REVIEW",
    canUnpublish: post.status === "PUBLISHED",
    canToggleFeatured: post.status === "PUBLISHED",
  };
}

/** Ánh xạ mã lỗi nghiệp vụ Blog từ Backend sang thông điệp tiếng Việt thân thiện cho người dùng. */
export function mapBlogErrorMessage(code: string | null, fallback: string): string {
  switch (code) {
    case "BLOG_STALE_VERSION":
    case "BLOG_STALE_REVISION":
      return "Bài viết đã được cập nhật ở nơi khác. Vui lòng tải lại để tránh ghi đè dữ liệu mới.";
    case "BLOG_REVISION_PENDING":
      return "Phiên bản này đang chờ kiểm duyệt. Hãy rút yêu cầu duyệt trước khi chỉnh sửa.";
    case "BLOG_ALREADY_PENDING":
      return "Phiên bản này đã được gửi kiểm duyệt trước đó.";
    case "BLOG_ORGANIZER_NOT_ELIGIBLE":
      return "Tài khoản Ban tổ chức chưa đủ điều kiện tạo hoặc chỉnh sửa bài viết Blog.";
    case "BLOG_EVENT_FORBIDDEN":
      return "Bạn không có quyền quản lý Blog cho một hoặc nhiều sự kiện được liên kết.";
    case "BLOG_OWNER_UNRESOLVED":
      return "Các sự kiện liên kết phải thuộc cùng một Ban tổ chức sở hữu.";
    case "BLOG_EVENT_CARD_NOT_LINKED":
      return "Thẻ sự kiện trong nội dung phải thuộc danh sách sự kiện liên kết của bài viết.";
    case "BLOG_INCOMPLETE":
      return "Vui lòng điền đầy đủ tiêu đề, mô tả ngắn, nội dung và kiểm tra danh mục đã chọn trước khi gửi.";
    case "BLOG_TITLE_REQUIRED":
      return "Tiêu đề bài viết không được để trống.";
    case "BLOG_MEDIA_INVALID":
      return "Một hoặc nhiều hình ảnh không hợp lệ hoặc chưa sẵn sàng.";
    case "BLOG_REASON_REQUIRED":
      return "Vui lòng nhập lý do rõ ràng (tối thiểu 3 ký tự).";
    case "BLOG_ORGANIZER_POST_READONLY":
      return "Admin không được chỉnh sửa trực tiếp nội dung bài viết của Ban tổ chức. Hãy từ chối kèm lý do để BTC cập nhật.";
    case "BLOG_CATEGORY_IN_USE":
      return "Không thể xóa danh mục đang được sử dụng bởi bài viết.";
    case "BLOG_CONTENT_INVALID":
      return fallback && fallback !== code
        ? `Nội dung bài viết không hợp lệ (${fallback}).`
        : "Nội dung bài viết chứa định dạng hoặc thuộc tính chưa được hỗ trợ.";
    case "BLOG_FIELD_INVALID":
      return fallback && fallback !== code
        ? `Dữ liệu không hợp lệ (${fallback}).`
        : "Một hoặc nhiều trường thông tin không hợp lệ.";
    default:
      return fallback;
  }
}

/** Kiểm tra mốc thời gian ISO có nằm trong khoảng [fromDate, toDate] theo ngày địa phương (YYYY-MM-DD) hay không. */
export function matchesDateRange(
  isoDate: string | null | undefined,
  fromDate: string,
  toDate: string,
): boolean {
  if (!fromDate && !toDate) return true;
  if (!isoDate) return false;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const localDay = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  if (fromDate && localDay < fromDate) return false;
  if (toDate && localDay > toDate) return false;
  return true;
}
