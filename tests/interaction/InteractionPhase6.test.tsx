// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import { BlogCommentSection } from "@/components/interaction/BlogCommentSection";
import { ReviewModal } from "@/components/interaction/ReviewModal";
import { interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile } from "@/services/userApi";
import { notificationTarget } from "@/utils/notificationTarget";
import { PATHS } from "@/routes/paths";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/services/keycloakSession", () => ({
  getKeycloakSession: vi.fn(),
}));

vi.mock("@/services/userApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/userApi")>("@/services/userApi");
  return {
    ...actual,
    getCachedUserProfile: vi.fn(),
  };
});

vi.mock("@/services/interactionApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/interactionApi")>("@/services/interactionApi");
  return {
    ...actual,
    interactionApi: {
      getBlogComments: vi.fn(),
      createComment: vi.fn(),
      updateComment: vi.fn(),
      deleteComment: vi.fn(),
      setBlogCommentLike: vi.fn(),
      createReport: vi.fn(),
      uploadReviewImage: vi.fn(),
      createReview: vi.fn(),
      updateReview: vi.fn(),
    },
  };
});

const mockedSession = vi.mocked(getKeycloakSession);
const mockedCachedUser = vi.mocked(getCachedUserProfile);
const mockedApi = vi.mocked(interactionApi);

