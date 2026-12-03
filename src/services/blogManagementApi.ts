import axios from "axios";
import axiosClient from "./axiosClient";
import type {
  BlogActionRequest,
  BlogAuditEntry,
  BlogCategoryAdmin,
  BlogDetachTermsRequest,
  BlogDraftRequest,
  BlogFeaturedRequest,
  BlogManageListParams,
  BlogManagePost,
  BlogManagementStats,
  BlogMediaUploadResponse,
  BlogMediaUrlResponse,
  BlogModerationDetail,
  BlogModerationItem,
  BlogModerationRequest,
  BlogRevision,
  BlogRiskAssessment,
  BlogRiskFilters,
  BlogSpringPage,
  BlogTerm,
  BlogTermRequest,
} from "@/types/blog";

/** Giải nén lớp vỏ phản hồi chuẩn `{ status, message, data }` hoặc trả về trực tiếp nếu không bọc. */
function unwrapEnvelope<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    ("status" in payload || "message" in payload)
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

/** Chuẩn hóa cấu trúc phân trang Spring Data Page. */
function normalizePage<T>(raw: Partial<BlogSpringPage<T>> | null | undefined, page = 0, size = 20): BlogSpringPage<T> {
  const content = Array.isArray(raw?.content) ? raw.content : [];
  const totalElements = typeof raw?.totalElements === "number" ? raw.totalElements : content.length;
  const pageSize = typeof raw?.size === "number" ? raw.size : size;
  const pageNumber = typeof raw?.number === "number" ? raw.number : page;
  const totalPages = typeof raw?.totalPages === "number" ? raw.totalPages : totalElements > 0 ? 1 : 0;
  return {
    content,
    totalElements,
    totalPages,
    size: pageSize,
    number: pageNumber,
    numberOfElements: typeof raw?.numberOfElements === "number" ? raw.numberOfElements : content.length,
    first: typeof raw?.first === "boolean" ? raw.first : pageNumber === 0,
    last: typeof raw?.last === "boolean" ? raw.last : pageNumber + 1 >= totalPages,
    empty: typeof raw?.empty === "boolean" ? raw.empty : content.length === 0,
  };
}

/** Chuẩn hóa danh sách mảng lồng trong Revision để tránh undefined khi render. */
function normalizeRevision(rev: BlogRevision): BlogRevision {
  return {
    ...rev,
    version: typeof rev.version === "number" ? rev.version : 0,
    tagIds: Array.isArray(rev.tagIds) ? rev.tagIds : [],
    relatedEventIds: Array.isArray(rev.relatedEventIds) ? rev.relatedEventIds : [],
    content:
      rev.content && typeof rev.content === "object" && rev.content.type === "doc"
        ? rev.content
        : { type: "doc", content: [{ type: "paragraph" }] },
  };
}

function normalizeManagePost(post: BlogManagePost): BlogManagePost {
  return {
    ...post,
    latestRevision: normalizeRevision(post.latestRevision),
    publishedRevision: post.publishedRevision ? normalizeRevision(post.publishedRevision) : null,
  };
}

function buildListQuery(params: BlogManageListParams = {}): string {
  const query = new URLSearchParams();
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.status) query.set("status", params.status);
  if (params.revisionStatus) query.set("revisionStatus", params.revisionStatus);
  if (params.authorType) query.set("authorType", params.authorType);
  if (params.organizerId?.trim()) query.set("organizerId", params.organizerId.trim());
  if (params.categoryId?.trim()) query.set("categoryId", params.categoryId.trim());
  if (params.eventId?.trim()) query.set("eventId", params.eventId.trim());
  if (params.fromDate?.trim()) query.set("fromDate", params.fromDate.trim());
  if (params.toDate?.trim()) query.set("toDate", params.toDate.trim());
  if (params.riskLevel) query.set("riskLevel", params.riskLevel);
  if (params.riskStatus) query.set("riskStatus", params.riskStatus);
  if (params.sort?.trim()) query.set("sort", params.sort.trim());
  if (params.direction) query.set("direction", params.direction);
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.size !== undefined) query.set("size", String(params.size));
  return query.toString();
}

export interface BlogApiErrorInfo {
  status: number | null;
  code: string | null;
  message: string;
  isConflict: boolean;
  isForbidden: boolean;
  isNotFound: boolean;
}

function readErrorFields(data: Record<string, unknown>): { code: string | null; message: string | null } {
  const nested = data.data && typeof data.data === "object"
    ? (data.data as Record<string, unknown>)
    : null;
  let code: string | null = null;
  if (typeof data.code === "string") code = data.code;
  else if (nested && typeof nested.code === "string") code = nested.code;
  else if (typeof data.error === "string") code = data.error;

  let message: string | null = null;
  if (typeof data.message === "string" && data.message.trim()) message = data.message.trim();
  else if (typeof data.detail === "string" && data.detail.trim()) message = data.detail.trim();
  else if (nested && typeof nested.detail === "string" && nested.detail.trim()) message = nested.detail.trim();
  return { code, message };
}

