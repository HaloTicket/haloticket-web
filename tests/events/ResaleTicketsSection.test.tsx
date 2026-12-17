// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResaleTicketsSection } from "@/features/events/components/ResaleTicketsSection";
import { formatCurrency } from "@/utils/formatters";
import "@/i18n";

const { getResaleEvents, getEventById } = vi.hoisted(() => ({
  getResaleEvents: vi.fn(),
  getEventById: vi.fn(),
}));
vi.mock("@/services/marketplaceApi", () => ({ marketplaceApi: { getResaleEvents } }));
vi.mock("@/services/eventApi", () => ({ eventApi: { getEventById } }));

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

function renderSection() {
  render(<MemoryRouter><ResaleTicketsSection /></MemoryRouter>);
}

it("uses the resale price, actual ticket quantity and event-specific marketplace link", async () => {
  getResaleEvents.mockResolvedValue([
    { eventId: "show", activeListings: 2, availableTickets: 5, minPrice: 350000 },
    { eventId: "empty", activeListings: 1, availableTickets: 0, minPrice: 100000 },
  ]);
  getEventById.mockResolvedValue({
    title: "Live Show", locationName: "Nhà hát", startTime: "2027-01-08T19:00:00",
    bannerUrl: "/show.jpg", minPrice: 700000,
  });

  renderSection();

  const card = await screen.findByRole("link", { name: /Live Show/ });
  expect(card).toHaveAttribute("href", "/resale-ticket/show");
  expect(card.textContent).toContain(formatCurrency(350000));
  expect(card).toHaveTextContent(/5 vé/);
  expect(card).toHaveTextContent("Nhà hát");
  expect(card.textContent).not.toContain(formatCurrency(700000));
  expect(getEventById).toHaveBeenCalledExactlyOnceWith("show");
  expect(screen.getByRole("link", { name: /Khám phá vé bán lại/ })).toHaveAttribute("href", "/resale-ticket");
});

it("shows a retry after an API failure and renders an empty state without fake events", async () => {
  getResaleEvents.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  renderSection();

  expect(screen.getByRole("region")).toHaveAttribute("aria-busy", "true");
  await userEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Hiện chưa có vé bán lại.")).toBeVisible();
  expect(screen.getAllByRole("link")).toHaveLength(1);
});
