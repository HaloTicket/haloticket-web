// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { setLanguage } from "@/i18n";
import AdminVenuesManagement from "@/features/admin/AdminVenuesManagement";
import { venueApi } from "@/services/venueApi";
import { writeAdminExcel } from "@/utils/adminExcel";

vi.mock("@/services/venueApi", () => ({
  venueApi: {
    getAdminVenues: vi.fn(),
    updateVenue: vi.fn(),
  },
}));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("keeps independent venue filters and column widths across refresh and exports the full filtered result", async () => {
  await setLanguage("vi");
  vi.mocked(venueApi.getAdminVenues).mockResolvedValue(
    Array.from({ length: 61 }, (_, i) => ({
      id: i + 1, name: "Địa điểm " + (i + 1), address: "Đường A", city: i < 60 ? "Hà Nội" : "Đà Nẵng",
      capacity: i + 100, eventsHosted: i, type: i % 2 === 0 ? "indoor" : "outdoor", verified: i < 55, isPublic: i < 60,
    })),
  );
  render(<MemoryRouter><AdminVenuesManagement /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Danh sách địa điểm (61)" });

  const table = screen.getByRole<HTMLTableElement>("table");
  const resize = table.querySelector('[data-resize-col="Tên địa điểm"]')!;
  fireEvent.keyDown(resize, { key: "ArrowRight" });
  const resizedWidth = table.querySelectorAll("col")[1].style.width;
  expect(resizedWidth).not.toBe("");

  const publicChip = screen.getByRole("button", { name: "Địa điểm công cộng 60" });
  const privateChip = screen.getByRole("button", { name: "Địa điểm riêng (BTC) 1" });
  const verifiedChip = screen.getByRole("button", { name: "Đã xác minh 55" });
  const unverifiedChip = screen.getByRole("button", { name: "Chưa xác minh 6" });
  expect(publicChip.querySelector('[data-semantic-dot]')).toHaveAttribute("data-semantic-dot", "processing");
  expect(privateChip.querySelector('[data-semantic-dot]')).toHaveAttribute("data-semantic-dot", "review");
  expect(verifiedChip.querySelector('[data-semantic-dot]')).toHaveAttribute("data-semantic-dot", "success");
  expect(unverifiedChip.querySelector('[data-semantic-dot]')).toHaveAttribute("data-semantic-dot", "failure");

  expect(screen.getByRole("button", { name: "7" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "4" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "7" }));
  expect(within(table).getByText("61", { selector: "td" })).toBeVisible();
  expect(within(table.tBodies[0].rows[0].cells[6]).getByText("Địa điểm riêng (BTC)").className).toContain("bg-orange-50");
  fireEvent.click(publicChip);
  fireEvent.click(verifiedChip);
  expect(screen.getByRole("button", { name: "Địa điểm công cộng 60" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Đã xác minh 55" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");

  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Sức chứa tối thiểu" }), { target: { value: "140" } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  expect(screen.getByRole("heading", { name: "Danh sách địa điểm (15)" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Làm mới" })).toBeEnabled());
  expect(screen.getByRole("heading", { name: "Danh sách địa điểm (15)" })).toBeVisible();
  expect(table.querySelectorAll("col")[1].style.width).toBe(resizedWidth);
  expect(within(table).getAllByRole("row")).toHaveLength(11);
  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledOnce());
  const [rows, , filename] = vi.mocked(writeAdminExcel).mock.calls[0];
  expect(filename).toBe("HaloTicket-Venues.xlsx");
  expect(rows).toHaveLength(16);
  expect(rows[15].slice(0, 2)).toEqual([15, "Địa điểm 55"]);
});

