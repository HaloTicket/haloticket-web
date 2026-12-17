// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import "@/i18n";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import EventDetail from "@/features/events/EventDetail";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SaleOpenings } from "@/features/events/components/SaleOpenings";
import { SalePanel } from "@/features/events/components/SalePanel";
import { saleApi } from "@/services/saleApi";
import { saleTime, tierOnSale } from "@/utils/saleTime";

const session = vi.hoisted(() => ({ isAuthenticated: vi.fn(() => true) }));
vi.mock("@/services/keycloakSession", () => ({ getKeycloakSession: () => session }));
vi.mock("@/services/saleApi", () => ({ saleApi: {
  feed: vi.fn(), window: vi.fn(), subscribed: vi.fn(), subscribe: vi.fn(), cancel: vi.fn(),
} }));
vi.mock("@/services/eventApi", () => ({ eventApi: {
  getAllEvents: async () => [], logEventView: async () => undefined,
  getEventById: async () => ({ id: "s1", title: "Concert", showtimes: [], startTime: "2027-01-01T13:00:00Z" }),
} }));
vi.mock("@/services/interactionApi", () => ({ interactionApi: { getEventQuestions: async () => ({ totalItems: 0 }) } }));
const serverTime = "2026-12-18T02:00:00Z";
const opensAt = "2026-12-18T02:00:04Z";
const show = { id: "s1", title: "Concert", open: false, opensAt, minPrice: null };
const recent = { ...show, open: true, minPrice: 200000, startsAt: "2027-01-01T13:00:00Z" };
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
beforeEach(() => {
  session.isAuthenticated.mockReturnValue(true);
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(serverTime));
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.mocked(saleApi.feed).mockResolvedValue({ serverTime, upcoming: [show], recent: [], refreshAt: opensAt });
  vi.mocked(saleApi.subscribed).mockResolvedValue(false);
  vi.mocked(saleApi.subscribe).mockResolvedValue(true);
  vi.mocked(saleApi.cancel).mockResolvedValue(false);
});

