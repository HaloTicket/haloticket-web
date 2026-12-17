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

  it("fills fallback cover assets for promo blog posts when API media is empty", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({
      status: 200,
      message: "OK",
      data: {
        posts: [
          { slug: "uu-dai-green-sm-di-su-kien", coverImage: null, thumbnail: null },
          { slug: "uu-dai-mo-the-vib-visa-mua-ve", coverImage: null, thumbnail: null },
          { slug: "uu-dai-shopeepay-mua-ve", coverImage: "", thumbnail: "" },
        ],
        featured: [{ slug: "uu-dai-mo-the-vib-visa-mua-ve", coverImage: null, thumbnail: null }],
      },
    });

    const res = await blogApi.getPosts({ size: 4 });
    expect(res.posts.map((p) => p.coverImage)).toEqual([
      "/assets/blog/green-sm-cover.jpg",
      "/assets/blog/vib-visa-cover.jpg",
      "/assets/blog/shopeepay-cover.jpg",
    ]);
    expect(res.featured[0]?.thumbnail).toBe("/assets/blog/vib-visa-cover.jpg");
  });
});