it("sorts all filtered venues before pagination and export without resetting column widths", async () => {
  await setLanguage("vi");
  vi.mocked(venueApi.getAdminVenues).mockResolvedValue(
    Array.from({ length: 12 }, (_, index) => ({
      id: index + 1, name: "Địa điểm " + (index + 1), address: "Đường A", city: "Hà Nội",
      capacity: index * 100, eventsHosted: index, type: index === 0 ? "outdoor" : index === 1 ? "hybrid" : "indoor",
      verified: index !== 2, isPublic: index !== 3,
    })),
  );
  render(<MemoryRouter><AdminVenuesManagement /></MemoryRouter>);
  await screen.findByText("Địa điểm 1");

  const table = screen.getByRole<HTMLTableElement>("table");
  const firstVenueName = () => table.tBodies[0].rows[0].cells[1].querySelector("p")?.textContent;
  fireEvent.keyDown(table.querySelector('[data-resize-col="Số sự kiện"]')!, { key: "ArrowRight" });
  const width = table.querySelectorAll("col")[4].style.width;
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(firstVenueName()).toBe("Địa điểm 11");

  const sortEvents = within(table).getByRole("button", { name: "Số sự kiện" });
  fireEvent.click(sortEvents);
  expect(firstVenueName()).toBe("Địa điểm 12");
  expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
  expect(sortEvents.closest("th")).toHaveAttribute("aria-sort", "descending");
  expect(table.querySelectorAll("col")[4].style.width).toBe(width);
  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledOnce());
  expect(vi.mocked(writeAdminExcel).mock.calls[0][0][1].slice(0, 2)).toEqual([1, "Địa điểm 12"]);

  fireEvent.click(sortEvents);
  expect(firstVenueName()).toBe("Địa điểm 1");
  expect(sortEvents.closest("th")).toHaveAttribute("aria-sort", "ascending");
  fireEvent.click(within(table).getByRole("button", { name: "Tên địa điểm" }));
  expect(firstVenueName()).toBe("Địa điểm 1");
  expect(table.tBodies[0].rows[1].cells[1]).toHaveTextContent("Địa điểm 2");
  expect(table.tBodies[0].rows[0].cells[0].className).toContain("font-semibold");
  expect(within(table.tBodies[0].rows[0].cells[2]).getByText("Đường A").className).toContain("font-semibold");
  expect(within(table.tBodies[0].rows[0].cells[2]).getByText("Hà Nội").className).not.toContain("font-semibold");
  expect(table.tBodies[0].rows[0].cells[1]).not.toHaveTextContent(/ID:/);
  expect(within(table).getByRole("columnheader", { name: "Loại hình" })).toBeInTheDocument();
  expect(table.tBodies[0].rows[0].cells[5]).toHaveTextContent("Ngoài trời");
  expect(table.tBodies[0].rows[1].cells[5]).toHaveTextContent("Phức hợp");

  const seatmapButton = within(table.tBodies[0].rows[0]).getByRole("button", { name: "SeatMap" });
  expect(seatmapButton.querySelector("svg")).not.toBeNull();
  expect(seatmapButton.className).toContain("bg-blue-600");
  expect(seatmapButton.className).toContain("text-white");

  const outdoorBadge = within(table.tBodies[0].rows[0].cells[5]).getByText("Ngoài trời");
  const hybridBadge = within(table.tBodies[0].rows[1].cells[5]).getByText("Phức hợp");
  const indoorBadge = within(table.tBodies[0].rows[2].cells[5]).getByText("Trong nhà");
  expect(outdoorBadge.className).toContain("bg-sky-50");
  expect(hybridBadge.className).toContain("bg-violet-50");
  expect(indoorBadge.className).toContain("bg-yellow-50");

  expect(within(table.tBodies[0].rows[0].cells[6]).getByText("Địa điểm công cộng").className).toContain("bg-blue-50");
  expect(within(table.tBodies[0].rows[3].cells[6]).getByText("Địa điểm riêng (BTC)").className).toContain("bg-orange-50");
  expect(within(table.tBodies[0].rows[0].cells[7]).getByText("Đã xác minh").className).toContain("bg-emerald-50");
  expect(within(table.tBodies[0].rows[2].cells[7]).getByText("Chưa xác minh").className).toContain("bg-rose-50");

  const sttResize = table.querySelector('[data-resize-col="STT"]');
  expect(sttResize).not.toBeNull();
  fireEvent.keyDown(sttResize!, { key: "ArrowRight" });
  expect(table.querySelectorAll("col")[0].style.width).not.toBe("");

  const formatSelect = screen.getByRole("combobox", { name: "Lọc theo loại hình" });
  fireEvent.change(formatSelect, { target: { value: "hybrid" } });
  expect(screen.getByRole("heading", { name: "Danh sách địa điểm (1)" })).toBeVisible();
  expect(firstVenueName()).toBe("Địa điểm 2");

  fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
  expect(screen.getByRole("heading", { name: "Danh sách địa điểm (12)" })).toBeVisible();

  await setLanguage("en");
  await waitFor(() => {
    expect(within(table).getByRole("columnheader", { name: "Venue format" })).toBeInTheDocument();
    expect(table.tBodies[0].rows[0].cells[5]).toHaveTextContent("Outdoor");
  });
});

it("sends isPublic and all edited venue fields when saving from the edit modal", async () => {
  await setLanguage("vi");
  const initialVenue = {
    id: 2,
    name: "Sân vận động Quân khu 7",
    address: "202 Hoàng Văn Thụ",
    city: "TP. Hồ Chí Minh",
    ward: "",
    capacity: 25000,
    eventsHosted: 0,
    type: "outdoor" as const,
    verified: true,
    isPublic: true,
  };
  const updatedVenue = { ...initialVenue, type: "hybrid" as const, isPublic: false };
  vi.mocked(venueApi.getAdminVenues)
    .mockResolvedValueOnce([initialVenue])
    .mockResolvedValueOnce([updatedVenue]);
  vi.mocked(venueApi.updateVenue).mockResolvedValueOnce(updatedVenue);

  render(<MemoryRouter><AdminVenuesManagement /></MemoryRouter>);
  await screen.findByText("Sân vận động Quân khu 7");

  fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa địa điểm" }));
  await screen.findByRole("heading", { name: "Chỉnh Sửa Địa Điểm" });

  fireEvent.click(screen.getByRole("button", { name: /Địa điểm công cộng/ }));
  fireEvent.pointerDown(await screen.findByRole("button", { name: /Địa điểm riêng \(BTC\)/ }));

  fireEvent.click(screen.getByRole("button", { name: /Ngoài trời \(Outdoor\)/ }));
  fireEvent.pointerDown(await screen.findByRole("button", { name: /Phức hợp \(Hybrid\)/ }));

  fireEvent.click(screen.getByRole("button", { name: "Cập Nhật" }));

  await waitFor(() => expect(venueApi.updateVenue).toHaveBeenCalledWith("2", expect.objectContaining({
    name: "Sân vận động Quân khu 7",
    type: "hybrid",
    isPublic: false,
    verified: true,
  })));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Chỉnh Sửa Địa Điểm" })).toBeNull());
});
