// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguage } from "@/i18n";
import { EventApproval } from "@/features/admin/EventApproval";
import type { AiRiskScoreResponse } from "@/types/ai";

const getApprovalEvents = vi.fn();
const getRiskBatch = vi.fn();
const xlsxMocks = vi.hoisted(() => ({
  book_new: vi.fn(() => ({ SheetNames: [], Sheets: {} })),
  aoa_to_sheet: vi.fn((rows: unknown[][]) => ({ rows })),
  book_append_sheet: vi.fn(),
  writeFile: vi.fn(),
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getApprovalEvents: (...args: unknown[]) => getApprovalEvents(...args),
  },
}));

vi.mock("@/services/aiApi", () => ({
  aiApi: {
    getRiskBatch: (...args: unknown[]) => getRiskBatch(...args),
  },
}));

vi.mock("xlsx", () => ({
  utils: {
    book_new: xlsxMocks.book_new,
    aoa_to_sheet: xlsxMocks.aoa_to_sheet,
    book_append_sheet: xlsxMocks.book_append_sheet,
  },
  writeFile: xlsxMocks.writeFile,
}));

function assess(score: number, level: "LOW" | "MEDIUM" | "HIGH", complete = true): AiRiskScoreResponse {
  return {
    event_id: "ev",
    ruleset_version: "1",
    assessed_at: "2026-12-01T10:00:00Z",
    risk_score: score,
    risk_level: level,
    complete,
    coverage: { rules: true, signals: { assessed: 6, total: 6, missing: [] }, ai: "ran" },
    reasons: [],
  };
}

function makeRawEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "ev-1",
    title: "Sự kiện mặc định",
    categoryName: "Nhạc sống",
    organizerName: "BTC Halo",
    locationName: "VPS Arena",
    startTime: "2026-12-20T19:00:00",
    endTime: "2026-12-20T22:00:00",
    submittedAt: "2026-12-01T10:15:00",
    minPrice: 199000,
    eventApprovalStatus: "PENDING",
    ...overrides,
  };
}