/** Trích xuất mã lỗi nghiệp vụ và HTTP status chuẩn từ lỗi Axios/API Blog. */
export function extractBlogApiError(err: unknown): BlogApiErrorInfo {
  let status: number | null = null;
  let code: string | null = null;
  let message = "Đã xảy ra lỗi khi kết nối máy chủ.";

  if (axios.isAxiosError(err)) {
    status = err.response?.status ?? null;
    const data = err.response?.data as Record<string, unknown> | undefined;
    if (data && typeof data === "object") {
      const parsed = readErrorFields(data);
      code = parsed.code;
      if (parsed.message) message = parsed.message;
    } else if (err.message) {
      message = err.message;
    }
  } else if (err && typeof err === "object") {
    const rec = err as {
      response?: { status?: number; data?: Record<string, unknown> };
      status?: number;
      code?: string;
      message?: string;
    };
    status = rec.response?.status ?? rec.status ?? null;
    const data = rec.response?.data;
    if (data && typeof data === "object") {
      const parsed = readErrorFields(data);
      code = parsed.code;
      if (parsed.message) message = parsed.message;
    } else {
      if (typeof rec.code === "string") code = rec.code;
      if (typeof rec.message === "string" && rec.message.trim()) message = rec.message.trim();
    }
  }

  return {
    status,
    code,
    message,
    isConflict: status === 409,
    isForbidden: status === 403,
    isNotFound: status === 404,
  };
}

export type BlogManagementScope = "organizer" | "admin";

/**
 * Client API quản trị Blog cho cả Organizer (`/api/organizer/blog/...`) và Admin (`/api/admin/blog/...`).
 * Mọi hành động chỉnh sửa/chuyển trạng thái đều gửi `expectedRevisionId` và `expectedVersion` (từ `Revision.version`).
 */
