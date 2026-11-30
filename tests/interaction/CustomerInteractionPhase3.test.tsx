// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { ReviewModal } from "@/components/interaction/ReviewModal";
import { EventReviewsSection } from "@/components/interaction/EventReviewsSection";
import MyReviewsPage from "@/features/reviews/MyReviewsPage";
import OrganizerPublicProfilePage from "@/features/organizer/OrganizerPublicProfilePage";
import { FeaturedStars } from "@/features/events/components/FeaturedStars";
import EventDetail from "@/features/events/EventDetail";
import { OrderCard } from "@/features/tickets/OrderCard";
import { interactionApi } from "@/services/interactionApi";
import { eventApi } from "@/services/eventApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { mediaApi } from "@/services/mediaApi";
import type { EventDetailData } from "@/types";
import type {
  EligibleEventItem,
  MyReviewItem,
  OrganizerPublicProfile,
  PublicReviewItem,
  RatingSummaryDto,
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

vi.mock("@/services/keycloakSession", () => ({
  getKeycloakSession: vi.fn(),
}));

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>(
    "@/services/interactionApi",
  );
  return {
    ...actual,
    interactionApi: {
      getEventReviews: vi.fn(),
      getEventRatingSummary: vi.fn(),
      getEventReviewEligibility: vi.fn(),
      createReview: vi.fn(),
      updateReview: vi.fn(),
      deleteReview: vi.fn(),
      markReviewHelpful: vi.fn(),
      unmarkReviewHelpful: vi.fn(),
      getMyReviews: vi.fn(),
      getEligibleEvents: vi.fn(),
      getOrganizerRatingSummary: vi.fn(),
      getOrganizerReviews: vi.fn(),
      getEventQuestions: vi.fn(),
      getBlogComments: vi.fn(),
      createComment: vi.fn(),
      updateComment: vi.fn(),
      deleteComment: vi.fn(),
      createReport: vi.fn(),
    },
  };
});

vi.mock("@/services/organizerProfileApi", () => ({
  organizerProfileApi: {
    getPublicProfile: vi.fn(),
    getDirectory: vi.fn(),
    getFollowState: vi.fn().mockResolvedValue({ following: false }),
    setFollowing: vi.fn().mockResolvedValue({ following: true }),
    getPublicEvents: vi.fn(),
    getPublicPosts: vi.fn(),
  },
}));

const baseEvent: EventDetailData = {
  id: "ev-1",
  title: "Live Concert Season 2",
  primaryOrganizerId: "org-1",
  locationName: "Phú Thọ Stadium",
  address: "TP.HCM",
  minPrice: 500000,
  startTime: "2025-05-01T19:00:00Z",
  endTime: "2025-05-01T22:00:00Z",
  posterImage: "https://cdn.example/poster.jpg",
  datesSummary: "01/05/2025",
  extraDaysCount: 0,
  author: "GenZania",
  director: "",
  cast: [],
  descriptionText: "Mô tả sự kiện",
  galleryImages: [],
  showtimes: [],
  organizer: {
    id: "org-1",
    slug: "genzania",
    name: "GenZania Entertainment",
    avatar: "https://cdn.example/org.png",
    description: "Tổ chức sự kiện chuyên nghiệp",
  },
};

const sampleSummary: RatingSummaryDto = {
  targetType: "EVENT",
  targetId: "ev-1",
  totalReviews: 1,
  ratingSum: 5,
  averageRating: 5.0,
  distribution: { "5": 1, "4": 0, "3": 0, "2": 0, "1": 0 },
  positiveReviews: 1,
  positiveRate: 100,
  updatedAt: "2026-01-01T00:00:00Z",
};

const samplePublicReview: PublicReviewItem = {
  id: "rev-1",
  eventId: "ev-1",
  eventTitle: "Live Concert Season 2",
  organizerId: "org-1",
  organizerName: "GenZania Entertainment",
  reviewerName: "Nguyễn Minh Anh",
  reviewerAvatar: null,
  attendanceVerified: true,
  rating: 5,
  content: "Sân khấu hoành tráng, âm thanh cực kỳ rõ.",
  media: [],
  status: "PUBLISHED",
  helpfulCount: 3,
  viewerMarkedHelpful: false,
  reply: {
    id: "rep-1",
    reviewId: "rev-1",
    organizerId: "org-1",
    organizerName: "GenZania Entertainment",
    organizerLogo: "https://cdn.example/org.png",
    organizerVerified: true,
    content: "Cảm ơn bạn đã đồng hành cùng chương trình!",
    status: "PUBLISHED",
    createdAt: "2026-01-02T00:00:00Z",
    updatedAt: null,
  },
  createdAt: "2026-01-01T10:00:00Z",
  updatedAt: null,
};

