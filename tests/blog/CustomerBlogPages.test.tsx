// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/context/ThemeContext";
import { setLanguage } from "@/i18n";
import BlogListPage from "@/features/blog/BlogListPage";
import BlogDetailPage from "@/features/blog/BlogDetailPage";
import { blogApi } from "@/services/blogApi";
import type { BlogLinkedEvent, BlogPostDetail, BlogPostListResponse, BlogPostSummary } from "@/types/blog";

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>("@/services/interactionApi");
  return {
    ...actual,
    interactionApi: {
      ...actual.interactionApi,
      getBlogComments: vi.fn().mockResolvedValue({
        items: [],
        page: 0,
        pageSize: 10,
        totalItems: 0,
        totalPages: 0,
      }),
    },
  };
});

vi.mock("@/services/blogApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/blogApi")>("@/services/blogApi");
  return {
    ...actual,
    blogApi: {
      getCategories: vi.fn(),
      getTags: vi.fn(),
      getPosts: vi.fn(),
      getPostBySlug: vi.fn(),
      recordView: vi.fn().mockResolvedValue(undefined),
      resolveLinkedEvents: vi.fn(),
      getFallbackPublicEvents: vi.fn(),
    },
  };
});

function mockMatchMedia(reducedMotion = true) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

const samplePostAdmin: BlogPostSummary = {
  id: "post-1",
  slug: "kinh-nghiem-mua-ve-su-kien-online",
  title: "Kinh nghiệm mua vé sự kiện online an toàn",
  excerpt: "Tổng hợp những lưu ý quan trọng khi săn vé trực tuyến.",
  thumbnail: "https://cdn.haloticket.vn/blog/thumb-1.jpg",
  coverImage: "https://cdn.haloticket.vn/blog/cover-1.jpg",
  category: { id: "cat-1", name: "Cẩm nang", slug: "cam-nang" },
  author: { name: "HaloTicket", type: "ADMIN", avatarUrl: null },
  tags: [{ id: "tag-1", name: "Concert", slug: "concert" }],
  publishedAt: "2026-11-20T09:00:00Z",
  readingTime: 5,
  viewCount: 1200,
  isFeatured: true,
  relatedEventIds: ["evt-1"],
};

const samplePostOrganizer: BlogPostSummary = {
  id: "post-2",
  slug: "hau-truong-show-dien-mua-dong",
  title: "Hậu trường show diễn mùa đông 2026",
  excerpt: "Chia sẻ từ ban tổ chức về sân khấu và âm thanh.",
  thumbnail: "https://cdn.haloticket.vn/blog/thumb-2.jpg",
  coverImage: "https://cdn.haloticket.vn/blog/cover-2.jpg",
  category: { id: "cat-2", name: "Âm nhạc", slug: "am-nhac" },
  author: { name: "Moonlight Live", type: "ORGANIZER", avatarUrl: null },
  tags: [{ id: "tag-2", name: "Live", slug: "live" }],
  publishedAt: "2026-11-22T09:00:00Z",
  readingTime: 4,
  viewCount: 540,
  isFeatured: false,
  relatedEventIds: [],
};

const sampleEvent: BlogLinkedEvent = {
  id: "evt-1",
  title: "Piano Recital — The Last Leaf",
  image: "https://cdn.haloticket.vn/events/leaf.jpg",
  dateLabel: "07/12/2026",
  locationLabel: "Sao Vàng Gallery (HCM)",
  priceLabel: "Từ 450.000 ₫",
  canBuyTickets: true,
  isEnded: false,
  isSoldOut: false,
  isUpcomingSale: false,
};

beforeEach(() => {
  mockMatchMedia(true);
  vi.clearAllMocks();
});

afterEach(async () => {
  cleanup();
  await setLanguage("vi");
  document.documentElement.classList.remove("dark");
  document.head.querySelectorAll('[data-blog-seo="true"]').forEach((el) => el.remove());
});

