// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import "@/i18n";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ResaleList from "@/features/resale/ResaleList";
import { marketplaceApi } from "@/services/marketplaceApi";
import { eventApi } from "@/services/eventApi";

vi.mock("@/services/marketplaceApi");
vi.mock("@/services/eventApi");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ResaleList", () => {
  it("sorts by upcoming show, resale price and listing dates without refetching", async () => {
    vi.mocked(marketplaceApi.getResaleEvents).mockResolvedValue([
      { eventId: "A", activeListings: 2, availableTickets: 3, minPrice: 900000,
        firstPublishedAt: "2026-01-01", lastPublishedAt: "2026-01-04" },
      { eventId: "B", activeListings: 1, availableTickets: 1, minPrice: 200000,
        firstPublishedAt: "2026-01-02", lastPublishedAt: "2026-01-02" },
    ]);
    vi.mocked(eventApi.getEventById).mockImplementation(async id => ({
      title: id, startTime: "2020-01-01", showtimes: [{ startTime: id === "A" ? "2099-05-01" : "2099-04-01" }],
    }));
    render(<MemoryRouter><ResaleList /></MemoryRouter>);
    await screen.findByText("A");
    const order = () => screen.getAllByRole("heading", { level: 2 }).map(h => h.textContent).join("");
    expect(order()).toBe("BA");
    for (const [value, expected] of [["price-desc", "AB"], ["price-asc", "BA"], ["newest", "AB"], ["oldest", "AB"]]) {
      fireEvent.change(screen.getByRole("combobox"), { target: { value } });
      expect(order()).toBe(expected);
    }
    expect(marketplaceApi.getResaleEvents).toHaveBeenCalledTimes(1);
    expect(marketplaceApi.getListingStats).not.toHaveBeenCalled();
  });

  it("shows skeletons while loading", () => {
    vi.mocked(marketplaceApi.getResaleEvents).mockReturnValue(new Promise(() => {}));
    const { container } = render(
      <MemoryRouter>
        <ResaleList />
      </MemoryRouter>
    );
    const skeletons = container.querySelectorAll(".animate-pulse");
    expect(skeletons.length).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no events exist", async () => {
    vi.mocked(marketplaceApi.getResaleEvents).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <ResaleList />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText(/Hiện chưa có vé bán lại/i)).toBeInTheDocument());
  });

  it("shows no-match state and clear filter button when query has no results", async () => {
    vi.mocked(marketplaceApi.getResaleEvents).mockResolvedValue([
      { eventId: "e1", activeListings: 2, availableTickets: 5, minPrice: 100000,
        firstPublishedAt: "2026-01-01", lastPublishedAt: "2026-01-02" },
    ]);
    vi.mocked(eventApi.getEventById).mockResolvedValue({
      id: "e1",
      title: "Concert ABC",
      startTime: "2026-10-10T19:00:00Z",
      locationName: "Sân vận động",
    });

    render(
      <MemoryRouter>
        <ResaleList />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Concert ABC")).toBeInTheDocument());
    expect(screen.getByText("5 vé đang bán")).toBeInTheDocument();
    expect(marketplaceApi.getAvailableTicketCount).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText(/Tìm theo tên sự kiện/i), {
      target: { value: "zzznomatch" },
    });

    expect(screen.getByText(/Xóa bộ lọc/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Xóa bộ lọc/i));
    expect(screen.getByText("Concert ABC")).toBeInTheDocument();
  });

  it("counts tickets across listings when the summary only reports listing count", async () => {
    vi.mocked(marketplaceApi.getResaleEvents).mockResolvedValue([
      { eventId: "event-1", activeListings: 2, minPrice: 96000 },
    ]);
    vi.mocked(marketplaceApi.getListingStats).mockResolvedValue({
      availableTickets: 4, firstPublishedAt: "2026-01-01", lastPublishedAt: "2026-01-02",
    });
    vi.mocked(eventApi.getEventById).mockResolvedValue({
      id: "event-1",
      title: "Concert Database",
      startTime: "2026-09-20T10:00:00Z",
      locationName: "Nhà hát Thành phố",
      posterImage: "https://example.com/poster.jpg",
    });

    render(
      <MemoryRouter>
        <ResaleList />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Concert Database")).toBeInTheDocument());
    expect(marketplaceApi.getListingStats).toHaveBeenCalledWith("event-1");
    expect(screen.getByText("4 vé đang bán")).toBeInTheDocument();
    expect(screen.getByText("Từ 96.000 ₫")).toBeInTheDocument();
  });
});