describe("Phase 3 Customer Interaction UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    vi.mocked(getKeycloakSession).mockReturnValue({
      isAuthenticated: () => true,
      getCurrentToken: () => null,
      getAccessToken: async () => "tok",
    } as unknown as ReturnType<typeof getKeycloakSession>);
  });

  afterEach(() => {
    cleanup();
  });

  it.each([false, true])("switches event tab panels, with completed showtime=%s", async (hasPastShow) => {
    const event = {
      ...baseEvent,
      endTime: "2099-06-01T21:00:00Z",
      showtimes: [{ id: "show-1", endTime: hasPastShow ? "2020-05-01T22:00:00Z" : "2099-06-01T21:00:00Z" }],
    };
    const detail = vi.spyOn(eventApi, "getEventById").mockResolvedValue(event);
    const list = vi.spyOn(eventApi, "getAllEvents").mockResolvedValue([]);
    const view = vi.spyOn(eventApi, "logEventView").mockResolvedValue(undefined);
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    const empty = { items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 };
    vi.mocked(interactionApi.getEventQuestions).mockResolvedValue(empty);
    vi.mocked(interactionApi.getEventReviews).mockResolvedValue(empty);
    vi.mocked(interactionApi.getEventRatingSummary).mockResolvedValue(sampleSummary);
    vi.mocked(interactionApi.getEventReviewEligibility).mockResolvedValue({
      eligible: false, reasonCode: "TICKET_NOT_CHECKED_IN", canEdit: false, attendanceVerified: false,
    });
    try {
      render(
        <MemoryRouter initialEntries={["/events/ev-1"]}>
          <Routes><Route path="/events/:id" element={<EventDetail />} /></Routes>
        </MemoryRouter>,
      );
      const qa = await screen.findByRole("tab", { name: /^Hỏi đáp/ });
      expect(screen.queryByRole("heading", { name: /Hỏi đáp sự kiện/ })).not.toBeInTheDocument();
      if (hasPastShow) {
        const reviews = screen.getByRole("tab", { name: /^Đánh giá/ });
        fireEvent.click(reviews);
        expect(reviews).toHaveAttribute("aria-selected", "true");
        expect(await screen.findByRole("heading", { name: "Đánh giá & nhận xét" })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole("tab", { name: /^Đánh giá/ })).not.toBeInTheDocument();
      }
      fireEvent.click(qa);
      expect(await screen.findByRole("heading", { name: /Hỏi đáp sự kiện/ })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Đánh giá & nhận xét" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      detail.mockRestore();
      list.mockRestore();
      view.mockRestore();
    }
  });

  it("ReviewModal displays star labels, character count, prevents double submit, and preserves input on error", async () => {
    let rejectFirst!: (err: Error) => void;
    vi.mocked(interactionApi.createReview)
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValueOnce({
        id: "rev-new",
        eventId: "ev-1",
        eventTitle: "Live Concert Season 2",
        attendanceVerified: true,
        rating: 4,
        content: "Âm thanh hay",
        media: [],
        status: "PUBLISHED",
        helpfulCount: 0,
        createdAt: "2026-01-03T00:00:00Z",
      });

    const onSaved = vi.fn();
    const onClose = vi.fn();
    render(
      <ReviewModal
        open
        mode="create"
        target={{
          eventId: "ev-1",
          eventTitle: "Live Concert Season 2",
          organizerName: "GenZania Entertainment",
          attendanceVerified: true,
        }}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByText("Rất hài lòng")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /4 sao - Hài lòng/i }));
    expect(screen.getByText("Hài lòng")).toBeInTheDocument();

    const textarea = screen.getByLabelText(/Nhận xét chi tiết/i);
    fireEvent.change(textarea, { target: { value: "Âm thanh hay" } });
    expect(screen.getByText("12 / 2000")).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: "Gửi đánh giá" });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn); // double click ignored
    expect(interactionApi.createReview).toHaveBeenCalledTimes(1);

    rejectFirst(new Error("Lỗi tạm thời từ server"));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Lỗi tạm thời từ server");
    });
    // Preserves previously entered content and rating
    expect((screen.getByLabelText(/Nhận xét chi tiết/i) as HTMLTextAreaElement).value).toBe("Âm thanh hay");
    expect(onClose).not.toHaveBeenCalled();

    // Retry succeeds
    fireEvent.click(screen.getByRole("button", { name: "Gửi đánh giá" }));
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(mediaApi.uploadImage).not.toHaveBeenCalled();
  });

  it("EventReviewsSection hides Write Review CTA when ineligible/guest, shows when eligible, and renders official BTC reply", async () => {
    vi.mocked(interactionApi.getEventRatingSummary).mockResolvedValue(sampleSummary);
    vi.mocked(interactionApi.getEventReviews).mockResolvedValue({
      items: [samplePublicReview],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(interactionApi.getEventReviewEligibility).mockResolvedValue({
      eligible: false,
      reasonCode: "CONFLICT_OF_INTEREST",
      canEdit: false,
      attendanceVerified: false,
    });

    const { rerender } = render(
      <MemoryRouter>
        <EventReviewsSection event={baseEvent} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Sân khấu hoành tráng, âm thanh cực kỳ rõ.")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Viết đánh giá" })).not.toBeInTheDocument();
    expect(screen.getByText("Phản hồi chính thức từ Ban tổ chức")).toBeInTheDocument();
    expect(screen.getByText("Cảm ơn bạn đã đồng hành cùng chương trình!")).toBeInTheDocument();

    // Now eligible
    vi.mocked(interactionApi.getEventReviewEligibility).mockResolvedValue({
      eligible: true,
      reasonCode: "ELIGIBLE",
      existingReviewId: null,
      canEdit: false,
      attendanceVerified: true,
    });
    rerender(
      <MemoryRouter>
        <EventReviewsSection event={{ ...baseEvent, id: "ev-2" }} />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Viết đánh giá" })).toBeInTheDocument();
    });

    // Upcoming event with 0 reviews renders compact state
    vi.mocked(interactionApi.getEventRatingSummary).mockResolvedValue({
      targetType: "EVENT",
      targetId: "ev-upcoming",
      totalReviews: 0,
      ratingSum: 0,
      averageRating: null,
      distribution: { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 },
      positiveReviews: 0,
      positiveRate: null,
    });
    vi.mocked(interactionApi.getEventReviews).mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });
    vi.mocked(interactionApi.getEventReviewEligibility).mockResolvedValue({
      eligible: false,
      reasonCode: "EVENT_NOT_ENDED",
      canEdit: false,
      attendanceVerified: false,
    });
    rerender(
      <MemoryRouter>
        <EventReviewsSection
          event={{
            ...baseEvent,
            id: "ev-upcoming",
            endTime: new Date(Date.now() + 86400000 * 7).toISOString(),
          }}
        />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText("Chưa có đánh giá")).toBeInTheDocument();
    });
  });

  it("MyReviewsPage lists pending & reviewed events and renders hidden moderation notice", async () => {
    const eligibleEvent: EligibleEventItem = {
      eventId: "ev-pending",
      eventTitle: "Indie Night Acoustic",
      organizerId: "org-1",
      organizerName: "GenZania Entertainment",
      attendedAt: "2026-01-10T18:00:00Z",
      eligibleAt: "2026-01-10T22:00:00Z",
      attendanceVerified: true,
    };
    const hiddenReview: MyReviewItem = {
      id: "rev-hidden",
      eventId: "ev-1",
      eventTitle: "Live Concert Season 2",
      organizerId: "org-1",
      organizerSlug: "genzania",
      organizerName: "GenZania Entertainment",
      attendanceVerified: true,
      rating: 2,
      content: "Nội dung bị phản ánh",
      media: [],
      status: "HIDDEN",
      hiddenReason: "Vi phạm ngôn từ chuẩn mực cộng đồng",
      helpfulCount: 0,
      createdAt: "2026-01-05T10:00:00Z",
    };

    vi.mocked(interactionApi.getEligibleEvents).mockResolvedValue([eligibleEvent]);
    vi.mocked(interactionApi.getMyReviews).mockResolvedValue({
      items: [hiddenReview],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <MyReviewsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Indie Night Acoustic")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Đã đánh giá/i }));
    await waitFor(() => {
      expect(screen.getByText("Đã bị ẩn bởi quản trị viên")).toBeInTheDocument();
      expect(screen.getByText("Vi phạm ngôn từ chuẩn mực cộng đồng")).toBeInTheDocument();
    });
  });

  it("OrganizerPublicProfilePage shows aggregated reputation, switches 4 tabs, and has NO direct rate-organizer button", async () => {
    const profile: OrganizerPublicProfile = {
      id: "org-1",
      slug: "genzania",
      name: "GenZania Entertainment",
      logo: "https://cdn.example/org.png",
      description: "Nhà tổ chức concert hàng đầu",
      contactInformation: "hello@genzania.vn",
      verificationStatus: "VERIFIED",
      status: "ACTIVE",
      joinedYear: 2024,
      totalEvents: 5,
      upcomingEvents: 2,
      pastEvents: 3,
    };

    vi.mocked(organizerProfileApi.getPublicProfile).mockResolvedValue(profile);
    vi.mocked(interactionApi.getOrganizerRatingSummary).mockResolvedValue({
      ...sampleSummary,
      targetType: "ORGANIZER",
      targetId: "org-1",
    });
    vi.mocked(organizerProfileApi.getPublicEvents).mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 50,
      totalItems: 0,
      totalPages: 0,
    });
    vi.mocked(interactionApi.getOrganizerReviews).mockResolvedValue({
      items: [samplePublicReview],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    vi.mocked(organizerProfileApi.getPublicPosts).mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 9,
      totalItems: 0,
      totalPages: 0,
    });

    render(
      <MemoryRouter initialEntries={["/organizers/genzania"]}>
        <Routes>
          <Route path="/organizers/:slug" element={<OrganizerPublicProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("GenZania Entertainment")).toBeInTheDocument();
    });
    expect(screen.getByText("Tổng hợp từ các sự kiện đã tổ chức trên HaloTicket")).toBeInTheDocument();
    expect(screen.getByText("Đã xác minh")).toBeInTheDocument();
    const followButton = screen.getByRole("button", { name: "Theo dõi" });
    await waitFor(() => expect(followButton).toBeEnabled());
    fireEvent.click(followButton);
    expect(await screen.findByRole("button", { name: "Đang theo dõi" })).toHaveAttribute("aria-pressed", "true");
    // Strictly NO direct rate-organizer button
    expect(screen.queryByRole("button", { name: /Đánh giá Ban tổ chức/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Đánh giá/i }));
    await waitFor(() => {
      expect(screen.getByText("Sân khấu hoành tráng, âm thanh cực kỳ rõ.")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Bài viết/i }));
    await waitFor(() => {
      expect(screen.getByText("Ban tổ chức chưa có bài viết công khai nào.")).toBeInTheDocument();
    });
  });

  it("FeaturedStars uses creator artwork and routes artists and organizers to their respective profiles", async () => {
    vi.mocked(organizerProfileApi.getDirectory).mockResolvedValue([
      { id: "artist-1", slug: "hao-quang", name: "Nguyễn Hào Quang", profileKind: "ARTIST", logo: "/portraits/hao-quang.jpg" },
      { id: "org-1", slug: "an-pottery", name: "Ân Pottery", profileKind: "ORGANIZER", coverImage: "/covers/an-pottery.jpg" },
    ]);
    render(<MemoryRouter><FeaturedStars /></MemoryRouter>);
    const artist = await screen.findByRole("link", { name: /Nguyễn Hào Quang/ });
    const organizer = screen.getByRole("link", { name: /Ân Pottery/ });
    expect(artist).toHaveAttribute("href", "/artists/hao-quang");
    expect(artist.querySelector("img")).toHaveAttribute("src", "/portraits/hao-quang.jpg");
    expect(organizer).toHaveAttribute("href", "/organizers/an-pottery");
    expect(organizer.querySelector("img")).toHaveAttribute("src", "/covers/an-pottery.jpg");
    expect(screen.getByRole("link", { name: "Xem thêm" })).toHaveAttribute("href", "/artists");
  });

  it("OrderCard displays Write Review CTA only when backend marks order eligible", () => {
    const order = {
      orderKey: "ORD-1",
      bookingCode: "ORD-1",
      hasBookingCode: true,
      eventId: "ev-1",
      eventTitle: "Live Concert Season 2",
      eventStartsAt: "2026-01-01T19:00:00Z",
      eventTime: "19:00 01/01/2026",
      eventLocation: "TP.HCM",
      tickets: [],
      totalAmount: 500000,
      quantity: 1,
      status: "USED" as const,
      rawStatus: "USED",
    };

    const onWriteReview = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <OrderCard order={order} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: "Viết đánh giá" })).not.toBeInTheDocument();

    const eligibleItem: EligibleEventItem = {
      eventId: "ev-1",
      eventTitle: "Live Concert Season 2",
      attendanceVerified: true,
    };
    rerender(
      <MemoryRouter>
        <OrderCard
          order={order}
          reviewAction={{ type: "WRITE", item: eligibleItem }}
          onWriteReview={onWriteReview}
        />
      </MemoryRouter>,
    );

    const writeBtn = screen.getByRole("button", { name: "Viết đánh giá" });
    fireEvent.click(writeBtn);
    expect(onWriteReview).toHaveBeenCalledWith(eligibleItem);
  });
});
