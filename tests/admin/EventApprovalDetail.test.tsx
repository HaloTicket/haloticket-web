// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";

const getApprovalEvents = vi.fn();
const approveEvent = vi.fn();
const rejectEvent = vi.fn();
const revertApproval = vi.fn();
const analyzeRiskScore = vi.fn();
const recordRiskDecision = vi.fn();
const getSeatLayoutByEventId = vi.fn();

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getApprovalEvents: (...a: unknown[]) => getApprovalEvents(...a),
    approveEvent: (...a: unknown[]) => approveEvent(...a),
    rejectEvent: (...a: unknown[]) => rejectEvent(...a),
    revertApproval: (...a: unknown[]) => revertApproval(...a),
  },
}));
vi.mock("@/services/aiApi", () => ({
  aiApi: {
    analyzeRiskScore: (...a: unknown[]) => analyzeRiskScore(...a),
    recordRiskDecision: (...a: unknown[]) => recordRiskDecision(...a),
  },
}));
vi.mock("@/services/ticketApi", () => ({
  ticketApi: {
    getSeatLayoutByEventId: (...a: unknown[]) => getSeatLayoutByEventId(...a),
  },
}));
vi.mock("@/features/organizer/event-manage/components/seating/SeatCanvas", () => ({
  SeatCanvas: () => <div data-testid="mock-seat-canvas">SeatCanvas</div>,
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import i18n from "@/i18n";
import { EventApprovalDetail } from "@/features/admin/events/EventApprovalDetail";

function renderDetail(path = "/admin/events-approval/ev1") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/events-approval" element={<div data-testid="approval-list">List</div>} />
        <Route path="/admin/events-approval/:eventId" element={<EventApprovalDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

const baseEvent = {
  id: "ev1",
  title: "Concert Mùa Đông",
  categoryName: "Âm nhạc",
  organizerName: "Riot Games · LCP",
  organizerApplicantId: "123e4567-e89b-12d3-a456-426614174000",
  locationName: "Nhà thi đấu Phú Thọ",
  address: "219 Lý Thường Kiệt, TP.HCM",
  startTime: "2026-12-20T18:00:00Z",
  endTime: "2026-12-20T22:00:00Z",
  submittedAt: "2026-12-10T10:00:00Z",
  minPrice: 250000,
  bannerUrl: "https://cdn.example.com/banner.jpg",
  description: "Chương trình âm nhạc đặc sắc với nhiều khách mời.",
  eventApprovalStatus: "PENDING",
  showtimes: [
    {
      id: "st1",
      name: "Suất 1",
      startTime: "2026-12-20T18:00:00Z",
      endTime: "2026-12-20T20:00:00Z",
      saleStartTime: "2025-01-01T00:00:00Z",
      saleEndTime: "2028-12-20T17:00:00Z",
    },
    {
      id: "st2",
      name: "Suất 2",
      startTime: "2026-12-21T18:00:00Z",
      endTime: "2026-12-21T20:00:00Z",
      saleStartTime: "2028-01-01T00:00:00Z",
      saleEndTime: "2028-12-21T17:00:00Z",
    },
  ],
  tickets: [
    { id: "tk1", showtimeId: "st1", name: "VIP", price: 500000, initialQuantity: 100, remainingQuantity: 80, status: "ACTIVE" },
    { id: "tk2", showtimeId: "st2", name: "Standard", price: 250000, initialQuantity: 300, remainingQuantity: 300, status: "SOLD_OUT" },
    { id: "tk3", name: "Vé chung toàn sự kiện", price: 150000, initialQuantity: 50, remainingQuantity: 50, status: "ACTIVE" },
  ],
  moderationHistory: [],
};

const richAssessment = {
  risk_score: 35,
  risk_level: "MEDIUM",
  complete: false,
  stored: true,
  assessed_at: "2026-12-10T10:05:00Z",
  ruleset_version: "2.1",
  coverage: {
    rules: true,
    signals: { assessed: 6, total: 7, missing: ["UNAVAILABLE:near_duplicate"] },
    ai: "ran",
  },
  reason_items: [
    {
      layer: "RULE",
      code: "overpromise",
      severity: "MEDIUM",
      weight: 15,
      message: "Cam kết quá mức trong mô tả.",
      evidence: [{ field: "description", text: "khách mời" }],
    },
    {
      layer: "AI",
      code: "SOCIAL_CONTACT",
      severity: "MEDIUM",
      weight: 20,
      message: "Kêu gọi liên hệ qua kênh ngoài.",
      evidence: [],
    },
    {
      layer: "SIGNAL",
      code: "UNAVAILABLE:near_duplicate",
      status: "not_assessed",
      weight: 0,
      message: "Không kiểm tra được.",
      evidence: [],
    },
  ],
  evaluated_checks: [
    { code: "prohibited_goods", layer: "RULE", status: "assessed", weight: 0, message: "Không có hàng cấm" },
    { code: "organizer_ekyc", layer: "SIGNAL", status: "assessed", weight: 0, message: "Đã xác minh eKYC" },
  ],
};

beforeEach(() => {
  localStorage.clear();
  getApprovalEvents.mockReset().mockResolvedValue([baseEvent]);
  approveEvent.mockReset().mockResolvedValue({});
  rejectEvent.mockReset().mockResolvedValue({});
  revertApproval.mockReset().mockResolvedValue({});
  analyzeRiskScore.mockReset().mockResolvedValue(richAssessment);
  recordRiskDecision.mockReset().mockResolvedValue(true);
  getSeatLayoutByEventId.mockReset().mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await i18n.changeLanguage("vi");
});

describe("EventApprovalDetail", () => {
  it("hides speculative version/compare controls, labels creation time factually, and avoids organizer duplication in Người gửi", async () => {
    renderDetail();
    await screen.findByRole("heading", { name: "Chi tiết yêu cầu kiểm duyệt", level: 1 });

    expect(screen.queryByRole("button", { name: "So sánh phiên bản" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xem phiên bản đã duyệt" })).toBeNull();
    expect(screen.queryByText("Phiên bản")).toBeNull();
    expect(screen.queryByText(/Gửi lúc:/)).toBeNull();
    expect(screen.getByText(/Tạo lúc:/)).toBeInTheDocument();
    expect(screen.getByText("Thời điểm tạo sự kiện")).toBeInTheDocument();
    expect(screen.queryByText(/123e4567-e89b-12d3-a456-426614174000/)).toBeNull();

    const submitterDt = screen.getByText("Người gửi");
    expect(submitterDt.parentElement).toHaveTextContent("Chưa có thông tin");
    expect(submitterDt.parentElement).not.toHaveTextContent("Riot Games");

    const banner = screen.getByRole("img", { name: "Concert Mùa Đông" });
    expect(banner.getAttribute("src")).toBe("https://cdn.example.com/banner.jpg");
    expect(banner.className).toContain("aspect-[3.8/1]");
  });

  it("identifies handled UPDATE_PENDING approvals as updates and labels APPROVED from UPDATE_PENDING as Phê duyệt cập nhật", async () => {
    getApprovalEvents.mockResolvedValue([
      {
        ...baseEvent,
        eventApprovalStatus: "APPROVED",
        submittedByName: "TRẦN CÔNG MINH",
        moderationHistory: [
          { action: "APPROVED", fromStatus: "UPDATE_PENDING", actor: "123e4567-e89b-12d3-a456-426614174000", decidedAt: "2026-12-11T09:00:00Z" },
        ],
      },
    ]);

    renderDetail();
    await screen.findByText("TRẦN CÔNG MINH");
    expect(screen.getByText("Loại yêu cầu").parentElement).toHaveTextContent("Bản chỉnh sửa");
    expect(screen.getByText("Phê duyệt cập nhật")).toBeInTheDocument();
    expect(screen.queryByText("Hiện tại")).toBeNull();
  });

  it("associates tickets strictly by showtimeId, translates ticket statuses, and avoids cross-showtime duplication", async () => {
    renderDetail();
    await screen.findByText("Suất 1");

    const st1Button = screen.getByRole("button", { name: /Suất 1/ });
    const st2Button = screen.getByRole("button", { name: /Suất 2/ });
    expect(st1Button).toHaveAttribute("aria-expanded", "false");
    expect(st2Button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("VIP")).toBeNull();
    expect(screen.queryByText("Standard")).toBeNull();

    expect(screen.getByText("Hạng vé chung sự kiện")).toBeInTheDocument();
    expect(screen.getAllByText("Vé chung toàn sự kiện")).toHaveLength(1);
    expect(screen.getByText("Đang hoạt động")).toBeInTheDocument();
    expect(screen.queryByText("ACTIVE")).toBeNull();

    fireEvent.click(st1Button);
    expect(st1Button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.queryByText("Standard")).toBeNull();

    fireEvent.click(st2Button);
    expect(screen.getByText("Standard")).toBeInTheDocument();
    expect(screen.getAllByText("VIP")).toHaveLength(1);
    expect(screen.getAllByText("Standard")).toHaveLength(1);
    expect(screen.getByText("Hết vé")).toBeInTheDocument();
    expect(screen.queryByText("SOLD_OUT")).toBeNull();
  });

  it("renders SeatMap collapsed with reserved/free summary, handles empty DRAFT vs fetch failure strictly, and opens modal", async () => {
    getSeatLayoutByEventId.mockRejectedValueOnce(new Error("Network error"));
    renderDetail();
    const errBtn = await screen.findByRole("button", { name: /Sơ đồ chỗ ngồi \(SeatMap\)/ });
    expect(errBtn).toHaveAttribute("aria-expanded", "false");
    await screen.findByText("Không tải được");
    expect(screen.queryByText("Vé tự do")).toBeNull();

    fireEvent.click(errBtn);
    await screen.findByText("Không tải được sơ đồ chỗ ngồi. Vui lòng thử lại.");
    getSeatLayoutByEventId.mockResolvedValueOnce({ status: "DRAFT", zones: [] });
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByText("Vé tự do");

    cleanup();
    getSeatLayoutByEventId.mockResolvedValue({
      zones: [{ id: "z1", name: "Khu A", capacity: 3 }],
      draftJson: JSON.stringify({
        stages: [],
        structures: [],
        zones: { z1: { id: "z1", name: "Khu A", color: "#3b82f6", capacity: 3 } },
        seats: [
          { id: "s1", row: "A", number: 1, x: 10, y: 10, zoneId: "z1", status: "available" },
          { id: "s2", row: "A", number: 2, x: 30, y: 10, zoneId: "z1", status: "available" },
          { id: "s3", row: "A", number: 3, x: 50, y: 10, zoneId: "z1", status: "reserved" },
        ],
      }),
    });

    renderDetail();
    const seatBtn = await screen.findByRole("button", { name: /Sơ đồ chỗ ngồi \(SeatMap\)/ });
    expect(seatBtn).toHaveAttribute("aria-expanded", "false");
    await screen.findByText("Còn trống 2 · Đã giữ 1");

    fireEvent.click(seatBtn);
    fireEvent.click(screen.getByRole("button", { name: "Xem Sơ đồ ghế" }));
    expect(await screen.findByTestId("mock-seat-canvas")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Đóng" })[0]);
    expect(screen.queryByTestId("mock-seat-canvas")).toBeNull();
  });

  it("uses strict venue equality without substring false positives and avoids clear when same-venue schedule is incomplete", async () => {
    getApprovalEvents.mockResolvedValue([
      baseEvent,
      {
        ...baseEvent,
        id: "ev-different-address",
        title: "Sự kiện địa chỉ khác",
        locationName: "Nhà thi đấu",
        address: "123 Nguyễn Trãi, Hà Nội",
        startTime: "2026-12-20T19:00:00Z",
        endTime: "2026-12-20T21:00:00Z",
        showtimes: [],
      },
    ]);

    renderDetail();
    await screen.findByText("Không phát hiện trùng lịch tại địa điểm này");

    cleanup();
    getApprovalEvents.mockResolvedValue([
      baseEvent,
      {
        ...baseEvent,
        id: "ev-incomplete-same-venue",
        title: "Sự kiện thiếu giờ cùng địa điểm",
        startTime: undefined,
        endTime: undefined,
        showtimes: [],
      },
    ]);
    renderDetail();
    await screen.findByText("Chưa đủ dữ liệu kiểm tra trùng lịch");
    expect(screen.getByText(/có sự kiện khác cùng địa điểm chưa đầy đủ thời gian/)).toBeInTheDocument();

    cleanup();
    getApprovalEvents.mockResolvedValue([
      baseEvent,
      {
        ...baseEvent,
        id: "ev-conflict",
        title: "Lễ hội Âm nhạc Khác",
        startTime: "2026-12-20T19:00:00Z",
        endTime: "2026-12-20T23:00:00Z",
        showtimes: [],
      },
    ]);

    renderDetail();
    await screen.findByText("Phát hiện trùng lịch tại địa điểm này!");
    expect(screen.getByText(/Lễ hội Âm nhạc Khác/)).toBeInTheDocument();
  });

  it("renders SesiScan breakdown with units, coverage-derived clean layers, concise AI when normal, AI warnings on issues, and legacy fallback", async () => {
    renderDetail();
    await screen.findByText("35/100");
    expect(screen.queryByText("Phân tích AI")).toBeNull();
    expect(screen.queryByText("Đã chạy")).toBeNull();
    expect(screen.getByText("Cam kết quá mức hoặc thiếu căn cứ").closest("summary")?.textContent).toContain("+15 điểm");
    expect(screen.getByText("Cam kết quá mức trong mô tả.")).toBeInTheDocument();
    expect(screen.getByText("Kêu gọi giao dịch qua kênh cá nhân").closest("li")?.textContent).toContain("+20 điểm");
    expect(screen.getByText("Kêu gọi liên hệ qua kênh ngoài.")).toBeInTheDocument();
    expect(screen.getByText("Kêu gọi giao dịch qua kênh cá nhân").closest("summary")).toBeNull();
    expect(screen.queryByText("Hàng hóa hoặc dịch vụ bị cấm")).toBeNull();
    expect(screen.getByText(/trùng lặp nội dung/)).toBeInTheDocument();
    expect(screen.getByText(/Bộ luật v2\.1/)).toBeInTheDocument();

    const mark = screen.getByTestId("event-description").querySelector("mark");
    expect(mark?.textContent).toBe("khách mời");

    await i18n.changeLanguage("en");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Moderation request details", level: 1 })).toBeInTheDocument();
      expect(screen.getByText("Exaggerated or unverified claims").closest("summary")?.textContent).toContain("+15 pts");
      expect(screen.getByText("Off-platform contact solicitation").closest("li")?.textContent).toContain("+20 pts");
      expect(screen.queryByText("Prohibited goods or services")).toBeNull();
      expect(screen.queryByText("Ran")).toBeNull();
    });

    cleanup();
    await i18n.changeLanguage("vi");
    analyzeRiskScore.mockResolvedValueOnce({
      risk_score: 0,
      risk_level: "LOW",
      complete: true,
      stored: true,
      assessed_at: "2026-12-02T20:16:00Z",
      ruleset_version: "5",
      reason_items: [],
      evaluated_checks: [
        { code: "prohibited_goods", layer: "RULE", status: "assessed", weight: 0, message: "Không có hàng cấm" },
        { code: "price_outlier", layer: "SIGNAL", status: "assessed", weight: 0, message: "Giá vé bình thường" },
      ],
      coverage: { rules: true, signals: { assessed: 6, total: 6, missing: [] }, ai: "ran" },
    });
    renderDetail();
    await screen.findByText("Luật kiểm duyệt");
    expect(screen.queryByText(/Kết quả cũ chưa có chi tiết từng tiêu chí/)).toBeNull();
    expect(screen.queryByText("Phân tích AI")).toBeNull();
    expect(screen.queryByText("Đã chạy")).toBeNull();
    expect(screen.queryByText("Hàng hóa hoặc dịch vụ bị cấm")).toBeNull();
    expect(screen.queryByText("Mức giá vé bất thường")).toBeNull();
    expect(screen.getByText("Luật kiểm duyệt").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Tín hiệu dữ liệu (6/6)").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Phân tích ngữ nghĩa (AI)").closest("li")?.textContent).toContain("+0 điểm");

    const detailsToggle = screen.getByRole("button", { name: "Chi tiết phân tích" });
    expect(detailsToggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(detailsToggle);
    expect(detailsToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Luật kiểm duyệt")).not.toBeVisible();

    cleanup();
    analyzeRiskScore.mockResolvedValueOnce({
      risk_score: 0,
      risk_level: "LOW",
      complete: false,
      ruleset_version: "5",
      reason_items: [],
      coverage: {
        rules: true,
        signals: { assessed: 6, total: 6, missing: [] },
        ai: "failed",
      },
    });
    renderDetail();
    await screen.findByText("Kết quả phân tích AI");
    expect(screen.getByText("Phân tích AI gặp lỗi nên chưa hoàn tất.")).toBeInTheDocument();
    expect(screen.getByText("Luật kiểm duyệt").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.queryByText("Phân tích ngữ nghĩa (AI)")).toBeNull();

    cleanup();
    analyzeRiskScore.mockResolvedValueOnce({
      risk_score: 0,
      risk_level: "LOW",
      complete: true,
      ruleset_version: "5",
      reason_items: [],
      coverage: {
        rules: true,
        signals: { assessed: 6, total: 6, missing: [] },
        ai: "ran",
        ai_meta: { text_truncated: true },
      },
    });
    renderDetail();
    await screen.findByText("Nội dung sự kiện vượt giới hạn đọc của AI. Kết quả AI chỉ phản ánh phần nội dung đã đọc.");

    cleanup();
    analyzeRiskScore.mockResolvedValueOnce({
      risk_score: 0,
      risk_level: "LOW",
      reasons: [],
    });
    renderDetail();
    await screen.findByText(/Kết quả cũ chưa có chi tiết từng tiêu chí/);
    expect(screen.queryByText(/\+0/)).toBeNull();
  });

  it("enforces real 2000-char reason & 10000-char serialized note limits without silent truncation, and renders clean 3-milestone history", async () => {
    getApprovalEvents.mockResolvedValue([
      {
        ...baseEvent,
        moderationHistory: [
          { action: "APPROVED", fromStatus: "PENDING", actor: "123e4567-e89b-12d3-a456-426614174000", decidedAt: "2026-12-01T10:00:00Z" },
          { action: "REJECTED", fromStatus: "PENDING", actor: "Admin Lan", decidedAt: "2026-12-02T10:00:00Z", reason: "Thiếu giấy phép", notes: JSON.stringify({ flaggedFields: ["location"], noteText: "Bổ sung địa chỉ cụ thể" }) },
          { action: "APPROVAL_REVERTED", fromStatus: "APPROVED", actor: "Admin Minh", decidedAt: "2026-12-03T10:00:00Z", reason: "Cập nhật lại giá vé" },
          { action: "RISK_QUEUED", actor: "system:sesiscan", decidedAt: "2026-12-10T10:04:00Z" },
        ],
      },
    ]);

    renderDetail();
    await screen.findByText("SesiScan đã chấm");

    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
    expect(screen.getByText("Hoàn tác phê duyệt")).toBeInTheDocument();
    expect(screen.getByText("Bổ sung địa chỉ cụ thể")).toBeInTheDocument();
    expect(screen.queryByText("Hiện tại")).toBeNull();
    expect(screen.queryByText("Phê duyệt sự kiện", { selector: "p" })).toBeNull();

    const techBtn = screen.getByRole("button", { name: "Nhật ký kỹ thuật (1)" });
    expect(techBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(techBtn);
    expect(screen.getByText("Đưa phiên bản vào hàng đợi SesiScan")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem thêm lịch sử (1)" }));
    expect(screen.getByText("4/4 bản ghi")).toBeInTheDocument();
    expect(within(screen.getByText("Lịch sử kiểm duyệt").closest("section")!).getByText("Phê duyệt sự kiện")).toBeInTheDocument();

    // Sidebar title, placeholder, and > 500 chars not truncated
    expect(screen.getByRole("heading", { name: "Ghi chú kiểm duyệt" })).toBeInTheDocument();
    const noteBox = screen.getByPlaceholderText("Nhập ghi chú cho quá trình kiểm duyệt...") as HTMLTextAreaElement;
    const longNote = "A".repeat(700);
    fireEvent.change(noteBox, { target: { value: longNote } });
    expect(noteBox.value).toHaveLength(700);

    // > 10000 serialized triggers warning and disables confirm
    fireEvent.change(noteBox, { target: { value: "X".repeat(10050) } });
    expect(screen.getByRole("alert")).toHaveTextContent(/10000/);

    fireEvent.change(noteBox, { target: { value: "Cần cập nhật lại banner" } });
    fireEvent.click(screen.getByRole("button", { name: "Yêu cầu chỉnh sửa" }));
    const reasonInput = await screen.findByPlaceholderText("Nhập lý do từ chối (bắt buộc)...");
    fireEvent.change(reasonInput, { target: { value: "R".repeat(2005) } });
    expect(screen.getByRole("button", { name: "Gửi yêu cầu chỉnh sửa" })).toBeDisabled();

    fireEvent.change(reasonInput, { target: { value: "Banner mờ" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu chỉnh sửa" }));

    await waitFor(() => expect(rejectEvent).toHaveBeenCalledTimes(1));
    expect(rejectEvent.mock.calls[0][0]).toBe("ev1");
    expect(rejectEvent.mock.calls[0][1]).toBe("Banner mờ");
    expect(JSON.parse(rejectEvent.mock.calls[0][2] as string).noteText).toBe("Cần cập nhật lại banner");
    expect(rejectEvent.mock.calls[0][3]).toBe("CHANGES_REQUESTED");
  });

  it("ignores stale async event and risk responses when eventId changes mid-flight", async () => {
    let resolveFirstRisk!: (val: unknown) => void;
    analyzeRiskScore
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirstRisk = resolve; }))
      .mockResolvedValueOnce({ ...richAssessment, risk_score: 12, risk_level: "LOW", reason_items: [], evaluated_checks: [] });

    getApprovalEvents.mockResolvedValue([
      baseEvent,
      { ...baseEvent, id: "ev2", title: "Sự kiện thứ hai", description: "Mô tả hai" },
    ]);

    render(
      <MemoryRouter initialEntries={["/admin/events-approval/ev1"]}>
        <Link to="/admin/events-approval/ev2">Switch to ev2</Link>
        <Routes>
          <Route path="/admin/events-approval/:eventId" element={<EventApprovalDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText("Concert Mùa Đông");
    fireEvent.click(screen.getByRole("link", { name: "Switch to ev2" }));

    await screen.findByText("12");
    resolveFirstRisk({ ...richAssessment, risk_score: 99, risk_level: "HIGH" });
    await waitFor(() => expect(screen.queryByText("99")).toBeNull());
  });

  it("shows revert action on APPROVED events and decoded rejection feedback on REJECTED events", async () => {
    getApprovalEvents.mockResolvedValue([
      { ...baseEvent, id: "ev-app", eventApprovalStatus: "APPROVED" },
      {
        ...baseEvent,
        id: "ev-rej",
        eventApprovalStatus: "REJECTED",
        rejectionReason: "Thông tin không hợp lệ",
        rejectionNotes: JSON.stringify({ flaggedFields: ["posterImage"], noteText: "Vui lòng thay poster" }),
      },
    ]);

    renderDetail("/admin/events-approval/ev-app");
    expect(await screen.findByRole("button", { name: "Hoàn tác phê duyệt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Phê duyệt sự kiện" })).toBeNull();

    cleanup();
    renderDetail("/admin/events-approval/ev-rej");
    expect(await screen.findByText("Thông tin không hợp lệ")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng thay poster")).toBeInTheDocument();
    expect(screen.getByText(/Poster & Banner/)).toBeInTheDocument();
    expect(screen.queryByText(/flaggedFields/)).toBeNull();
  });
});