export const blogManagementApi = {
  /** Upload ảnh bìa hoặc ảnh nội dung qua dedicated media API (`POST /api/{organizer|admin}/blog/media`). */
  uploadMedia: async (
    scope: BlogManagementScope,
    file: File,
    kind: "cover" | "content" = "content",
  ): Promise<BlogMediaUploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);
    const raw = await axiosClient.post(`/${scope}/blog/media`, formData);
    const data = unwrapEnvelope<BlogMediaUploadResponse>(raw);
    if (!data || typeof data.id !== "string" || !data.id.trim()) {
      throw new Error("BLOG_MEDIA_UPLOAD_INVALID_RESPONSE");
    }
    return {
      ...data,
      id: data.id.trim(),
      url: typeof data.url === "string" && data.url.trim() ? data.url.trim() : null,
    };
  },

  /** Lấy lại URL truy cập ngắn hạn cho ảnh bản nháp/quản trị (`GET /api/{organizer|admin}/blog/media/{id}/url`). */
  getMediaUrl: async (
    scope: BlogManagementScope,
    mediaId: string,
  ): Promise<BlogMediaUrlResponse> => {
    const raw = await axiosClient.get(`/${scope}/blog/media/${encodeURIComponent(mediaId)}/url`);
    return unwrapEnvelope<BlogMediaUrlResponse>(raw);
  },

  /** Giải quyết hàng loạt URL đọc ngắn hạn cho danh sách `mediaIds` trong trình soạn thảo hoặc kiểm duyệt. */
  resolveMediaUrls: async (
    scope: BlogManagementScope,
    mediaIds: readonly string[],
  ): Promise<Record<string, string>> => {
    const unique = Array.from(new Set(mediaIds.map((id) => id.trim()).filter(Boolean)));
    if (unique.length === 0) return {};
    const entries = await Promise.all(
      unique.map(async (id) => {
        try {
          const res = await blogManagementApi.getMediaUrl(scope, id);
          return res?.url ? ([id, res.url] as const) : null;
        } catch {
          return null;
        }
      }),
    );
    const map: Record<string, string> = {};
    for (const pair of entries) {
      if (pair) map[pair[0]] = pair[1];
    }
    return map;
  },

  // ----- Organizer API -----------------------------------------------------------------

  organizerListPosts: async (params: BlogManageListParams = {}): Promise<BlogSpringPage<BlogManagePost>> => {
    const qs = buildListQuery(params);
    const raw = await axiosClient.get(qs ? `/organizer/blog/posts?${qs}` : "/organizer/blog/posts");
    const page = normalizePage<BlogManagePost>(unwrapEnvelope(raw), params.page, params.size);
    return { ...page, content: page.content.map(normalizeManagePost) };
  },

  organizerGetStats: async (): Promise<BlogManagementStats> => {
    const raw = await axiosClient.get("/organizer/blog/posts/stats");
    return unwrapEnvelope<BlogManagementStats>(raw);
  },

  organizerGetPost: async (id: string): Promise<BlogManagePost> => {
    const raw = await axiosClient.get(`/organizer/blog/posts/${encodeURIComponent(id)}`);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerCreatePost: async (request: BlogDraftRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post("/organizer/blog/posts", request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerSaveDraft: async (id: string, request: BlogDraftRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.patch(`/organizer/blog/posts/${encodeURIComponent(id)}/draft`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerSubmit: async (id: string, request: BlogActionRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/organizer/blog/posts/${encodeURIComponent(id)}/submit`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerWithdraw: async (id: string, request: BlogActionRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/organizer/blog/posts/${encodeURIComponent(id)}/withdraw`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerUnpublish: async (id: string, request: BlogActionRequest = {}): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/organizer/blog/posts/${encodeURIComponent(id)}/unpublish`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  organizerRevisions: async (id: string): Promise<BlogRevision[]> => {
    const raw = await axiosClient.get(`/organizer/blog/posts/${encodeURIComponent(id)}/revisions`);
    const list = unwrapEnvelope<BlogRevision[]>(raw);
    return Array.isArray(list) ? list.map(normalizeRevision) : [];
  },

  organizerAudit: async (id: string): Promise<BlogAuditEntry[]> => {
    const raw = await axiosClient.get(`/organizer/blog/posts/${encodeURIComponent(id)}/moderation-history`);
    const list = unwrapEnvelope<BlogAuditEntry[]>(raw);
    return Array.isArray(list) ? list : [];
  },

  // ----- Admin Posts API ---------------------------------------------------------------

  adminListPosts: async (params: BlogManageListParams = {}, signal?: AbortSignal): Promise<BlogSpringPage<BlogManagePost>> => {
    const qs = buildListQuery(params);
    const raw = await axiosClient.get(qs ? `/admin/blog/posts?${qs}` : "/admin/blog/posts", ...(signal ? [{ signal }] : []));
    const page = normalizePage<BlogManagePost>(unwrapEnvelope(raw), params.page, params.size);
    return { ...page, content: page.content.map(normalizeManagePost) };
  },

  adminGetStats: async (): Promise<BlogManagementStats> => {
    const raw = await axiosClient.get("/admin/blog/posts/stats");
    return unwrapEnvelope<BlogManagementStats>(raw);
  },

  adminGetPost: async (id: string): Promise<BlogManagePost> => {
    const raw = await axiosClient.get(`/admin/blog/posts/${encodeURIComponent(id)}`);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminCreatePost: async (request: BlogDraftRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post("/admin/blog/posts", request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminSaveDraft: async (id: string, request: BlogDraftRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.patch(`/admin/blog/posts/${encodeURIComponent(id)}/draft`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminPublish: async (id: string, request: BlogActionRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/admin/blog/posts/${encodeURIComponent(id)}/publish`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminDetachTerms: async (id: string, request: BlogDetachTermsRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/admin/blog/posts/${encodeURIComponent(id)}/taxonomy/detach`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminUnpublish: async (id: string, request: BlogActionRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/admin/blog/posts/${encodeURIComponent(id)}/unpublish`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminSetFeatured: async (id: string, request: BlogFeaturedRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.patch(`/admin/blog/posts/${encodeURIComponent(id)}/featured`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminRevisions: async (id: string): Promise<BlogRevision[]> => {
    const raw = await axiosClient.get(`/admin/blog/posts/${encodeURIComponent(id)}/revisions`);
    const list = unwrapEnvelope<BlogRevision[]>(raw);
    return Array.isArray(list) ? list.map(normalizeRevision) : [];
  },

  adminAudit: async (id: string): Promise<BlogAuditEntry[]> => {
    const raw = await axiosClient.get(`/admin/blog/posts/${encodeURIComponent(id)}/moderation-history`);
    const list = unwrapEnvelope<BlogAuditEntry[]>(raw);
    return Array.isArray(list) ? list : [];
  },

  // ----- Admin Moderation API ----------------------------------------------------------

  adminModerationQueue: async (
    params: { q?: string; categoryId?: string; requestType?: BlogModerationItem["requestType"];
      fromDate?: string; toDate?: string; sort?: "risk"; direction?: "asc" | "desc"; page?: number; size?: number } & BlogRiskFilters = {},
  ): Promise<BlogSpringPage<BlogModerationItem>> => {
    const query = new URLSearchParams(buildListQuery({
      ...params, direction: params.direction ?? "asc", page: params.page ?? 0, size: params.size ?? 20,
    }));
    if (params.requestType) query.set("requestType", params.requestType);
    const raw = await axiosClient.get(`/admin/blog/moderation?${query.toString()}`);
    return normalizePage<BlogModerationItem>(unwrapEnvelope(raw), params.page, params.size);
  },

  adminModerationDetail: async (revisionId: string): Promise<BlogModerationDetail> => {
    const raw = await axiosClient.get(`/admin/blog/moderation/${encodeURIComponent(revisionId)}`);
    const detail = unwrapEnvelope<BlogModerationDetail>(raw);
    return {
      ...detail,
      post: normalizeManagePost(detail.post),
      revision: normalizeRevision(detail.revision),
      publishedRevision: detail.publishedRevision ? normalizeRevision(detail.publishedRevision) : null,
      history: Array.isArray(detail.history) ? detail.history : [],
    };
  },

  adminGetRevisionRisk: async (revisionId: string): Promise<BlogRiskAssessment> => {
    const raw = await axiosClient.get(`/admin/blog/moderation/${encodeURIComponent(revisionId)}/risk`);
    return unwrapEnvelope<BlogRiskAssessment>(raw);
  },

  adminRecheckRevisionRisk: async (revisionId: string): Promise<BlogRiskAssessment> => {
    const raw = await axiosClient.post(`/admin/blog/moderation/${encodeURIComponent(revisionId)}/risk`);
    return unwrapEnvelope<BlogRiskAssessment>(raw);
  },

  adminApproveRevision: async (revisionId: string, request: BlogModerationRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/admin/blog/moderation/${encodeURIComponent(revisionId)}/approve`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  adminRejectRevision: async (revisionId: string, request: BlogModerationRequest): Promise<BlogManagePost> => {
    const raw = await axiosClient.post(`/admin/blog/moderation/${encodeURIComponent(revisionId)}/reject`, request);
    return normalizeManagePost(unwrapEnvelope<BlogManagePost>(raw));
  },

  // ----- Admin Taxonomy API ------------------------------------------------------------

  adminListCategories: async (): Promise<BlogCategoryAdmin[]> => {
    const raw = await axiosClient.get("/admin/blog/categories");
    const list = unwrapEnvelope<BlogCategoryAdmin[]>(raw);
    return Array.isArray(list) ? list : [];
  },

  adminCreateCategory: async (request: BlogTermRequest): Promise<BlogCategoryAdmin> => {
    const raw = await axiosClient.post("/admin/blog/categories", request);
    return unwrapEnvelope<BlogCategoryAdmin>(raw);
  },

  adminMoveCategory: async (id: string, direction: "up" | "down"): Promise<BlogCategoryAdmin[]> => {
    const raw = await axiosClient.post(`/admin/blog/categories/${encodeURIComponent(id)}/move`, undefined, { params: { direction } });
    return unwrapEnvelope<BlogCategoryAdmin[]>(raw);
  },

  adminUpdateCategory: async (id: string, request: BlogTermRequest): Promise<BlogCategoryAdmin> => {
    const raw = await axiosClient.put(`/admin/blog/categories/${encodeURIComponent(id)}`, request);
    return unwrapEnvelope<BlogCategoryAdmin>(raw);
  },

  adminDeleteCategory: async (id: string): Promise<{ id: string }> => {
    const raw = await axiosClient.delete(`/admin/blog/categories/${encodeURIComponent(id)}`);
    return unwrapEnvelope<{ id: string }>(raw);
  },

  adminListTags: async (): Promise<BlogTerm[]> => {
    const raw = await axiosClient.get("/admin/blog/tags");
    const list = unwrapEnvelope<BlogTerm[]>(raw);
    return Array.isArray(list) ? list : [];
  },

  adminCreateTag: async (request: BlogTermRequest): Promise<BlogTerm> => {
    const raw = await axiosClient.post("/admin/blog/tags", request);
    return unwrapEnvelope<BlogTerm>(raw);
  },

  organizerCreateTag: async (name: string): Promise<BlogTerm> => {
    const raw = await axiosClient.post("/organizer/blog/tags", { name });
    return unwrapEnvelope<BlogTerm>(raw);
  },

  adminUpdateTag: async (id: string, request: BlogTermRequest): Promise<BlogTerm> => {
    const raw = await axiosClient.put(`/admin/blog/tags/${encodeURIComponent(id)}`, request);
    return unwrapEnvelope<BlogTerm>(raw);
  },

  adminDeleteTag: async (id: string): Promise<{ id: string }> => {
    const raw = await axiosClient.delete(`/admin/blog/tags/${encodeURIComponent(id)}`);
    return unwrapEnvelope<{ id: string }>(raw);
  },
};

export default blogManagementApi;
