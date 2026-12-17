import axios from "axios";
import { CONFIG } from "@/config";
import axiosClient from "./axiosClient";
import { eventApi } from "./eventApi";
import type {
  BlogLinkedEvent,
  BlogListQueryParams,
  BlogPostDetail,
  BlogPostListResponse,
  BlogPostSummary,
  BlogTerm,
} from "@/types/blog";
import { mapEventToBlogLinkedEvent } from "@/utils/blogRichText";

/** Giải nén lớp vỏ phản hồi chuẩn `{ status, message, data }` hoặc trả về trực tiếp nếu không bọc. */
function unwrapApiEnvelope<T>(payload: unknown): T {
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

/** Kiểm tra lỗi HTTP 404 từ API Blog. */
export function isBlogNotFoundError(err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    return err.response?.status === 404;
  }
  if (err && typeof err === "object" && "response" in err) {
    const status = (err as { response?: { status?: number } }).response?.status;
    return status === 404;
  }
  return false;
}

function resolveBlogMediaUrl(url: string): string {
  const prefix = "/api/blog/media/";
  return url.startsWith(prefix)
    ? CONFIG.API_BASE_URL.replace(/\/+$/, "") + url.slice("/api".length)
    : url;
}

const PROMO_COVERS: Record<string, string> = {
  "uu-dai-green-sm-di-su-kien": "/assets/blog/green-sm-cover.jpg",
  "uu-dai-mo-the-vib-visa-mua-ve": "/assets/blog/vib-visa-cover.jpg",
  "uu-dai-shopeepay-mua-ve": "/assets/blog/shopeepay-cover.jpg",
};

function resolvePostCover<T extends BlogPostSummary>(post: T): T {
  const fallback = !post.coverImage && !post.thumbnail ? PROMO_COVERS[post.slug] : undefined;
  return {
    ...post,
    coverImage: post.coverImage ? resolveBlogMediaUrl(post.coverImage) : fallback ?? post.coverImage,
    thumbnail: post.thumbnail ? resolveBlogMediaUrl(post.thumbnail) : fallback ?? post.thumbnail,
  };
}

const MAX_RESOLVED_EVENTS = 12;

export const blogApi = {
  /** Lấy danh sách danh mục Blog từ API thực tế. */
  getCategories: async (): Promise<BlogTerm[]> => {
    const raw = await axiosClient.get("/blog/categories");
    const data = unwrapApiEnvelope<unknown>(raw);
    return Array.isArray(data) ? (data as BlogTerm[]) : [];
  },

  /** Lấy danh sách tag Blog từ API thực tế. */
  getTags: async (): Promise<BlogTerm[]> => {
    const raw = await axiosClient.get("/blog/tags");
    const data = unwrapApiEnvelope<unknown>(raw);
    return Array.isArray(data) ? (data as BlogTerm[]) : [];
  },

  /** Lấy danh sách bài viết Blog công khai kèm bài nổi bật và phân trang. */
  getPosts: async (params: BlogListQueryParams = {}): Promise<BlogPostListResponse> => {
    const query = new URLSearchParams();
    if (params.page !== undefined) query.set("page", String(params.page));
    if (params.size !== undefined) query.set("size", String(params.size));
    if (params.q?.trim()) query.set("q", params.q.trim());
    if (params.category?.trim()) query.set("category", params.category.trim());
    if (params.tag?.trim()) query.set("tag", params.tag.trim());
    if (params.sort) query.set("sort", params.sort);

    const qs = query.toString();
    const raw = await axiosClient.get(qs ? `/blog/posts?${qs}` : "/blog/posts");
    const data = unwrapApiEnvelope<Partial<BlogPostListResponse> | null>(raw);

    const posts = Array.isArray(data?.posts) ? data.posts.map(resolvePostCover) : [];
    const featured = Array.isArray(data?.featured) ? data.featured.map(resolvePostCover) : [];
    const relatedEventIds = Array.isArray(data?.relatedEventIds)
      ? data.relatedEventIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    return {
      posts,
      featured,
      relatedEventIds,
      page: typeof data?.page === "number" ? data.page : params.page ?? 0,
      size: typeof data?.size === "number" ? data.size : params.size ?? 9,
      totalElements: typeof data?.totalElements === "number" ? data.totalElements : posts.length,
      totalPages: typeof data?.totalPages === "number" ? data.totalPages : 0,
      hasNext: Boolean(data?.hasNext),
    };
  },

  recordView: async (slug: string): Promise<void> => {
    await axiosClient.post(`/blog/posts/${encodeURIComponent(slug)}/views`, undefined, {
      withCredentials: true,
    });
  },

  /** Lấy chi tiết một bài viết Blog đã xuất bản theo slug. */
  getPostBySlug: async (slug: string): Promise<BlogPostDetail> => {
    const raw = await axiosClient.get(`/blog/posts/${encodeURIComponent(slug)}`);
    const data = unwrapApiEnvelope<BlogPostDetail>(raw);
    return {
      ...resolvePostCover(data),
      media: data.media && Object.fromEntries(
        Object.entries(data.media).map(([id, url]) => [id, resolveBlogMediaUrl(url)]),
      ),
      tags: Array.isArray(data?.tags) ? data.tags : [],
      relatedEventIds: Array.isArray(data?.relatedEventIds)
        ? data.relatedEventIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [],
      relatedPosts: Array.isArray(data?.relatedPosts) ? data.relatedPosts.map(resolvePostCover) : [],
      popularPosts: Array.isArray(data?.popularPosts) ? data.popularPosts.map(resolvePostCover) : [],
    };
  },

  /**
   * Tra cứu danh sách sự kiện thực tế CHỈ theo các `eventIds` được bài viết hoặc trang Blog liên kết.
   * Tự động loại bỏ sự kiện không tồn tại, riêng tư, chưa duyệt hoặc đã hủy.
   */
  resolveLinkedEvents: async (eventIds: string[]): Promise<BlogLinkedEvent[]> => {
    const uniqueIds = Array.from(
      new Set(
        eventIds
          .filter((id): id is string => typeof id === "string")
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    ).slice(0, MAX_RESOLVED_EVENTS);

    if (uniqueIds.length === 0) return [];

    const results = await Promise.all(
      uniqueIds.map(async (id) => {
        try {
          const raw = await eventApi.getEventById(id);
          if (!raw) return null;
          return mapEventToBlogLinkedEvent(raw);
        } catch {
          return null;
        }
      }),
    );

    return results.filter((item): item is BlogLinkedEvent => item !== null);
  },

  /**
   * Lấy sự kiện công khai nổi bật hiện có từ API sự kiện khi danh sách Blog không có sự kiện liên kết cụ thể.
   * Không bao giờ sử dụng dữ liệu giả.
   */
  getFallbackPublicEvents: async (limit = 3): Promise<BlogLinkedEvent[]> => {
    try {
      const events = await eventApi.getAllEvents();
      return events
        .map((event) => mapEventToBlogLinkedEvent(event as Record<string, unknown>))
        .filter((item): item is BlogLinkedEvent => item !== null)
        .slice(0, limit);
    } catch {
      return [];
    }
  },
};

export default blogApi;
