import type { AiRiskScoreResponse, RiskLevel } from "@/types/ai";

export interface BlogTerm {
  id: string;
  name: string;
  slug: string;
  updatedAt?: string | null;
}

export type BlogAuthorType = "ADMIN" | "ORGANIZER";

export interface BlogAuthor {
  name: string;
  avatarUrl?: string | null;
  type: BlogAuthorType;
  organizerProfileId?: string | null;
}

export type BlogSortOption = "latest" | "oldest" | "popular";

export interface BlogRichTextMark {
  type: "bold" | "italic" | "underline" | "strike" | "link" | string;
  attrs?: Record<string, unknown>;
}

export interface BlogRichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: BlogRichTextNode[];
  marks?: BlogRichTextMark[];
  text?: string;
}

export interface BlogRichTextDoc {
  type: "doc";
  content?: BlogRichTextNode[];
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  thumbnail?: string | null;
  coverImage?: string | null;
  category: BlogTerm;
  author: BlogAuthor;
  tags: BlogTerm[];
  publishedAt: string;
  readingTime: number;
  viewCount: number;
  isFeatured: boolean;
  relatedEventIds: string[];
}

export interface BlogPostDetail extends BlogPostSummary {
  content: BlogRichTextDoc;
  media?: Record<string, string>;
  coverAlt?: string | null;
  coverCaption?: string | null;
  updatedAt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  relatedPosts: BlogPostSummary[];
  popularPosts: BlogPostSummary[];
}