describe("Customer Blog Pages (/blog and /blog/:slug)", () => {
  it("renders /blog with exact banner assets, dynamic categories/tags, featured posts, latest grid, linked events, and filter queries", async () => {
    const listRes: BlogPostListResponse = {
      posts: [samplePostAdmin, samplePostOrganizer],
      featured: [samplePostAdmin],
      relatedEventIds: ["evt-1"],
      page: 0,
      size: 9,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    };

    vi.mocked(blogApi.getCategories).mockResolvedValue([
      { id: "cat-1", name: "Cẩm nang", slug: "cam-nang" },
      { id: "cat-2", name: "Âm nhạc", slug: "am-nhac" },
    ]);
    vi.mocked(blogApi.getTags).mockResolvedValue([
      { id: "tag-1", name: "Concert", slug: "concert" },
    ]);
    vi.mocked(blogApi.getPosts).mockResolvedValue(listRes);
    vi.mocked(blogApi.resolveLinkedEvents).mockResolvedValue([sampleEvent]);

    const { container } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/blog"]}>
          <Routes>
            <Route path="/blog" element={<BlogListPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    // Exact light & dark banner assets are present
    const bannerArt = container.querySelector('section [aria-hidden="true"]');
    expect(bannerArt?.classList.contains("bg-[url(/assets/blog/blog-banner-light.png)]")).toBe(true);
    expect(bannerArt?.classList.contains("dark:bg-[url(/assets/blog/blog-banner-dark.png)]")).toBe(true);
    expect(container.querySelector('img[src*="blog-banner-"]')).toBeNull();

    await waitFor(() => {
      expect(screen.getByText("Hậu trường show diễn mùa đông 2026")).toBeTruthy();
    });

    expect(screen.getByText("Bài viết nổi bật")).toBeTruthy();
    expect(screen.getByText("Bài viết mới nhất")).toBeTruthy();
    expect(screen.getByText("Piano Recital — The Last Leaf")).toBeTruthy();
    expect(screen.getAllByText("Chính thức từ HaloTicket").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ban tổ chức").length).toBeGreaterThan(0);

    // Linked events section uses Ticket icon instead of Link2
    const eventsHeading = screen.getByRole("heading", { name: "Sự kiện liên quan" });
    expect(eventsHeading.parentElement?.querySelector("svg.lucide-ticket")).toBeTruthy();
    expect(eventsHeading.parentElement?.querySelector("svg.lucide-link-2")).toBeNull();

    // Dragging the category bar scrolls horizontally without triggering a category click
    const tablist = screen.getByRole("tablist", { name: "Blog categories" });
    const callCountBeforeDrag = vi.mocked(blogApi.getPosts).mock.calls.length;
    fireEvent.pointerDown(tablist, { button: 0, pointerId: 1, pointerType: "mouse", clientX: 200 });
    fireEvent.pointerMove(tablist, { pointerId: 1, clientX: 120 });
    fireEvent.pointerUp(tablist, { pointerId: 1, clientX: 120 });
    expect(tablist.scrollLeft).toBe(80);
    fireEvent.click(screen.getByRole("tab", { name: "Âm nhạc" }));
    expect(vi.mocked(blogApi.getPosts)).toHaveBeenCalledTimes(callCountBeforeDrag);

    // Wait for click suppression reset, then normal click filters by category slug
    await waitFor(() => {
      fireEvent.click(screen.getByRole("tab", { name: "Âm nhạc" }));
      expect(blogApi.getPosts).toHaveBeenCalledWith(
        expect.objectContaining({ category: "am-nhac", page: 0 }),
      );
    });
  });

  it("renders /blog/:slug with author distinction, TOC, reading progress, linked events, SEO JSON-LD, and no comments/ratings", async () => {
    const detail: BlogPostDetail = {
      ...samplePostOrganizer,
      author: { ...samplePostOrganizer.author, organizerProfileId: "org-moonlight" },
      relatedEventIds: ["evt-1"],
      updatedAt: "2026-11-23T10:00:00Z",
      seoTitle: "Hậu trường show diễn — SEO",
      seoDescription: "Mô tả SEO bài viết",
      coverAlt: "Ảnh sân khấu mùa đông",
      coverCaption: "Chụp tại buổi tổng duyệt",
      media: { "m-1": "https://cdn.haloticket.vn/blog/rehearsal.jpg" },
      content: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "1. Chuẩn bị âm thanh" }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Nội dung chi tiết về âm thanh." }],
          },
          { type: "eventCard", attrs: { eventId: "evt-1" } },
        ],
      },
      relatedPosts: [samplePostAdmin],
      popularPosts: [samplePostAdmin],
    };

    vi.mocked(blogApi.getPostBySlug).mockResolvedValue(detail);
    vi.mocked(blogApi.resolveLinkedEvents).mockResolvedValue([sampleEvent]);

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/blog/hau-truong-show-dien-mua-dong"]}>
          <Routes>
            <Route path="/blog/:slug" element={<BlogDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Hậu trường show diễn mùa đông 2026" }),
      ).toBeTruthy();
    });

    expect(blogApi.recordView).toHaveBeenCalledExactlyOnceWith(detail.slug);

    // Organizer author distinction
    expect(screen.getByText("Bài viết được cung cấp bởi Ban tổ chức")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Moonlight Live" }).getAttribute("href"))
      .toBe("/organizers/org-moonlight?tab=posts");

    // Reading progress bar & TOC
    expect(screen.getByRole("progressbar")).toBeTruthy();
    expect(screen.getAllByText("Mục lục bài viết").length).toBeGreaterThan(0);

    // Inline + sidebar linked event
    expect(screen.getAllByText("Piano Recital — The Last Leaf").length).toBeGreaterThan(0);

    // Related & Popular posts
    expect(screen.getByText("Bài viết liên quan")).toBeTruthy();
    expect(screen.getByText("Bài viết được quan tâm")).toBeTruthy();

    // SEO metadata & JSON-LD
    expect(document.title).toBe("Hậu trường show diễn — SEO");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Mô tả SEO bài viết",
    );
    const jsonLd = document.head.querySelector('script[type="application/ld+json"]');
    expect(jsonLd?.textContent).toContain('"@type":"Article"');

    // Text-only Blog comments enabled in Phase 6; still no rating stars or helpful reaction
    expect(await screen.findByRole("heading", { name: /Bình luận bài viết/i })).toBeTruthy();
    expect(screen.queryByText(/hữu ích/i)).toBeNull();
    expect(screen.queryByText(/Viết đánh giá/i)).toBeNull();
  });

  it("does not count a preview as a public view", async () => {
    vi.mocked(blogApi.getPostBySlug).mockResolvedValue({
      ...samplePostOrganizer,
      content: { type: "doc", content: [] },
      relatedEventIds: [],
      relatedPosts: [],
      popularPosts: [],
    });

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={[`/blog/${samplePostOrganizer.slug}?preview=true`]}>
          <Routes>
            <Route path="/blog/:slug" element={<BlogDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    await screen.findByRole("heading", { level: 1, name: samplePostOrganizer.title });
    expect(blogApi.recordView).not.toHaveBeenCalled();
  });

  it("renders NotFound page and noindex meta when /blog/:slug returns 404", async () => {
    vi.mocked(blogApi.getPostBySlug).mockRejectedValue({
      response: { status: 404 },
    });

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/blog/bai-viet-khong-ton-tai"]}>
          <Routes>
            <Route path="/blog/:slug" element={<BlogDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
        "Oops! Bạn đã lạc đường.",
      );
      expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
        "noindex, nofollow",
      );
    });
  });
});
