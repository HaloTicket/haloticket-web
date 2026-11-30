// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { setLanguage } from "@/i18n";
import { OrganizerReviewsWorkspace } from "@/features/organizer/interaction/OrganizerReviewsWorkspace";
import EventManageReviewsPage from "@/features/organizer/event-manage/EventManageReviewsPage";
import EventManageQuestionsPage from "@/features/organizer/event-manage/EventManageQuestionsPage";
import { EventManageSidebar } from "@/features/organizer/event-manage/components/EventManageSidebar";
import MyOrganizationsPage from "@/features/organizer/MyOrganizationsPage";
import { interactionApi } from "@/services/interactionApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { eventApi } from "@/services/eventApi";
import type {
  CommentItem,
  MyOrganizationItem,
  OrganizerReviewItem,
  OrganizerReviewSummaryDto,
} from "@/types/interaction";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/services/mediaApi", () => ({
  mediaApi: {
    uploadImage: vi.fn(),
  },
}));

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getMyEvents: vi.fn(),
  },
}));

vi.mock("@/services/organizerProfileApi", () => ({
  organizerProfileApi: {
    getMyOrganizations: vi.fn(),
    createOrganization: vi.fn(),
    updateOrganization: vi.fn(),
    getOrganizationMembers: vi.fn(),
    addOrganizationMember: vi.fn(),
    updateOrganizationMember: vi.fn(),
    removeOrganizationMember: vi.fn(),
  },
}));

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>(
    "@/services/interactionApi",
  );
  return {
    ...actual,
    interactionApi: {
      getOrganizerScopedReviews: vi.fn(),
      getOrganizerReviewSummary: vi.fn(),
      getOrganizerEventReviews: vi.fn(),
      getOrganizerEventQuestions: vi.fn(),
      createReviewReply: vi.fn(),
      updateReviewReply: vi.fn(),
      deleteReviewReply: vi.fn(),
      replyToEventQuestion: vi.fn(),
      createReport: vi.fn(),
    },
  };
});

const orgItem: MyOrganizationItem = {
  id: "org-1",
  slug: "genzania",
  name: "GenZania Entertainment",
  description: "Đơn vị tổ chức âm nhạc",
  contactInformation: "contact@genzania.vn",
  verificationStatus: "VERIFIED",
  status: "ACTIVE",
  role: "OWNER",
  permissions: ["ORGANIZER_READ", "ORGANIZER_UPDATE", "ORGANIZER_MEMBER_MANAGE", "REVIEW_REPLY"],
  manageableEventCount: 3,
};

const sampleSummary: OrganizerReviewSummaryDto = {
  totalReviews: 2,
  averageRating: 4.5,
  repliedCount: 1,
  unrepliedCount: 1,
  replyRate: 50,
};

const unrepliedReview: OrganizerReviewItem = {
  id: "rev-unreplied",
  eventId: "ev-1",
  eventTitle: "Halo Sound Fest",
  organizerId: "org-1",
  organizerName: "GenZania Entertainment",
  reviewerName: "Trần Quốc Bảo",
  attendanceVerified: true,
  rating: 5,
  content: "Trải nghiệm check-in mượt mà, âm thanh hay.",
  media: [],
  status: "PUBLISHED",
  helpfulCount: 2,
  pendingReportCount: 0,
  replied: false,
  reply: null,
  createdAt: "2026-02-01T10:00:00Z",
  updatedAt: null,
};

