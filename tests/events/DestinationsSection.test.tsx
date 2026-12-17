// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { DestinationsSection } from "@/features/events/components/DestinationsSection";

import "@/i18n";
const { getVenues } = vi.hoisted(() => ({ getVenues: vi.fn() }));
vi.mock("@/services/venueApi", () => ({ venueApi: { getVenues } }));
vi.mock("@/services/eventApi", () => ({
  eventApi: { searchEvents: async () => ({ totalElements: 3 }) },
}));

afterEach(cleanup);

it("chỉ hiện thành phố có dữ liệu và lọc riêng các nơi trong thẻ Khác", async () => {
  getVenues.mockResolvedValue([{ city: "TP. Hồ Chí Minh" }, { city: "Hà Nội" }, { city: "Hải Phòng" }]);
  const showModal = vi.fn();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: showModal });
  render(<MemoryRouter><DestinationsSection events={[{ id: "1", title: "Sự kiện", city: "Hồ Chí Minh" }]} /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Khám phá thêm" })).toHaveAttribute("href", "/events");
  const hcm = await screen.findByRole("link", { name: /TP. Hồ Chí Minh/ });
  const hn = await screen.findByRole("link", { name: /Hà Nội/ });
  expect(new URL(hcm.getAttribute("href")!, location.origin).searchParams.get("city")).toBe("Hồ Chí Minh");
  expect(new URL(hn.getAttribute("href")!, location.origin).searchParams.get("city")).toBe("Hà Nội");
  expect(screen.queryByRole("link", { name: /Đà Lạt/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /^Khác/ }));
  expect(showModal).toHaveBeenCalledOnce();
  expect(new URL(screen.getByText("Hải Phòng").closest("a")!.href).searchParams.get("city")).toBe("Hải Phòng");
});


it("mở bộ lọc Other khi không có địa điểm còn lại", async () => {
  getVenues.mockResolvedValue([{ city: "Hà Nội" }]);
  function FilterTarget() {
    return <p>{useLocation().search}</p>;
  }
  render(<MemoryRouter><Routes>
    <Route path="/" element={<DestinationsSection />} />
    <Route path="/events" element={<FilterTarget />} />
  </Routes></MemoryRouter>);
  await screen.findByRole("link", { name: /Hà Nội/ });
  await userEvent.click(screen.getByRole("button", { name: /^Khác/ }));
  expect(screen.getByText("?city=other")).toBeInTheDocument();
});
