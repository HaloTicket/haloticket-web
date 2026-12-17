// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import "@/i18n";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ResaleEventDetail from "@/features/resale/ResaleEventDetail";
import { eventApi } from "@/services/eventApi";
import { marketplaceApi } from "@/services/marketplaceApi";

vi.mock("@/services/marketplaceApi");
vi.mock("@/services/eventApi");
vi.mock("@/services/keycloakSession", () => ({
  getKeycloakSession: () => ({ isAuthenticated: () => false }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderWithRoute(eventId: string) {
  return render(
    <MemoryRouter initialEntries={[`/resale-ticket/${eventId}`]}>
      <Routes>
        <Route path="/resale-ticket/:eventId" element={<ResaleEventDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("ResaleEventDetail", () => {
  it("filters the same ticket tier by showtime only after applying, and resets", async () => {
    vi.mocked(eventApi.getEventById).mockResolvedValue({
      title: "Concert",
      showtimes: [
        { id: "second", startTime: "2027-01-10T20:30:00" },
        { id: "first", startTime: "2027-01-09T18:00:00" },
      ],
    });
    vi.mocked(marketplaceApi.getEventListings).mockResolvedValue({
      content: ["first", "second"].map((id) => ({
        id, ticketId: id, tickets: [{ ticketId: id, showtimeId: id }],
        status: "ACTIVE" as const, price: 300000, ticketTypeName: "VIP",
      })),
      totalElements: 2, totalPages: 1, number: 0, size: 100,
    });
    renderWithRoute("concert");
    await screen.findByText("20:30");
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Lọc theo suất diễn" }));
    open();
    fireEvent.click(screen.getByRole("button", { name: /20:30, 10/ }));
    expect(screen.getByText("18:00")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Áp dụng"));
    expect(screen.queryByText("18:00")).not.toBeInTheDocument();
    expect(screen.getByText("20:30")).toBeInTheDocument();
    open();
    fireEvent.click(screen.getByText("Thiết lập lại"));
    fireEvent.click(screen.getByText("Áp dụng"));
    expect(screen.getByText("18:00")).toBeInTheDocument();
  });

  it("renders event title and listing card with purchase button", async () => {
    vi.mocked(marketplaceApi.getEventListings).mockResolvedValue({
      content: [
        {
          id: "l1",
          ticketId: "t1",
          price: 350000,
          originalPrice: 400000,
          ticketTypeName: "VIP",
          status: "ACTIVE",
          section: "A",
          row: "3",
          seat: "12",
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
    vi.mocked(eventApi.getEventById).mockResolvedValue({
      title: "Event A",
      startTime: "2026-11-01T18:00:00Z",
      locationName: "TP.HCM",
      posterImage: "https://example.com/poster.jpg",
    });

    renderWithRoute("event-1");

    await waitFor(() => expect(screen.getAllByText("Event A").length).toBeGreaterThanOrEqual(1));
    expect(screen.getByText(/VIP · 1 vé/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Xem thông tin sự kiện" })).toHaveAttribute("href", "/events/event-1");
    expect(screen.getByText("Khu vực:")).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mua vé/i })).toBeInTheDocument();
  });

  it("shows empty message when no listings", async () => {
    vi.mocked(marketplaceApi.getEventListings).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20,
    });
    vi.mocked(eventApi.getEventById).mockResolvedValue({
      title: "Event B",
      startTime: "2026-11-01T18:00:00Z",
      locationName: "Hà Nội",
    });

    renderWithRoute("event-2");

    await waitFor(() => expect(screen.getByText(/chưa có vé bán lại/i)).toBeInTheDocument());
  });

  it("opens login modal for a guest instead of navigating away", async () => {
    vi.mocked(marketplaceApi.getEventListings).mockResolvedValue({
      content: [{ id: "l1", ticketId: "t1", price: 350000, ticketTypeName: "VIP", status: "ACTIVE" }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
    vi.mocked(eventApi.getEventById).mockResolvedValue({ title: "Event Guest" });

    renderWithRoute("event-guest");

    await waitFor(() => expect(screen.getByRole("button", { name: /Mua vé/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Mua vé/i }));

    expect(screen.getByRole("dialog")).toHaveTextContent("Đăng nhập để mua vé");
    expect(screen.getByRole("button", { name: "Ở lại trang" })).toBeInTheDocument();
  });
});
