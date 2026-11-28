import { describe, expect, it, vi } from "vitest";
import axiosClient from "@/services/axiosClient";
import { blogApi } from "@/services/blogApi";

vi.mock("@/config", () => ({
  CONFIG: { API_BASE_URL: "https://api.haloticket.test/api/" },
}));
vi.mock("@/services/axiosClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/services/eventApi", () => ({ eventApi: {} }));

describe("blogApi", () => {
  it("resolves relative public media through the configured Gateway origin", async () => {
    const cover = "/api/blog/media/cover";
    const thumbnail = "https://cdn.haloticket.test/thumb.jpg";
    vi.mocked(axiosClient.get).mockResolvedValue({
      status: 200,
      message: "OK",
      data: {
        slug: "a-post",
        coverImage: cover,
        thumbnail,
        media: { "inline-id": "/api/blog/media/inline-id" },
        relatedPosts: [{ coverImage: cover }],
      },
    });

    const post = await blogApi.getPostBySlug("a-post");
    expect(post.coverImage).toBe("https://api.haloticket.test/api/blog/media/cover");
    expect(post.media?.["inline-id"]).toBe("https://api.haloticket.test/api/blog/media/inline-id");
    expect(post.thumbnail).toBe(thumbnail);
    expect(post.relatedPosts[0]?.coverImage).toBe(post.coverImage);
  });

  it("includes credentials so the Gateway can set the anonymous view cookie", async () => {
    await blogApi.recordView("a post");
    expect(axiosClient.post).toHaveBeenCalledWith("/blog/posts/a%20post/views", undefined, {
      withCredentials: true,
    });
  });
});