describe("Phase 4 Organizer Interaction & BTC Management UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(organizerProfileApi.getMyOrganizations).mockResolvedValue([orgItem]);
    vi.mocked(eventApi.getMyEvents).mockResolvedValue([
      { id: "ev-1", title: "Halo Sound Fest" },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it("OrganizerReviewsWorkspace shows summary KPIs, filter chips, drawer official reply CRUD without hide/edit/delete customer buttons", async () => {
    vi.mocked(interactionApi.getOrganizerReviewSummary).mockResolvedValue(sampleSummary);
    vi.mocked(interactionApi.getOrganizerScopedReviews).mockResolvedValue({
      items: [unrepliedReview],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.createReviewReply).mockResolvedValue({
      id: "rep-1",
      reviewId: "rev-unreplied",
      organizerId: "org-1",
      organizerName: "GenZania Entertainment",
      organizerVerified: true,
      content: "Cảm ơn bạn đã tham dự!",
      status: "PUBLISHED",
      createdAt: "2026-02-02T10:00:00Z",
    });

    render(
      <MemoryRouter>
        <OrganizerReviewsWorkspace />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Trần Quốc Bảo")).toBeInTheDocument();
    });
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Phạm vi Ban tổ chức" })).toBeInTheDocument();
    expect(screen.getAllByRole("searchbox", { name: "Tìm nội dung đánh giá" })).toHaveLength(1);

    await screen.findByRole("option", { name: orgItem.name ?? "GenZania Entertainment" });
    fireEvent.change(screen.getByRole("combobox", { name: "Phạm vi Ban tổ chức" }), { target: { value: "org-1" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Lọc theo sự kiện" }), { target: { value: "ev-1" } });
    await waitFor(() => expect(interactionApi.getOrganizerScopedReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ organizerId: "org-1", eventId: "ev-1", page: 0 }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    await waitFor(() => expect(interactionApi.getOrganizerScopedReviews).toHaveBeenLastCalledWith(
      expect.objectContaining({ organizerId: undefined, eventId: undefined, page: 0 }),
    ));

    // Switch filter chip to "Chưa phản hồi"
    fireEvent.click(screen.getByRole("button", { name: /Chưa phản hồi/i }));
    await waitFor(() => {
      expect(interactionApi.getOrganizerScopedReviews).toHaveBeenCalledWith(
        expect.objectContaining({ replyStatus: "UNREPLIED" }),
      );
    });

    // Open drawer and verify BTC identity + NO hide/delete customer review buttons
    fireEvent.click(screen.getByRole("button", { name: "Phản hồi" }));
    await waitFor(() => {
      expect(
        screen.getByText("Phản hồi chính thức với tư cách: GenZania Entertainment"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Ẩn đánh giá/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xóa đánh giá/i })).not.toBeInTheDocument();

    const replyBox = screen.getByPlaceholderText(/Cảm ơn khách hàng hoặc giải đáp/i);
    fireEvent.change(replyBox, { target: { value: "Cảm ơn bạn đã tham dự!" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi phản hồi" }));

    await waitFor(() => {
      expect(interactionApi.createReviewReply).toHaveBeenCalledWith(
        "rev-unreplied",
        "Cảm ơn bạn đã tham dự!",
      );
    });
  });

  it("EventManageReviewsPage locks scope to current event and renders empty state when 0 reviews", async () => {
    vi.mocked(interactionApi.getOrganizerReviewSummary).mockResolvedValue({
      totalReviews: 0,
      averageRating: null,
      repliedCount: 0,
      unrepliedCount: 0,
      replyRate: 0,
    });
    vi.mocked(interactionApi.getOrganizerEventReviews).mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    function OutletHost() {
      return <Outlet context={{ myRole: "OWNER", myRoleLoaded: true, eventData: { title: "Locked Event" } }} />;
    }

    render(
      <MemoryRouter initialEntries={["/organizer/events/ev-99/manage/reviews"]}>
        <Routes>
          <Route path="/organizer/events/:eventId/manage" element={<OutletHost />}>
            <Route path="reviews" element={<EventManageReviewsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Chưa có đánh giá nào")).toBeInTheDocument();
    });
    expect(screen.queryByRole("combobox", { name: "Phạm vi Ban tổ chức" })).not.toBeInTheDocument();
  });

  it("EventManageQuestionsPage loads event questions and submits official BTC reply", async () => {
    const q: CommentItem = {
      id: "q-1",
      targetType: "EVENT",
      targetId: "ev-99",
      authorId: "u-guest",
      authorName: "Lê Minh",
      authorType: "USER",
      organizerVerified: false,
      content: "Sự kiện có mở cửa từ mấy giờ ạ?",
      status: "PUBLISHED",
      replyCount: 0,
      replies: [],
      createdAt: "2026-02-01T08:00:00Z",
    };

    vi.mocked(interactionApi.getOrganizerEventQuestions).mockResolvedValue({
      items: [q],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.replyToEventQuestion).mockResolvedValue({
      ...q,
      id: "rep-q-1",
      authorType: "ORGANIZER",
      organizerName: "GenZania Entertainment",
      content: "Cửa mở từ 17:30 bạn nhé!",
    });

    render(
      <MemoryRouter initialEntries={["/organizer/events/ev-99/manage/questions"]}>
        <Routes>
          <Route
            path="/organizer/events/:eventId/manage/questions"
            element={<EventManageQuestionsPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Sự kiện có mở cửa từ mấy giờ ạ?")).toBeInTheDocument();
    });

    const search = screen.getByRole("searchbox", { name: "Tìm câu hỏi..." });
    fireEvent.change(search, { target: { value: "mở cửa" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(interactionApi.getOrganizerEventQuestions).toHaveBeenLastCalledWith(
      "ev-99", expect.objectContaining({ keyword: "mở cửa", page: 0 }),
    ));
    fireEvent.change(screen.getByRole("combobox", { name: "Phản hồi BTC" }), { target: { value: "false" } });
    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-02-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(interactionApi.getOrganizerEventQuestions).toHaveBeenLastCalledWith(
      "ev-99", expect.objectContaining({ keyword: "mở cửa", answered: false, dateFrom: "2026-02-01", page: 0 }),
    ));
    await screen.findByText("Sự kiện có mở cửa từ mấy giờ ạ?");
    fireEvent.click(screen.getByRole("button", { name: "Trả lời" }));
    fireEvent.change(
      screen.getByPlaceholderText(/Nhập câu trả lời chính thức của Ban tổ chức/i),
      { target: { value: "Cửa mở từ 17:30 bạn nhé!" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Gửi câu trả lời" }));

    await waitFor(() => {
      expect(interactionApi.replyToEventQuestion).toHaveBeenCalledWith(
        "q-1",
        "Cửa mở từ 17:30 bạn nhé!",
      );
    });
  });

  it("EventManageSidebar displays TƯƠNG TÁC group with questions & reviews items for OWNER/ADMIN/MANAGER", () => {
    render(
      <MemoryRouter initialEntries={["/organizer/events/ev-1/manage/overview"]}>
        <Routes>
          <Route
            path="/organizer/events/:eventId/manage/overview"
            element={
              <EventManageSidebar
                eventData={{ title: "Halo Fest" }}
                myRole="MANAGER"
                isSidebarOpen={false}
                isCollapsed={false}
                onCloseSidebar={vi.fn()}
                onToggleCollapse={vi.fn()}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("TƯƠNG TÁC")).toBeInTheDocument();
    expect(screen.getByText("Bình luận & hỏi đáp")).toBeInTheDocument();
    expect(screen.getByText("Đánh giá & phản hồi")).toBeInTheDocument();
  });

  it("links to the members page and keeps standalone organization creation unavailable", async () => {
    render(<MemoryRouter><MyOrganizationsPage /></MemoryRouter>);
    expect(await screen.findByText("GenZania Entertainment")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Thành viên" })).toHaveAttribute("href", "/organizer/organizations/org-1/members");
    expect(screen.queryByRole("button", { name: "Tạo Ban tổ chức mới" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    expect(screen.getByLabelText(/Tên Ban tổ chức/i)).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Chọn ảnh bìa" })).toBeInTheDocument();
  });

  it("translates MyOrganizationsPage to English when language is set to en", async () => {
    await setLanguage("en");
    try {
      render(<MemoryRouter><MyOrganizationsPage /></MemoryRouter>);
      expect(await screen.findByText("GenZania Entertainment")).toBeInTheDocument();
      expect(screen.getByText("Manage profiles, events, and member access for each organization.")).toBeInTheDocument();
      expect(screen.getByText("Owner")).toBeInTheDocument();
      expect(screen.getByText("3 managed events")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Public page" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Members" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByText("Update organization")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Choose cover image" })).toBeInTheDocument();
    } finally {
      await setLanguage("vi");
    }
  });
});
