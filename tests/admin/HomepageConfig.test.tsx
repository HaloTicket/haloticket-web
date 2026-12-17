// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HomepageConfig from "@/features/admin/HomepageConfig";
import { HeroCarousel } from "@/features/events/components/HeroCarousel";
import { Home } from "@/features/events/Home";
import { adminConfigApi } from "@/services/adminConfigApi";
import { eventApi } from "@/services/eventApi";
import { setLanguage } from "@/i18n";

vi.mock("@/services/adminConfigApi", () => ({
  adminConfigApi: {
    getBanners: vi.fn(),
    updateBanners: vi.fn(),
    getEventSections: vi.fn(),
    updateEventSections: vi.fn(),
    getCategories: vi.fn(),
  },
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getAllEvents: vi.fn(),
    searchEvents: vi.fn(),
  },
}));

vi.mock("@/services/saleApi", () => ({
  saleApi: {
    feed: vi.fn().mockResolvedValue({ serverTime: "2026-12-18T00:00:00Z", upcoming: [], recent: [] }),
  },
}));

vi.mock("@/services/organizerProfileApi", () => ({
  organizerProfileApi: { getDirectory: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/services/marketplaceApi", () => ({
  marketplaceApi: { getResaleEvents: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/services/venueApi", () => ({
  venueApi: { getVenues: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/services/blogApi", () => ({
  blogApi: {
    getCategories: vi.fn().mockResolvedValue([]),
    getPosts: vi.fn().mockResolvedValue({ featured: [], posts: [] }),
  },
}));

vi.mock("@/components/Header", () => ({
  default: () => <header data-testid="mock-header">Header</header>,
}));

vi.mock("@/components/Footer", () => ({
  default: () => <footer data-testid="mock-footer">Footer</footer>,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const apiResponse = <T,>(body: T) => body as never;

describe("HomepageConfig & Home synchronization", () => {
  beforeEach(async () => {
    await setLanguage("vi");
    vi.clearAllMocks();
    vi.mocked(adminConfigApi.getBanners).mockResolvedValue(apiResponse([]));
    vi.mocked(adminConfigApi.getEventSections).mockResolvedValue(apiResponse([]));
    vi.mocked(adminConfigApi.updateBanners).mockResolvedValue(apiResponse([]));
    vi.mocked(adminConfigApi.updateEventSections).mockResolvedValue(apiResponse([]));
    vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse([
      { id: "cat-001", name: "Nhạc sống", slug: "nhac-song", active: true, eventCount: 3, imageUrl: "" },
      { id: "cat-002", name: "Thể Thao", slug: "the-thao", active: true, eventCount: 1, imageUrl: "" },
    ]));
    vi.mocked(eventApi.getAllEvents).mockResolvedValue([
      {
        id: "ev-music",
        title: "Concert Nhạc Sống",
        categoryId: "cat-001",
        categoryName: "Nhạc sống",
        bannerUrl: "https://cdn.example.com/music.jpg",
      },
      {
        id: "ev-sport",
        title: "Giải Chạy Marathon",
        categoryId: "cat-002",
        categoryName: "Thể Thao",
        bannerUrl: "https://cdn.example.com/sport.jpg",
      },
    ]);
    vi.mocked(eventApi.searchEvents).mockResolvedValue({ content: [], totalElements: 0, totalPages: 0 } as never);
  });

  afterEach(() => {
    cleanup();
  });

  it("loads template sections matching Home (including sale_openings, real categories, and blog) and allows auto_events banner saving", async () => {
    render(
      <MemoryRouter>
        <HomepageConfig />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Sắp mở bán & Mới mở bán")).toBeInTheDocument();
    expect(screen.getByText("Theo thể loại: Thể Thao")).toBeInTheDocument();
    expect(screen.getByText("Blog HaloTicket")).toBeInTheDocument();

    // Add an auto_events banner without requiring imageUrl
    fireEvent.click(screen.getByRole("button", { name: "Thêm cấu hình" }));
    fireEvent.change(screen.getByPlaceholderText("Ví dụ: Banner Khuyến mãi, Auto Sự kiện..."), {
      target: { value: "Banner Tự Động" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh thủ công (Custom)" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Tự động lấy Sự kiện mới/nổi bật" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));

    expect(await screen.findByText("Banner Tự Động")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xuất bản" }));
    await waitFor(() => expect(adminConfigApi.updateBanners).toHaveBeenCalledTimes(1));
    expect(adminConfigApi.updateBanners).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ title: "Banner Tự Động", sourceType: "auto_events", active: true }),
      ]),
    );
    expect(adminConfigApi.updateEventSections).toHaveBeenCalledTimes(1);
  }, 15000);

  it("expands active auto_events banners in HeroCarousel and hides when all custom banners are inactive", async () => {
    const { rerender } = render(
      <MemoryRouter>
        <HeroCarousel
          customBanners={[
            { id: "b-auto", title: "Auto", active: true, sourceType: "auto_events", imageUrl: "" },
          ]}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Concert Nhạc Sống" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Giải Chạy Marathon" })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <HeroCarousel
          customBanners={[
            { id: "b-off", title: "Tắt", active: false, sourceType: "manual", imageUrl: "https://cdn.example.com/off.jpg" },
          ]}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Concert Nhạc Sống" })).toBeNull();
    });
  });

  it("does not fall back to Nhạc sống events when a different category has no matching events", async () => {
    render(
      <MemoryRouter>
        <Home
          previewBanners={[
            { id: "b1", title: "Banner Test", imageUrl: "https://cdn.example.com/b1.jpg", active: true },
          ]}
          previewSections={[
            { id: "s-cat", title: "Theo thể loại: Hội thảo & Workshop", type: "categories", limit: 4 },
            { id: "s-sport", title: "Theo thể loại: Thể Thao", type: "categories", limit: 4 },
          ]}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Thể Thao" })).toBeInTheDocument();
    expect(screen.queryByText(/^Theo thể loại:/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Hội thảo & Workshop" })).toBeNull();
    expect(screen.getByText("Giải Chạy Marathon")).toBeInTheDocument();
    expect(screen.queryByText("Concert Nhạc Sống")).toBeNull();
  });
});