it("requires both the performance and the selected ticket tier to be on sale", () => {
  const event = { showtimes: [{ id: "s1", saleStartTime: "2026-12-18T09:00:00" }] };
  const now = Date.parse(serverTime);
  expect(tierOnSale(event, "s1", {}, now - 1)).toBe(false);
  expect(tierOnSale(event, "s1", { startSaleDate: opensAt }, now)).toBe(false);
  expect(tierOnSale(event, "s1", { showtimeId: "s2" }, now)).toBe(false);
  expect(tierOnSale(event, "s1", { endSaleDate: serverTime }, now)).toBe(false);
  expect(tierOnSale(event, "s1", { startSaleDate: serverTime }, now)).toBe(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sessionStorage.clear();
});

it("delays expansion, keeps the absolute countdown, subscribes and cancels without navigating", async () => {
  render(<MemoryRouter><SaleOpenings /></MemoryRouter>);
  await tick(0);
  const card = screen.getByRole("article");
  expect(screen.getByRole("link")).toHaveAttribute("href", "/events/s1");
  fireEvent.mouseEnter(card);
  await tick(149);
  expect(screen.queryByRole("timer")).toBeNull();
  await tick(1);
  expect(screen.getByRole("timer")).toHaveTextContent("04");
  fireEvent.click(screen.getByText("Nhắc tôi"));
  await tick(0);
  expect(saleApi.subscribe).toHaveBeenCalledWith("s1");
  fireEvent.click(screen.getByText("Đã đặt nhắc nhở"));
  await tick(0);
  expect(saleApi.cancel).toHaveBeenCalledWith("s1");
  fireEvent.mouseLeave(card.parentElement!);
  expect(screen.queryByRole("timer")).toBeNull();
  await tick(1000);
  fireEvent.mouseEnter(card);
  await tick(150);
  expect(screen.getByRole("timer")).toHaveTextContent("03");
});

it("switches only after the server confirms sale and shows a price instead of a bell", async () => {
  render(<MemoryRouter><SaleOpenings /></MemoryRouter>);
  await tick(0);
  fireEvent.mouseEnter(screen.getByRole("article"));
  await tick(150);
  vi.mocked(saleApi.feed).mockResolvedValue({ serverTime: opensAt, upcoming: [], recent: [recent] });
  await tick(4100);
  expect(saleApi.feed).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Đặt vé")).toHaveAttribute("href", "/events/s1?tab=schedule");
  expect(screen.queryByRole("timer")).toBeNull();
  expect(screen.queryByText("Nhắc tôi")).toBeNull();
});

it("shows both tabs when there are no eligible events", async () => {
  vi.mocked(saleApi.feed).mockResolvedValue({ serverTime, upcoming: [], recent: [] });
  render(<MemoryRouter><SaleOpenings /></MemoryRouter>);
  await tick(0);
  expect(screen.getByRole("status")).toHaveTextContent("Chưa có sự kiện sắp mở bán.");
  fireEvent.click(screen.getByRole("button", { name: "Mới mở bán" }));
  expect(screen.getByRole("status")).toHaveTextContent("Chưa có sự kiện mới mở bán.");
  expect(screen.queryByRole("article")).toBeNull();
});

it("supports touch navigation without hover and the recent tab", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.mocked(saleApi.feed).mockResolvedValue({ serverTime, upcoming: [show], recent: [{ ...recent, id: "s2" }] });
  render(<MemoryRouter><SaleOpenings /></MemoryRouter>);
  await tick(0);
  fireEvent.mouseEnter(screen.getByRole("article"));
  await tick(200);
  expect(screen.queryByRole("timer")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Mới mở bán" }));
  expect(screen.getByRole("link")).toHaveAttribute("href", "/events/s2");
});

it("uses arrows at the available edges and returns to the first poster on tab change", async () => {
  vi.mocked(saleApi.feed).mockResolvedValue({ serverTime, upcoming: [show, { ...show, id: "s2" }], recent: [recent] });
  render(<MemoryRouter><SaleOpenings /></MemoryRouter>);
  await tick(0);
  const rail = screen.getAllByRole("article")[0].parentElement!;
  const scrollBy = vi.fn();
  Object.defineProperties(rail, {
    clientWidth: { value: 300 }, scrollWidth: { value: 520 }, scrollBy: { value: scrollBy },
  });
  fireEvent.scroll(rail);
  expect(screen.queryByRole("button", { name: "Cuộn sang trái" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cuộn sang phải" }));
  expect(scrollBy.mock.calls[0][0].left).toBeGreaterThan(0);
  rail.scrollLeft = 220;
  fireEvent.scroll(rail);
  expect(screen.queryByRole("button", { name: "Cuộn sang phải" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cuộn sang trái" }));
  expect(scrollBy.mock.calls[1][0].left).toBeLessThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Mới mở bán" }));
  expect(rail.scrollLeft).toBe(0);
});

it("drags without expanding or following a poster, then accepts a normal click", async () => {
  render(<MemoryRouter><Routes>
    <Route path="/" element={<SaleOpenings />} />
    <Route path="/events/s1" element={<p>Chi tiết</p>} />
  </Routes></MemoryRouter>);
  await tick(0);
  const card = screen.getByRole("article");
  const rail = card.parentElement!;
  const link = screen.getByRole("link");
  fireEvent.mouseEnter(card);
  fireEvent.pointerDown(link, { pointerId: 1, button: 0, clientX: 200, pointerType: "mouse" });
  fireEvent.pointerMove(rail, { pointerId: 1, clientX: 80, pointerType: "mouse" });
  await tick(200);
  expect(rail.scrollLeft).toBe(120);
  expect(screen.queryByRole("timer")).toBeNull();
  fireEvent.pointerUp(rail, { pointerId: 1 });
  fireEvent.click(link, { detail: 1 });
  expect(screen.queryByText("Chi tiết")).toBeNull();
  fireEvent.pointerDown(link, { pointerId: 2, button: 0, clientX: 80, pointerType: "mouse" });
  fireEvent.pointerUp(link, { pointerId: 2 });
  fireEvent.click(link, { detail: 1 });
  await tick(0);
  expect(screen.getByText("Chi tiết")).toBeInTheDocument();
});

it("keeps a login return path on the detail hero and interprets Vietnam dates", () => {
  expect(saleTime("2026-12-18T09:00:00")).toBe(Date.parse(serverTime));
  session.isAuthenticated.mockReturnValue(false);
  render(<MemoryRouter><SalePanel hero sale={show} offset={0} /></MemoryRouter>);
  fireEvent.click(screen.getByText("Nhắc tôi"));
  expect(sessionStorage.getItem("haloticket_auth_redirect")).toBe("/events/s1");
  expect(saleApi.subscribe).not.toHaveBeenCalled();
});

it("keeps the detail page and waits for a confirmed opening before enabling purchase", async () => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.mocked(saleApi.window)
    .mockResolvedValueOnce({ serverTime, sale: { ...show, nextChange: opensAt } })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ serverTime: opensAt, sale: recent });
  render(<MemoryRouter initialEntries={["/events/s1"]}>
    <Routes><Route path="/events/:id" element={<EventDetail />} /></Routes>
  </MemoryRouter>);
  await tick(0);
  expect(screen.getByRole("timer")).toBeVisible();
  expect(screen.getByRole("tab", { name: "Giá vé" })).toBeVisible();
  await tick(4200);
  expect(screen.queryByText("Mua vé ngay")).toBeNull();
  expect(screen.getByRole("timer")).toHaveTextContent("00");
  await tick(10000);
  expect(screen.queryByRole("timer")).toBeNull();
  expect(screen.getAllByText("Mua vé ngay").length).toBeGreaterThan(0);
  expect(saleApi.window).toHaveBeenCalledTimes(3);
});