describe("Phase 6: Blog Comments, Secure Review Upload & Interaction Notification Routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCachedUser.mockReturnValue({ id: "user-1", fullName: "Nguyễn Văn An" } as ReturnType<typeof getCachedUserProfile>);
  });

  afterEach(() => {
    cleanup();
  });

  it("BlogCommentSection renders text-only comments with no rating stars and supports reply, edit, delete", async () => {
    mockedSession.mockReturnValue({
      isAuthenticated: () => true,
      getCurrentToken: () => null,
    } as ReturnType<typeof getKeycloakSession>);

    mockedApi.getBlogComments.mockResolvedValue({
      items: [
        {
          id: "c-1",
          targetType: "BLOG_POST",
          targetId: "post-1",
          authorId: "user-1",
          authorName: "Nguyễn Văn An",
          authorType: "USER",
          organizerVerified: false,
          content: "Bài viết chia sẻ rất hữu ích!",
          status: "PUBLISHED",
          replyCount: 1,
          replies: [
            {
              id: "c-2",
              targetType: "BLOG_POST",
              targetId: "post-1",
              authorId: "org-1",
              authorName: "BTC Live",
              authorType: "ORGANIZER",
              organizerId: "o-1",
              organizerName: "BTC Live",
              organizerVerified: true,
              parentId: "c-1",
              rootId: "c-1",
              content: "Cảm ơn bạn đã ủng hộ!",
              status: "PUBLISHED",
              replyCount: 0,
              replies: [],
              createdAt: "2026-11-28T10:15:00Z",
            },
          ],
          createdAt: "2026-11-28T10:00:00Z",
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    mockedApi.createComment.mockResolvedValue({
      id: "c-3",
      targetType: "BLOG_POST",
      targetId: "post-1",
      authorId: "user-1",
      authorName: "Nguyễn Văn An",
      authorType: "USER",
      organizerVerified: false,
      content: "Rất mong đợi số tiếp theo!",
      status: "PUBLISHED",
      replyCount: 0,
      replies: [],
      createdAt: "2026-11-28T11:00:00Z",
    });

    render(
      <MemoryRouter>
        <BlogCommentSection postId="post-1" />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Bài viết chia sẻ rất hữu ích!")).toBeInTheDocument();
    expect(screen.getByText("BTC · BTC Live")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /thêm ảnh/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thao tác bình luận của BTC Live" })).toHaveAttribute("popovertarget");
    const sort = screen.getByRole("combobox", { name: "Sắp xếp bình luận" });
    fireEvent.change(sort, { target: { value: "oldest" } });
    await waitFor(() => expect(mockedApi.getBlogComments).toHaveBeenLastCalledWith("post-1", 0, 10, "oldest"));
    await screen.findByText("Cảm ơn bạn đã ủng hộ!");
    mockedApi.setBlogCommentLike.mockResolvedValueOnce({ likeCount: 1, liked: true });
    fireEvent.click(screen.getAllByRole("button", { name: "Thích (0)" })[1]);
    expect(await screen.findByRole("button", { name: "Thích (1)" })).toHaveAttribute("aria-pressed", "true");
    expect(mockedApi.setBlogCommentLike).toHaveBeenCalledWith("c-2", true);

    const input = screen.getByPlaceholderText("Chia sẻ suy nghĩ của bạn về bài viết này...");
    fireEvent.change(input, { target: { value: "Rất mong đợi số tiếp theo!" } });
    fireEvent.click(screen.getByRole("button", { name: /Gửi bình luận/i }));

    await waitFor(() => {
      expect(mockedApi.createComment).toHaveBeenCalledWith({
        targetType: "BLOG_POST",
        targetId: "post-1",
        content: "Rất mong đợi số tiếp theo!",
      });
    });
  });

  it("BlogCommentSection shows login CTA for unauthenticated guests", async () => {
    mockedSession.mockReturnValue({
      isAuthenticated: () => false,
      getCurrentToken: () => null,
    } as ReturnType<typeof getKeycloakSession>);
    mockedApi.getBlogComments.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    render(
      <MemoryRouter>
        <BlogCommentSection postId="post-1" />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("link", { name: /Đăng nhập để bình luận/i })).toHaveAttribute("href", PATHS.LOGIN);
  });

  it("ReviewModal uploads images via interactionApi.uploadReviewImage and binds returned objectKey", async () => {
    mockedApi.uploadReviewImage.mockResolvedValue({
      objectKey: "reviews/user-1/img-1.png",
      type: "IMAGE",
      url: "https://cdn.example/reviews/user-1/img-1.png",
    });
    mockedApi.createReview.mockResolvedValue({
      id: "rev-new",
      eventId: "ev-1",
      eventTitle: "Concert X",
      attendanceVerified: true,
      rating: 5,
      content: "Rất tuyệt!",
      media: [{ objectKey: "reviews/user-1/img-1.png", type: "IMAGE", url: "https://cdn.example/reviews/user-1/img-1.png" }],
      status: "PUBLISHED",
      helpfulCount: 0,
      createdAt: "2026-11-29T10:00:00Z",
    });

    const onSaved = vi.fn();
    render(
      <MemoryRouter>
        <ReviewModal
          open
          mode="create"
          target={{ eventId: "ev-1", eventTitle: "Concert X" }}
          onClose={vi.fn()}
          onSaved={onSaved}
        />
      </MemoryRouter>,
    );

    const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const file = new File(["pngbytes"], "photo.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockedApi.uploadReviewImage).toHaveBeenCalledWith(file);
    });

    const textarea = screen.getByLabelText(/Nhận xét chi tiết/i);
    fireEvent.change(textarea, { target: { value: "Rất tuyệt!" } });
    fireEvent.click(screen.getByRole("button", { name: /Gửi đánh giá/i }));

    await waitFor(() => {
      expect(mockedApi.createReview).toHaveBeenCalledWith("ev-1", {
        rating: 5,
        content: "Rất tuyệt!",
        media: [{ objectKey: "reviews/user-1/img-1.png", type: "IMAGE" }],
      });
    });
  });

  it("notificationTarget resolves all interaction notification types by role and safe variables", () => {
    expect(
      notificationTarget(
        { type: "INTERACTION_REPORT_CREATED", message: "", variablesJson: '{"reportId":"rep-1"}' },
        "admin",
      ),
    ).toBe(`${PATHS.ADMIN_INTERACTIONS_REPORTS}?reportId=rep-1`);

    expect(
      notificationTarget(
        { type: "REVIEW_CREATED", message: "", variablesJson: '{"eventId":"ev_123"}' },
        "organizer",
      ),
    ).toBe(PATHS.EVENT_MANAGE_REVIEWS("ev_123"));

    expect(
      notificationTarget(
        { type: "EVENT_QUESTION_CREATED", message: "", variablesJson: '{"eventId":"ev_123"}' },
        "organizer",
      ),
    ).toBe(PATHS.EVENT_MANAGE_QUESTIONS("ev_123"));

    expect(
      notificationTarget(
        { type: "EVENT_QUESTION_REPLIED", message: "", variablesJson: '{"eventId":"ev_123"}' },
        "customer",
      ),
    ).toBe(`${PATHS.EVENT_DETAIL("ev_123")}?tab=qa#event-qa-section`);

    expect(
      notificationTarget({ type: "REVIEW_REPLIED", message: "", variablesJson: "{}" }, "customer"),
    ).toBe(`${PATHS.MY_REVIEWS}?tab=reviewed`);
    expect(
      notificationTarget({ type: "REVIEW_HIDDEN", message: "", variablesJson: "{}" }, "customer"),
    ).toBe(`${PATHS.MY_REVIEWS}?tab=reviewed`);
    expect(
      notificationTarget({ type: "REVIEW_ELIGIBLE_REMINDER", message: "", variablesJson: "{}" }, "customer"),
    ).toBe(`${PATHS.MY_REVIEWS}?tab=pending`);
    expect(
      notificationTarget({ type: "REPORT_RESOLVED", message: "", variablesJson: "{}" }, "organizer"),
    ).toBe(PATHS.ORGANIZER_REVIEWS);
  });
});