export interface BlogPostListResponse {
  posts: BlogPostSummary[];
  featured: BlogPostSummary[];
  relatedEventIds: string[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}

export interface BlogListQueryParams {
  page?: number;
  size?: number;
  q?: string;
  category?: string;
  tag?: string;
  sort?: BlogSortOption;
}

export interface BlogTocHeading {
  id: string;
  level: 2 | 3 | 4;
  text: string;
}

export interface BlogLinkedEvent {
  id: string;
  title: string;
  image: string;
  dateLabel: string;
  locationLabel: string;
  priceLabel?: string;
  canBuyTickets: boolean;
  isEnded: boolean;
  isSoldOut: boolean;
  isUpcomingSale: boolean;
}

/** Trạng thái vòng đời công khai của bài viết Blog. */
export type BlogPostStatus = "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";

/** Trạng thái của từng phiên bản nội dung bài viết. */
export type BlogRevisionStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN"
  | "SUPERSEDED";

/** Một phiên bản nội dung bài viết trong API quản trị (BTC & Admin). */
export interface BlogRevision {
  id: string;
  postId: string;
  versionNumber: number;
  /** Phiên bản optimistic lock (@Version) dùng cho expectedVersion; không nhầm với versionNumber. */
  version: number;
  status: BlogRevisionStatus;
  title: string;
  featuredRequested?: boolean | null;
  excerpt?: string | null;
  content: BlogRichTextDoc;
  categoryId?: string | null;
  tagIds: string[];
  relatedEventIds: string[];
  coverMediaId?: string | null;
  coverAlt?: string | null;
  coverCaption?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  readingTime: number;
  rejectionReason?: string | null;
  createdBy?: string | null;
  submittedAt?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Chi tiết bài viết trong API quản trị, tách biệt trạng thái bài và phiên bản mới nhất / đang xuất bản. */
export interface BlogManagePost {
  id: string;
  slug: string;
  status: BlogPostStatus;
  authorType: BlogAuthorType;
  authorId: string;
  author?: BlogAuthor;
  organizerId?: string | null;
  organizerProfileId?: string | null;
  publishedRevisionId?: string | null;
  latestRevision: BlogRevision;
  publishedRevision?: BlogRevision | null;
  viewCount: number;
  featured: boolean;
  featuredOrder?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  hasPendingRevision: boolean;
  risk?: BlogRiskAssessment | null;
  /** Bản đồ mediaId -> URL ảnh nếu backend trả kèm. */
  media?: Record<string, string>;
}

/** Một bản ghi nhật ký kiểm duyệt / thay đổi trạng thái bài viết. */
export interface BlogAuditEntry {
  id: string;
  postId: string;
  revisionId?: string | null;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  performedBy?: string | null;
  reason?: string | null;
  riskAttempt?: number | null;
  errorCode?: string | null;
  riskLevel?: RiskLevel | null;
  riskScore?: number | null;
  rulesetVersion?: string | null;
  overrideReason?: string | null;
  createdAt: string;
}

/** Một dòng trong hàng đợi kiểm duyệt của Admin. */
export interface BlogModerationItem {
  revisionId: string;
  postId: string;
  slug: string;
  versionNumber: number;
  version: number;
  title: string;
  featuredRequested?: boolean | null;
  excerpt?: string | null;
  coverMediaId?: string | null;
  categoryId?: string | null;
  authorId: string;
  organizerId?: string | null;
  organizerName?: string | null;
  relatedEventIds: string[];
  submittedAt: string;
  requestType: "NEW_POST" | "EDIT";
  postStatus: BlogPostStatus;
  risk?: BlogRiskAssessment | null;
}

export type BlogRiskStatus = "UNSCORED" | "QUEUED" | "RUNNING" | "COMPLETE" | "FAILED";

export interface BlogRiskAssessment extends Partial<Omit<AiRiskScoreResponse, "risk_level" | "risk_score" | "assessed_at">> {
  revisionId: string;
  status: BlogRiskStatus;
  risk_level?: RiskLevel | null;
  risk_score?: number | null;
  assessed_at?: string | null;
  errorCode?: string | null;
}

export interface BlogRiskFilters {
  riskLevel?: RiskLevel;
  riskStatus?: BlogRiskStatus;
}

export const BLOG_OTHER_ID = "__other__";

/** Dữ liệu đầy đủ để Admin kiểm duyệt một phiên bản chờ duyệt. */
export interface BlogModerationDetail {
  post: BlogManagePost;
  revision: BlogRevision;
  publishedRevision?: BlogRevision | null;
  history: BlogAuditEntry[];
  media?: Record<string, string>;
  submittedByName?: string | null;
}

/** Định dạng phân trang chuẩn Spring Data Page. */
export interface BlogSpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  numberOfElements: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

/** Số liệu thống kê đầu trang quản lý Blog. */
export interface BlogManagementStats {
  total: number;
  published: number;
  pendingReview: number;
  draft: number;
  rejected: number;
  unpublished: number;
  totalViews: number;
}

/** Payload tạo mới hoặc lưu nháp (PATCH /{id}/draft). */
export interface BlogDraftRequest {
  expectedRevisionId?: string;
  expectedVersion?: number;
  title?: string;
  excerpt?: string;
  content?: BlogRichTextDoc;
  categoryId?: string;
  tagIds?: string[];
  relatedEventIds?: string[];
  coverMediaId?: string;
  coverAlt?: string;
  coverCaption?: string;
  seoTitle?: string;
  seoDescription?: string;
  organizerProfileId?: string;
  featuredRequested?: boolean;
}

/** Payload cho submit, withdraw, publish và unpublish. */
export interface BlogActionRequest {
  expectedRevisionId?: string | null;
  expectedVersion?: number | null;
  reason?: string;
}

/** Payload cho approve / reject phiên bản chờ duyệt. */
export interface BlogModerationRequest {
  expectedVersion: number;
  reason?: string;
  featured?: boolean;
  confirmHighRisk?: true;
  overrideReason?: string;
  requestChanges?: boolean;
}

export interface BlogDetachTermsRequest {
  expectedRevisionId: string;
  expectedVersion: number;
  category: boolean;
  tags: boolean;
}

/** Payload đánh dấu hoặc bỏ đánh dấu bài viết nổi bật. */
export interface BlogFeaturedRequest {
  featured: boolean;
  featuredOrder?: number | null;
}

/** Payload tạo/cập nhật danh mục hoặc thẻ Blog phía Admin. */
export interface BlogTermRequest {
  name: string;
  slug?: string;
  description?: string;
  displayOrder?: number;
  active?: boolean;
}

/** Thông tin danh mục Blog ở giao diện quản trị Admin. */
export interface BlogCategoryAdmin {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  displayOrder: number;
  active: boolean;
  postCount?: number | null;
  updatedAt?: string | null;
}

/** Kết quả upload ảnh qua API media quản trị Blog (`POST /api/{organizer|admin}/blog/media`). */
export interface BlogMediaUploadResponse {
  id: string;
  url?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  width?: number | null;
  height?: number | null;
  originalFilename?: string | null;
  expiresAt?: string | null;
}

/** URL truy cập ngắn hạn được cấp lại cho ảnh quản trị (`GET /api/{organizer|admin}/blog/media/{id}/url`). */
export interface BlogMediaUrlResponse {
  id: string;
  url: string;
  expiresAt?: string | null;
}

/** Bộ lọc truy vấn danh sách bài viết trong giao diện quản trị. */
export interface BlogManageListParams extends BlogRiskFilters {
  q?: string;
  status?: BlogPostStatus | "";
  revisionStatus?: BlogRevisionStatus | "";
  authorType?: BlogAuthorType | "";
  organizerId?: string;
  categoryId?: string;
  eventId?: string;
  fromDate?: string;
  toDate?: string;
  sort?: string;
  direction?: "asc" | "desc";
  page?: number;
  size?: number;
}
