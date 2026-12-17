// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ResaleTicketsSection } from "@/features/events/components/ResaleTicketsSection";
import "@/i18n";

vi.mock("@/services/marketplaceApi", () => ({
  marketplaceApi: {
    getResaleEvents: async () => [1, 2, 3, 4].map(id => ({
      eventId: String(id), activeListings: 1, availableTickets: 1, minPrice: 350000,
    })),
  },
}));
vi.mock("@/services/eventApi", () => ({
  eventApi: { getEventById: async (id: string) => ({ title: `Show ${id}` }) },
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("advances every five seconds and pauses for focus, hover and reduced motion", async () => {
  let reducedMotion = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query.includes("hover") || reducedMotion; },
  }));
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const intervals = vi.spyOn(window, "setInterval");

  render(<MemoryRouter><ResaleTicketsSection /></MemoryRouter>);
  const firstCard = await screen.findByRole("link", { name: /Show 1/ });
  const track = firstCard.parentElement!;
  const scroll = vi.fn();
  Object.defineProperties(track, {
    clientWidth: { value: 900 },
    scrollWidth: { value: 1200 },
    scrollTo: { value: scroll },
  });
  // The cards can render before React runs the effect that registers the interval.
  const autoplay = await waitFor(() => {
    const callback = intervals.mock.calls.find(([, delay]) => delay === 5000)?.[0];
    expect(callback).toBeTypeOf("function");
    return callback as () => void;
  });

  autoplay();
  expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 300, behavior: "smooth" });

  firstCard.focus();
  autoplay();
  firstCard.blur();
  expect(scroll).toHaveBeenCalledTimes(1);

  const hover = vi.spyOn(track, "matches").mockImplementation(selector => selector === ":hover");
  autoplay();
  hover.mockRestore();
  expect(scroll).toHaveBeenCalledTimes(1);

  reducedMotion = true;
  autoplay();
  expect(scroll).toHaveBeenCalledTimes(1);
});
