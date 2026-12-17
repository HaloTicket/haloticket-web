// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Home } from "@/features/events/Home";

vi.mock("@/services/adminConfigApi", () => ({ adminConfigApi: {
  getCategories: async () => [
    { id: "sport", name: "Thể Thao", slug: "the-thao" },
    { id: "other", name: "Khác", slug: "khac" },
    { id: "art", name: "Sân khấu & Nghệ thuật", slug: "san-khau-nghe-thuat" },
  ],
} }));
vi.mock("@/services/eventApi", () => ({ eventApi: {
  getAllEvents: async () => [
    { categoryId: "sport", title: "Go-kart" },
    { categoryId: "other", title: "Lemlab" },
    { categoryId: "music", title: "Concert" },
    { categoryId: "art", title: "Múa rối" },
  ],
} }));
vi.mock("@/features/events/components/HeroCarousel", () => ({ HeroCarousel: () => null }));
vi.mock("@/features/events/components/SaleOpenings", () => ({ SaleOpenings: () => null }));
vi.mock("@/features/events/components/HomepageBlog", () => ({ HomepageBlog: () => null }));
vi.mock("@/features/events/components/CategorySection", () => ({
  CategorySection: ({ events }: { events: { title: string }[] }) => <div>{events.map(e => e.title).join(", ")}</div>,
}));

it("ghép Thể thao với Khác và giữ nguyên danh mục đơn có dấu &", async () => {
  render(<Home previewBanners={[]} previewSections={[
    { id: "a", title: "Theo thể loại: Thể thao & Thể loại khác", type: "categories", limit: 4 },
    { id: "b", title: "Theo thể loại: Sân khấu & Nghệ thuật", type: "categories", limit: 4 },
  ]} />);
  expect(await screen.findByText("Múa rối")).toBeTruthy();
  expect(screen.getByText("Go-kart, Lemlab")).toBeTruthy();
});