function renderApprovalList() {
  return render(
    <MemoryRouter>
      <EventApproval />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  vi.clearAllMocks();
  await setLanguage("vi");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EventApproval refactored list", () => {
  it("renders price missing vs exact zero vs numeric, keeps actual event photo without avatar or placeholder URLs", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({
        id: "ev-null",
        title: "Sự kiện chưa có giá",
        minPrice: null,
        posterImage: "https://cdn.example.com/poster-real.jpg",
        organizerLogo: "https://cdn.example.com/org-avatar.jpg",
      }),
      makeRawEvent({
        id: "ev-zero",
        title: "Sự kiện miễn phí",
        minPrice: 0,
        posterImage: "",
      }),
      makeRawEvent({
        id: "ev-bad",
        title: "Sự kiện giá lỗi",
        minPrice: "invalid",
        posterImage: "https://cdn.example.com/broken.jpg",
      }),
      makeRawEvent({
        id: "ev-paid",
        title: "Sự kiện có giá",
        minPrice: 250000,
      }),
    ]);
    getRiskBatch.mockResolvedValue({
      assessments: {
        "ev-null": assess(40, "MEDIUM"),
        "ev-zero": assess(30, "LOW"),
        "ev-bad": assess(20, "LOW"),
        "ev-paid": assess(10, "LOW"),
      },
      missing: [],
    });

    renderApprovalList();
    await waitFor(() =>
      expect(within(screen.getByTestId("risk-cell-ev-null")).getByTestId("risk-badge")).toBeInTheDocument(),
    );

    expect(within(screen.getByText("Sự kiện chưa có giá").closest("tr")!).getByText("Chưa cập nhật")).toBeInTheDocument();
    expect(within(screen.getByText("Sự kiện miễn phí").closest("tr")!).getByText("Miễn phí")).toBeInTheDocument();
    expect(within(screen.getByText("Sự kiện giá lỗi").closest("tr")!).getByText("Chưa cập nhật")).toBeInTheDocument();
    expect(within(screen.getByText("Sự kiện có giá").closest("tr")!).getByText("250.000 đ")).toBeInTheDocument();

    // Giữ ảnh thật của sự kiện, không hiện avatar BTC, không tự sinh ảnh Unsplash giả
    const imgs = document.querySelectorAll("table img");
    expect(imgs).toHaveLength(2);
    expect(document.querySelector('img[src="https://cdn.example.com/poster-real.jpg"]')).not.toBeNull();
    const brokenImg = document.querySelector('img[src="https://cdn.example.com/broken.jpg"]');
    expect(brokenImg).not.toBeNull();
    expect(document.querySelector('img[src*="org-avatar.jpg"]')).toBeNull();
    expect(document.querySelector('img[src*="unsplash.com"]')).toBeNull();

    // Khi ảnh thật lỗi thì chuyển về ô thay thế gọn gàng
    fireEvent.error(brokenImg!);
    expect(document.querySelectorAll("table img")).toHaveLength(1);
    expect(screen.getAllByTestId("event-thumbnail-fallback")).toHaveLength(3);
  });

  it("excludes DRAFT, shows all 5 state pills with global counts, purple update dot, and resets all state on Đặt lại", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "p1", title: "Pending 1", eventApprovalStatus: "PENDING", categoryName: "Thể thao", locationName: "Sân Mỹ Đình" }),
      makeRawEvent({ id: "p2", title: "Pending 2", eventApprovalStatus: "PENDING", categoryName: "Nhạc sống", locationName: "VPS Arena" }),
      makeRawEvent({ id: "u1", title: "Update 1", eventApprovalStatus: "UPDATE_PENDING", categoryName: "Lễ hội", locationName: "Đà Nẵng" }),
      makeRawEvent({ id: "a1", title: "Approved 1", eventApprovalStatus: "APPROVED", categoryName: "Nhạc sống", locationName: "VPS Arena" }),
      makeRawEvent({ id: "r1", title: "Rejected 1", eventApprovalStatus: "REJECTED", categoryName: "Khác", locationName: "Hà Nội" }),
      makeRawEvent({ id: "d1", title: "Draft Hidden", eventApprovalStatus: "DRAFT" }),
    ]);
    getRiskBatch.mockResolvedValue({
      assessments: { p1: assess(70, "HIGH"), p2: assess(15, "LOW") },
      missing: [],
    });

    renderApprovalList();
    await screen.findByText("Pending 1");
    expect(screen.getByText("Approved 1")).toBeInTheDocument();

    // DRAFT bị loại khỏi toàn bộ danh sách và bộ đếm
    expect(screen.queryByText("Draft Hidden")).toBeNull();

    const chipGroup = screen.getByRole("group", { name: "Lọc theo trạng thái duyệt" });
    const allChip = within(chipGroup).getByRole("button", { name: "Tất cả 5" });
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    const pendingChip = within(chipGroup).getByRole("button", { name: "Chờ duyệt mới 2" });
    expect(pendingChip).toHaveAttribute("aria-pressed", "false");
    const updateChip = within(chipGroup).getByRole("button", { name: "Cần xem xét cập nhật 1" });
    expect(updateChip.querySelector('[data-semantic-dot="update"]')).toBeInTheDocument();
    expect(within(chipGroup).getByRole("button", { name: "Đã duyệt 1" })).toBeInTheDocument();
    expect(within(chipGroup).getByRole("button", { name: "Bị từ chối 1" })).toBeInTheDocument();

    // Đổi bộ lọc, trạng thái, sắp xếp và số dòng/trang rồi bấm Đặt lại
    fireEvent.click(pendingChip);
    await waitFor(() => expect(screen.queryByText("Approved 1")).toBeNull());
    fireEvent.change(screen.getByRole("combobox", { name: "Lọc theo thể loại" }), { target: { value: "Nhạc sống" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Số bản ghi/trang" }), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Sự kiện & BTC" }));

    expect(screen.getByText("Danh sách yêu cầu kiểm duyệt (1)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));

    await waitFor(() => {
      expect(within(chipGroup).getByRole("button", { name: "Tất cả 5" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Số bản ghi/trang" }).value).toBe("5");
      expect(screen.getByText("Danh sách yêu cầu kiểm duyệt (5)")).toBeInTheDocument();
      expect(screen.getByText("Approved 1")).toBeInTheDocument();
    });
  });

  it("paginates 5 rows by default with STT offset, and sorts risk across all pages with missing always last", async () => {
    const items = [
      makeRawEvent({ id: "e1", title: "Event 01", minPrice: 100000 }),
      makeRawEvent({ id: "e2", title: "Event 02", minPrice: 200000 }),
      makeRawEvent({ id: "e3", title: "Event 03", minPrice: 300000 }),
      makeRawEvent({ id: "e4", title: "Event 04", minPrice: 400000 }),
      makeRawEvent({ id: "e5", title: "Event 05", minPrice: 500000 }),
      makeRawEvent({ id: "e6", title: "Event 06", minPrice: 600000 }),
      makeRawEvent({ id: "e7", title: "Event 07 (Unscored)", minPrice: null }),
    ];
    getApprovalEvents.mockResolvedValue(items);
    getRiskBatch.mockResolvedValue({
      assessments: {
        e1: assess(5, "LOW"),
        e2: assess(20, "LOW"),
        e3: assess(55, "MEDIUM"),
        e4: assess(65, "MEDIUM"),
        e5: assess(85, "HIGH"),
        e6: assess(95, "HIGH"),
      },
      missing: ["e7"],
    });

    renderApprovalList();
    await screen.findByText("Event 01");
    fireEvent.click(screen.getByRole("button", { name: /Chờ duyệt mới 7/ }));
    await screen.findByText("Event 06");

    // Trang 1 mặc định: 5 bản ghi, rủi ro cao nhất toàn bộ tập dữ liệu lên trước
    let rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(5);
    expect(within(rows[0]).getByText("1")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Event 06")).toBeInTheDocument();
    expect(within(rows[4]).getByText("Event 02")).toBeInTheDocument();

    // Sang trang 2: STT nối tiếp 6, 7 và hồ sơ chưa chấm ở cuối
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("6")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Event 01")).toBeInTheDocument();
    expect(within(rows[1]).getByText("7")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Event 07 (Unscored)")).toBeInTheDocument();

    // Đảo chiều sắp xếp rủi ro tăng dần: trang 1 bắt đầu từ Event 01 (điểm 5), và hồ sơ chưa chấm VẪN ở cuối trang 2
    fireEvent.click(screen.getByRole("button", { name: "Rủi ro" }));
    await waitFor(() => {
      const p1Rows = screen.getAllByRole("row").slice(1);
      expect(within(p1Rows[0]).getByText("Event 01")).toBeInTheDocument();
      expect(within(p1Rows[4]).getByText("Event 05")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Event 06")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Event 07 (Unscored)")).toBeInTheDocument();
  });

  it("preserves active filters on manual refresh and approval-events-updated event", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "p1", title: "Rock Night", eventApprovalStatus: "PENDING" }),
      makeRawEvent({ id: "a1", title: "Jazz Gala", eventApprovalStatus: "APPROVED" }),
      makeRawEvent({ id: "a2", title: "Pop Show", eventApprovalStatus: "APPROVED" }),
    ]);
    getRiskBatch.mockResolvedValue({ assessments: {}, missing: [] });

    renderApprovalList();
    await screen.findByText("Rock Night");

    const chipGroup = screen.getByRole("group", { name: "Lọc theo trạng thái duyệt" });
    fireEvent.click(within(chipGroup).getByRole("button", { name: "Đã duyệt 2" }));
    const search = screen.getByRole("searchbox", { name: "Tìm tên sự kiện, Ban tổ chức..." });
    fireEvent.change(search, { target: { value: "Jazz" } });
    fireEvent.keyDown(search, { key: "Enter" });

    await waitFor(() => expect(screen.getByText("Danh sách yêu cầu kiểm duyệt (1)")).toBeInTheDocument());

    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "p1", title: "Rock Night", eventApprovalStatus: "PENDING" }),
      makeRawEvent({ id: "a1", title: "Jazz Gala Updated", eventApprovalStatus: "APPROVED" }),
      makeRawEvent({ id: "a2", title: "Pop Show", eventApprovalStatus: "APPROVED" }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    await screen.findByText("Jazz Gala Updated");
    expect(screen.queryByText("Pop Show")).toBeNull();

    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "a1", title: "Jazz Gala Live", eventApprovalStatus: "APPROVED" }),
      makeRawEvent({ id: "a2", title: "Pop Show", eventApprovalStatus: "APPROVED" }),
    ]);
    act(() => {
      window.dispatchEvent(new Event("approval-events-updated"));
    });
    await screen.findByText("Jazz Gala Live");
    expect(screen.queryByText("Pop Show")).toBeNull();
  });

  it("exports all filtered & sorted rows across pages to .xlsx with formula sanitization and no internal IDs/URLs", async () => {
    const events = Array.from({ length: 7 }, (_, i) =>
      makeRawEvent({
        id: `secret-uuid-${i + 1}`,
        title: i === 0 ? "=SUM(A1:A2)" : `Show ${i + 1}`,
        organizerName: i === 1 ? "+MaliciousBTC" : `BTC ${i + 1}`,
        categoryName: "Âm nhạc",
        locationName: "Sài Gòn",
        minPrice: i === 0 ? 0 : i === 1 ? null : (i + 1) * 100000,
        submittedAt: `2026-12-0${i + 1}T08:00:00`,
        posterImage: `https://internal.cdn/secret-${i + 1}.png`,
        accountNumber: "999988887777",
      }),
    );
    getApprovalEvents.mockResolvedValue(events);
    getRiskBatch.mockResolvedValue({
      assessments: Object.fromEntries(events.map((e, i) => [e.id, assess(10 + i * 10, i >= 5 ? "HIGH" : "LOW")])),
      missing: [],
    });

    renderApprovalList();
    await screen.findByText("Show 7");

    // Chỉ 5 dòng hiển thị trên trang 1, nhưng xuất Excel phải xuất đủ cả 7 dòng đã lọc & sắp xếp
    expect(screen.getAllByRole("row").slice(1)).toHaveLength(5);

    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));

    await waitFor(() => expect(xlsxMocks.writeFile).toHaveBeenCalledTimes(1));
    expect(xlsxMocks.writeFile.mock.calls[0][1]).toBe("HaloTicket-Events-Approval.xlsx");

    const exportedAoa = xlsxMocks.aoa_to_sheet.mock.calls[0][0] as (string | number)[][];
    expect(exportedAoa).toHaveLength(8); // 1 header + 7 rows across both pages
    expect(exportedAoa[0]).toEqual([
      "STT",
      "Tên sự kiện",
      "Ban tổ chức",
      "Thể loại",
      "Địa điểm",
      "Thời gian diễn ra",
      "Thời điểm tạo hồ sơ",
      "Giá vé từ",
      "Điểm rủi ro",
      "Mức rủi ro",
      "Trạng thái duyệt",
    ]);

    const serialized = JSON.stringify(exportedAoa);
    expect(serialized).not.toContain("secret-uuid-");
    expect(serialized).not.toContain("internal.cdn");
    expect(serialized).not.toContain("999988887777");

    // Kiểm tra làm sạch công thức Excel và định dạng giá 0 vs thiếu
    const rowFormula = exportedAoa.find((r) => String(r[1]).includes("SUM(A1:A2)"));
    expect(rowFormula?.[1]).toBe("'=SUM(A1:A2)");
    expect(rowFormula?.[7]).toBe("Miễn phí");

    const rowMissingPrice = exportedAoa.find((r) => String(r[2]).includes("MaliciousBTC"));
    expect(rowMissingPrice?.[2]).toBe("'+MaliciousBTC");
    expect(rowMissingPrice?.[7]).toBe("Chưa cập nhật");
  });

  it("ignores stale risk batches, renders multiday/cross-year dates, loading skeleton, empty and error states, and EN i18n", async () => {
    let resolveFirstEvents!: (value: unknown[]) => void;
    getApprovalEvents.mockImplementationOnce(
      () => new Promise((resolve) => { resolveFirstEvents = resolve; }),
    );
    getRiskBatch.mockResolvedValue({ assessments: {}, missing: [] });

    renderApprovalList();
    expect(await screen.findAllByTestId("event-approval-skeleton")).toHaveLength(5);

    act(() => {
      resolveFirstEvents([]);
    });
    await screen.findByText("Chưa có yêu cầu kiểm duyệt sự kiện nào");

    // Chuyển sang test lỗi trực tiếp và thử lại
    cleanup();
    getApprovalEvents.mockRejectedValueOnce(new Error("500"));
    renderApprovalList();
    await screen.findByText("Không thể tải danh sách sự kiện từ hệ thống");

    // Thử lại thành công với sự kiện giao thừa khác năm và nhiều ngày cùng năm
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({
        id: "ny",
        title: "Countdown New Year",
        startTime: "2026-12-31T20:00:00",
        endTime: "2027-01-01T00:30:00",
        submittedAt: undefined,
        createdAt: undefined,
      }),
      makeRawEvent({
        id: "md",
        title: "Music Fest 3 Days",
        startTime: "2027-06-10T18:00:00",
        endTime: "2027-06-12T23:00:00",
      }),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await screen.findByText("Countdown New Year");
    expect(screen.getByText(/31\/12\/2026.*01\/01\/2027/)).toBeInTheDocument();
    expect(screen.getByText(/10\/06.*12\/06\/2027/)).toBeInTheDocument();
    expect(screen.getByText("Tạo lúc: Chưa rõ")).toBeInTheDocument();

    // Kiểm tra giao diện EN i18n
    await act(async () => {
      await setLanguage("en");
    });
    expect(screen.getByRole("heading", { name: "Event moderation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export Excel" })).toBeInTheDocument();
    expect(screen.getByText("Created at: Unknown")).toBeInTheDocument();

    // Kiểm tra bộ lọc ngày tạo hồ sơ + trạng thái rỗng sau lọc
    await act(async () => {
      await setLanguage("vi");
    });
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-12-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));

    await waitFor(() => {
      expect(screen.getByText("Music Fest 3 Days")).toBeInTheDocument();
      expect(screen.queryByText("Countdown New Year")).toBeNull();
    });

    const search = screen.getByRole("searchbox", { name: "Tìm tên sự kiện, Ban tổ chức..." });
    fireEvent.change(search, { target: { value: "Không tồn tại" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await screen.findByText("Không có yêu cầu kiểm duyệt nào phù hợp");
  });

  it("uses compact incomplete risk badges in the list and preserves the Excel labels", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "m-inc", title: "Medium Incomplete" }),
      makeRawEvent({ id: "h-inc", title: "High Incomplete" }),
      makeRawEvent({ id: "l-inc", title: "Low Incomplete" }),
      makeRawEvent({ id: "m-full", title: "Medium Complete" }),
    ]);
    getRiskBatch.mockResolvedValue({
      assessments: {
        "m-inc": assess(51, "MEDIUM", false),
        "h-inc": assess(82, "HIGH", false),
        "l-inc": {
          ...assess(10, "LOW", false),
          coverage: { rules: true, signals: { assessed: 6, total: 6, missing: [] }, ai: "skipped" },
        },
        "m-full": assess(55, "MEDIUM", true),
      },
      missing: [],
    });

    renderApprovalList();
    await waitFor(() =>
      expect(within(screen.getByTestId("risk-cell-m-inc")).getByTestId("risk-badge")).toBeInTheDocument(),
    );

    const medIncCell = screen.getByTestId("risk-cell-m-inc");
    expect(within(medIncCell).getByText("Trung bình")).toBeInTheDocument();
    expect(within(medIncCell).getByText("51")).toBeInTheDocument();
    expect(within(medIncCell).getByTestId("risk-incomplete-note")).toHaveTextContent("Chưa đủ lớp");

    const highIncCell = screen.getByTestId("risk-cell-h-inc");
    expect(within(highIncCell).getByText("Cao")).toBeInTheDocument();
    expect(within(highIncCell).getByText("82")).toBeInTheDocument();
    expect(within(highIncCell).getByTestId("risk-incomplete-note")).toHaveTextContent("Chưa đủ lớp");

    const lowIncCell = screen.getByTestId("risk-cell-l-inc");
    const lowBadge = within(lowIncCell).getByTestId("risk-badge");
    expect(lowBadge).toHaveTextContent("Thấp10");
    expect(lowBadge).toHaveClass("whitespace-nowrap");
    expect(lowBadge.title).toContain("Chưa chạy AI");
    expect(within(lowIncCell).getByTestId("risk-incomplete-note")).toHaveTextContent("Chưa đủ lớp");
    expect(within(lowIncCell).queryByTestId("risk-ai-chip")).toBeNull();

    // Đủ lớp thì không hiện ghi chú chưa đủ lớp
    const medFullCell = screen.getByTestId("risk-cell-m-full");
    expect(within(medFullCell).getByText("Trung bình")).toBeInTheDocument();
    expect(within(medFullCell).queryByTestId("risk-incomplete-note")).toBeNull();

    // Kiểm tra nhãn tiếng Anh
    await act(async () => {
      await setLanguage("en");
    });
    expect(within(screen.getByTestId("risk-cell-m-inc")).getByTestId("risk-incomplete-note")).toHaveTextContent("Incomplete");

    // Kiểm tra xuất Excel ở tiếng Việt có phân biệt mức rủi ro chưa đủ lớp
    await act(async () => {
      await setLanguage("vi");
    });
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(xlsxMocks.aoa_to_sheet).toHaveBeenCalledTimes(1));

    const exportedAoa = xlsxMocks.aoa_to_sheet.mock.calls[0][0] as (string | number)[][];
    const rowByTitle = (name: string) => exportedAoa.find((r) => r[1] === name);
    expect(rowByTitle("High Incomplete")?.[9]).toBe("Cao (chưa đủ lớp)");
    expect(rowByTitle("Medium Complete")?.[9]).toBe("Trung bình");
    expect(rowByTitle("Medium Incomplete")?.[9]).toBe("Trung bình (chưa đủ lớp)");
    expect(rowByTitle("Low Incomplete")?.[9]).toBe("Thấp (chưa đủ lớp)");
  });

  it("preserves matching rows during in-flight risk refresh when a risk filter is active", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "r-high", title: "High Risk Event" }),
      makeRawEvent({ id: "r-low", title: "Low Risk Event" }),
    ]);
    getRiskBatch.mockResolvedValueOnce({
      assessments: {
        "r-high": assess(85, "HIGH"),
        "r-low": assess(12, "LOW"),
      },
      missing: [],
    });

    renderApprovalList();
    await waitFor(() =>
      expect(within(screen.getByTestId("risk-cell-r-high")).getByTestId("risk-badge")).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Lọc theo rủi ro" }), { target: { value: "HIGH" } });
    await waitFor(() => {
      expect(screen.getByText("High Risk Event")).toBeInTheDocument();
      expect(screen.queryByText("Low Risk Event")).toBeNull();
    });

    let resolveRefreshRisk!: (value: { assessments: Record<string, AiRiskScoreResponse>; missing: string[] }) => void;
    getRiskBatch.mockImplementationOnce(
      () => new Promise((resolve) => { resolveRefreshRisk = resolve; }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));

    // Trong lúc đang tải lại điểm rủi ro, dòng High Risk vẫn giữ nguyên (không bị rỗng bảng)
    await waitFor(() => expect(getRiskBatch).toHaveBeenCalledTimes(2));
    expect(screen.getByText("High Risk Event")).toBeInTheDocument();
    expect(screen.queryByText("Không có yêu cầu kiểm duyệt nào phù hợp")).toBeNull();

    // Khi lô điểm mới trả về, bảng cập nhật theo kết quả mới
    act(() => {
      resolveRefreshRisk({
        assessments: {
          "r-high": assess(88, "HIGH"),
          "r-low": assess(92, "HIGH"),
        },
        missing: [],
      });
    });

    await screen.findByText("Low Risk Event");
    expect(within(screen.getByTestId("risk-cell-r-low")).getByText("92")).toBeInTheDocument();
  });

  it("distinguishes a pending risk read from an event with no assessment", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "ev-pending", title: "Pending Assessment" }),
      makeRawEvent({ id: "ev-missing", title: "Missing Assessment" }),
    ]);

    let resolveBatch!: (value: { assessments: Record<string, AiRiskScoreResponse>; missing: string[] }) => void;
    getRiskBatch.mockImplementationOnce(
      () => new Promise((resolve) => { resolveBatch = resolve; }),
    );

    renderApprovalList();
    const pendingCell = await screen.findByTestId("risk-cell-ev-pending");
    await waitFor(() => expect(getRiskBatch).toHaveBeenCalled());
    const missingCell = screen.getByTestId("risk-cell-ev-missing");

    expect(within(pendingCell).getByText("Đang tải")).toBeInTheDocument();
    expect(within(missingCell).getByText("Đang tải")).toBeInTheDocument();
    expect(screen.queryByText("Đang chấm...")).toBeNull();
    expect(within(pendingCell).queryByTestId("risk-incomplete-note")).toBeNull();
    expect(within(missingCell).queryByTestId("risk-incomplete-note")).toBeNull();

    act(() => {
      resolveBatch({
        assessments: { "ev-pending": assess(72, "HIGH", false) },
        missing: ["ev-missing"],
      });
    });

    await waitFor(() =>
      expect(within(screen.getByTestId("risk-cell-ev-pending")).getByTestId("risk-badge")).toHaveTextContent("Cao72"),
    );
    expect(within(screen.getByTestId("risk-cell-ev-pending")).getByTestId("risk-incomplete-note")).toHaveTextContent("Chưa đủ lớp");
    expect(within(screen.getByTestId("risk-cell-ev-missing")).getByText("Chưa chấm")).toBeInTheDocument();
    expect(within(screen.getByTestId("risk-cell-ev-missing")).queryByTestId("risk-incomplete-note")).toBeNull();
  });

  it("renders compact pagination (1 2 … last, middle neighbors capped at 5, clickable last) and omits ellipsis for <= 5 pages", async () => {
    const sevenPageEvents = Array.from({ length: 35 }, (_, i) =>
      makeRawEvent({ id: `ev-${i + 1}`, title: `Event ${i + 1}` }),
    );
    getApprovalEvents.mockResolvedValue(sevenPageEvents);
    getRiskBatch.mockResolvedValue({ assessments: {}, missing: [] });

    renderApprovalList();
    await screen.findByText("Event 1");

    const getPageButtonNames = () =>
      screen
        .getAllByRole("button")
        .filter((btn) => /^\d+$/.test(btn.textContent?.trim() ?? ""))
        .map((btn) => btn.textContent?.trim());

    // 7 trang (35/5): mặc định trang 1 hiện đúng 1 2 … 7
    expect(getPageButtonNames()).toEqual(["1", "2", "7"]);
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByText("…")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "3" })).toBeNull();

    // Chuyển sang trang 2 -> 1 2 3 … 7
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "page");
    expect(getPageButtonNames()).toEqual(["1", "2", "3", "7"]);
    expect(screen.getAllByText("…")).toHaveLength(1);

    // Chuyển sang trang 3 -> 1 2 3 4 … 7
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-current", "page");
    expect(getPageButtonNames()).toEqual(["1", "2", "3", "4", "7"]);
    expect(screen.getAllByText("…")).toHaveLength(1);

    // Trang giữa (4): hiện đủ các trang lân cận 1 … 3 4 5 … 7, dấu … không phải nút bấm
    fireEvent.click(screen.getByRole("button", { name: "4" }));
    expect(screen.getByRole("button", { name: "4" })).toHaveAttribute("aria-current", "page");
    expect(getPageButtonNames()).toEqual(["1", "3", "4", "5", "7"]);
    const ellipses = screen.getAllByText("…");
    expect(ellipses).toHaveLength(2);
    for (const el of ellipses) {
      expect(el.tagName).toBe("SPAN");
      expect(el).toHaveAttribute("aria-hidden", "true");
    }

    // Chuyển sang trang 5 -> 1 … 4 5 6 7
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(screen.getByRole("button", { name: "5" })).toHaveAttribute("aria-current", "page");
    expect(getPageButtonNames()).toEqual(["1", "4", "5", "6", "7"]);
    expect(screen.getAllByText("…")).toHaveLength(1);

    // Bấm trang cuối (7): hiện 1 … 6 7 và vô hiệu nút Trang sau
    fireEvent.click(screen.getByRole("button", { name: "7" }));
    expect(screen.getByRole("button", { name: "7" })).toHaveAttribute("aria-current", "page");
    expect(getPageButtonNames()).toEqual(["1", "6", "7"]);
    expect(screen.getByRole("button", { name: "Trang sau" })).toBeDisabled();

    // Quay về trang 1: hiện 1 2 … 7 và vô hiệu nút Trang trước
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    expect(getPageButtonNames()).toEqual(["1", "2", "7"]);
    expect(screen.getByRole("button", { name: "Trang trước" })).toBeDisabled();

    // Nhiều trang (60 bản ghi = 12 trang): vẫn giới hạn tối đa 5 nút số ở trang giữa
    cleanup();
    const twelvePageEvents = Array.from({ length: 60 }, (_, i) =>
      makeRawEvent({ id: `many-${i + 1}`, title: `Many Event ${i + 1}` }),
    );
    getApprovalEvents.mockResolvedValue(twelvePageEvents);
    renderApprovalList();
    await screen.findByText("Many Event 1");
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    fireEvent.click(screen.getByRole("button", { name: "4" }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(getPageButtonNames()).toEqual(["1", "4", "5", "6", "12"]);
    expect(getPageButtonNames().length).toBeLessThanOrEqual(5);
    expect(screen.getAllByText("…")).toHaveLength(2);

    // Ít trang (25 bản ghi = 5 trang): hiện đủ 1 2 3 4 5 không có dấu …
    cleanup();
    const fewEvents = Array.from({ length: 25 }, (_, i) =>
      makeRawEvent({ id: `few-${i + 1}`, title: `Few Event ${i + 1}` }),
    );
    getApprovalEvents.mockResolvedValue(fewEvents);
    renderApprovalList();
    await screen.findByText("Few Event 1");
    expect(getPageButtonNames()).toEqual(["1", "2", "3", "4", "5"]);
    expect(screen.queryByText("…")).toBeNull();
  });

  it("wires Blog column resize handles with pointer, keyboard, double-click reset, min-widths, and no sort on drag", async () => {
    getApprovalEvents.mockResolvedValue([makeRawEvent({ id: "ev-1", title: "Sự kiện Co Giãn" })]);
    getRiskBatch.mockResolvedValue({ assessments: { "ev-1": assess(60, "MEDIUM") }, missing: [] });

    renderApprovalList();
    await screen.findByText("Sự kiện Co Giãn");

    const table = screen.getByRole("table");
    const separators = within(table).getAllByRole("separator");
    expect(separators).toHaveLength(7);

    const titleHeader = screen.getByRole("columnheader", { name: "Sự kiện & BTC" });
    expect(titleHeader).toHaveAttribute("aria-sort", "none");

    // Kéo thả cột có nút sắp xếp không được kích hoạt sort
    fireEvent.pointerDown(separators[1], { clientX: 200 });
    fireEvent.pointerMove(window, { clientX: 260 });
    fireEvent.pointerUp(window);
    expect(table).toHaveClass("blog-management-table-resizable");
    expect(titleHeader).toHaveAttribute("aria-sort", "none");

    const colWidths = () =>
      Array.from(table.querySelectorAll("colgroup col")).map((col) =>
        Number.parseFloat((col as HTMLElement).style.width || "0"),
      );
    expect(colWidths()[1]).toBe(236);

    // Phím mũi tên điều chỉnh độ rộng và tôn trọng độ rộng tối thiểu (Rủi ro >= 124, Thao tác >= 136)
    fireEvent.keyDown(separators[5], { key: "ArrowRight" });
    expect(colWidths()[5]).toBe(140);
    fireEvent.keyDown(separators[5], { key: "ArrowLeft" });
    expect(colWidths()[5]).toBe(124);
    expect(colWidths()[6]).toBe(152);
    fireEvent.keyDown(separators[5], { key: "ArrowLeft" });
    expect(colWidths()[5]).toBe(124);

    fireEvent.keyDown(separators[6], { key: "ArrowRight" });
    expect(colWidths()[6]).toBe(168);
    expect(colWidths()[7]).toBeGreaterThanOrEqual(136);
    expect(screen.getByRole("columnheader", { name: "Rủi ro" })).toHaveAttribute("aria-sort", "none");

    // Nhấn đúp để đặt lại độ rộng mặc định
    fireEvent.doubleClick(separators[1]);
    expect(table).not.toHaveClass("blog-management-table-resizable");
    expect(table.style.width).toBe("");
    expect(table.querySelector("colgroup col.event-approval-col-index")).toBeInTheDocument();

    // Khi cỡ chữ gốc lớn (ví dụ 20px -> 8.5rem = 170px), cột Thao tác tôn trọng min-width tính toán của header
    const actionHeader = screen.getByRole("columnheader", { name: "Thao tác" });
    actionHeader.style.minWidth = "170px";
    fireEvent.keyDown(separators[6], { key: "ArrowRight" });
    expect(colWidths()[7]).toBeGreaterThanOrEqual(170);
  });

  it("separates 'Chưa chấm' (unscored/pending) from scored 'Chưa đủ lớp' (incomplete) and treats score 0 as valid", async () => {
    getApprovalEvents.mockResolvedValue([
      makeRawEvent({ id: "ev-zero-complete", title: "Zero Complete" }),
      makeRawEvent({ id: "ev-zero-incomplete", title: "Zero Incomplete" }),
      makeRawEvent({ id: "ev-high-incomplete", title: "High Incomplete" }),
      makeRawEvent({ id: "ev-unscored", title: "Unscored Event" }),
    ]);

    let resolveBatch!: (value: { assessments: Record<string, AiRiskScoreResponse>; missing: string[] }) => void;
    getRiskBatch.mockImplementation(
      () => new Promise((resolve) => { resolveBatch = resolve; }),
    );

    renderApprovalList();
    await screen.findByText("Zero Complete");
    await waitFor(() => expect(getRiskBatch).toHaveBeenCalled());

    const riskSelect = screen.getByRole("combobox", { name: "Lọc theo rủi ro" });
    expect(within(riskSelect).getByRole("option", { name: "Chưa đủ lớp" })).toHaveValue("incomplete");
    expect(within(riskSelect).getByRole("option", { name: "Chưa chấm" })).toHaveValue("unscored");

    // Khi lô điểm chưa trả về: tất cả đều thuộc "Chưa chấm", không cái nào thuộc "Chưa đủ lớp"
    fireEvent.change(riskSelect, { target: { value: "unscored" } });
    expect(screen.getByText("Zero Complete")).toBeInTheDocument();
    expect(screen.getByText("Unscored Event")).toBeInTheDocument();

    fireEvent.change(riskSelect, { target: { value: "incomplete" } });
    expect(screen.getByText("Không có yêu cầu kiểm duyệt nào phù hợp")).toBeInTheDocument();

    // Khi lô điểm trả về: điểm 0 vẫn là đã chấm; "incomplete" và "unscored" tách bạch
    act(() => {
      resolveBatch({
        assessments: {
          "ev-zero-complete": assess(0, "LOW", true),
          "ev-zero-incomplete": assess(0, "LOW", false),
          "ev-high-incomplete": assess(80, "HIGH", false),
        },
        missing: ["ev-unscored"],
      });
    });

    await screen.findByText("Zero Incomplete");
    expect(screen.getByText("High Incomplete")).toBeInTheDocument();
    expect(screen.queryByText("Unscored Event")).toBeNull();
    expect(screen.queryByText("Zero Complete")).toBeNull();

    // Chọn "Chưa chấm": chỉ hiện hồ sơ thiếu assessment
    fireEvent.change(riskSelect, { target: { value: "unscored" } });
    expect(screen.getByText("Unscored Event")).toBeInTheDocument();
    expect(screen.queryByText("Zero Complete")).toBeNull();
    expect(screen.queryByText("Zero Incomplete")).toBeNull();
    expect(screen.queryByText("High Incomplete")).toBeNull();

    // Chọn "Rủi ro thấp": điểm 0 vẫn hợp lệ cho cả đủ lớp và chưa đủ lớp
    fireEvent.change(riskSelect, { target: { value: "LOW" } });
    expect(screen.getByText("Zero Complete")).toBeInTheDocument();
    expect(screen.getByText("Zero Incomplete")).toBeInTheDocument();
    expect(within(screen.getByTestId("risk-cell-ev-zero-complete")).getByTestId("risk-badge")).toHaveTextContent("Thấp0");
    expect(within(screen.getByTestId("risk-cell-ev-zero-complete")).queryByTestId("risk-incomplete-note")).toBeNull();
    expect(within(screen.getByTestId("risk-cell-ev-zero-incomplete")).getByTestId("risk-badge")).toHaveTextContent("Thấp0");
    expect(within(screen.getByTestId("risk-cell-ev-zero-incomplete")).getByTestId("risk-incomplete-note")).toHaveTextContent("Chưa đủ lớp");

    // Kiểm tra nhãn tiếng Anh
    await act(async () => {
      await setLanguage("en");
    });
    const enRiskSelect = screen.getByRole("combobox", { name: "Filter by risk" });
    expect(within(enRiskSelect).getByRole("option", { name: "Incomplete" })).toHaveValue("incomplete");
    expect(within(enRiskSelect).getByRole("option", { name: "Not scored" })).toHaveValue("unscored");
  });
});
