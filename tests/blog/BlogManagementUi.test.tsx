// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import { AdminBlogModerationDetailPage } from "@/features/admin/blog/AdminBlogModerationDetailPage";
import { OrganizerPostsPage } from "@/features/organizer/blog/OrganizerPostsPage";
import { BlogEventSelector } from "@/components/blog/management/BlogEventSelector";
import { blogManagementApi } from "@/services/blogManagementApi";
import { blogApi } from "@/services/blogApi";
import { eventApi } from "@/services/eventApi";
import type { BlogModerationDetail } from "@/types/blog";

vi.mock("@/services/blogManagementApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/blogManagementApi")>();
  return {
    ...actual,
    blogManagementApi: {
      ...actual.blogManagementApi,
      adminModerationDetail: vi.fn(),
      adminApproveRevision: vi.fn(),
      adminRejectRevision: vi.fn(),
      adminListCategories: vi.fn(),
      adminListTags: vi.fn(),
      organizerListPosts: vi.fn(),
      organizerGetStats: vi.fn(),
    },
  };
});

vi.mock("@/services/blogApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/blogApi")>();
  return {
    ...actual,
    blogApi: {
      ...actual.blogApi,
      getCategories: vi.fn(),
      getTags: vi.fn(),
      resolveLinkedEvents: vi.fn(),
    },
  };
});

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getMyEvents: vi.fn(),
  },
}));

describe("Admin Moderation — Preview vs Published & Version-Checked Decisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("switches between Pending and Published previews and sends Revision.version on approve", async () => {
    const detail: BlogModerationDetail = {
      post: {
        id: "post-1",
        slug: "su-kien-am-nhac",
        status: "PUBLISHED",
        authorType: "ORGANIZER",
        authorId: "user-1",
        organizerId: "org-1",
        author: { name: "BTC Ánh Dương", type: "ORGANIZER" },
        publishedRevisionId: "rev-pub",
        latestRevision: {
          id: "rev-pending",
          postId: "post-1",
          versionNumber: 2,
          version: 14,
          status: "PENDING_REVIEW",
          title: "Tiêu đề bản chỉnh sửa chờ duyệt",
          excerpt: "Mô tả mới",
          content: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Nội dung bản chờ duyệt mới" }] },
            ],
          },
          categoryId: "cat-1",
          tagIds: [],
          relatedEventIds: [],
          readingTime: 2,
          submittedAt: "2026-11-27T10:00:00Z",
        },
        publishedRevision: {
          id: "rev-pub",
          postId: "post-1",
          versionNumber: 1,
          version: 4,
          status: "APPROVED",
          title: "Tiêu đề bản đang công khai",
          excerpt: "Mô tả cũ",
          content: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Nội dung đang hiển thị cho khách" }] },
            ],
          },
          categoryId: "cat-1",
          tagIds: [],
          relatedEventIds: [],
          readingTime: 1,
        },
        viewCount: 120,
        featured: false,
        hasPendingRevision: true,
      },
      revision: {
        id: "rev-pending",
        postId: "post-1",
        versionNumber: 2,
        version: 14,
        status: "PENDING_REVIEW",
        title: "Tiêu đề bản chỉnh sửa chờ duyệt",
        excerpt: "Mô tả mới",
        content: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Nội dung bản chờ duyệt mới" }] },
          ],
        },
        categoryId: "cat-1",
        tagIds: [],
        relatedEventIds: [],
        readingTime: 2,
        submittedAt: "2026-11-27T10:00:00Z",
      },
      publishedRevision: {
        id: "rev-pub",
        postId: "post-1",
        versionNumber: 1,
        version: 4,
        status: "APPROVED",
        title: "Tiêu đề bản đang công khai",
        excerpt: "Mô tả cũ",
        content: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Nội dung đang hiển thị cho khách" }] },
          ],
        },
        categoryId: "cat-1",
        tagIds: [],
        relatedEventIds: [],
        readingTime: 1,
      },
      history: [],
    };

    vi.mocked(blogManagementApi.adminModerationDetail).mockResolvedValue(detail);
    vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue([
      { id: "cat-1", name: "Âm nhạc", slug: "am-nhac", displayOrder: 1, active: true },
    ]);
    vi.mocked(blogManagementApi.adminListTags).mockResolvedValue([]);
    vi.mocked(blogManagementApi.adminApproveRevision).mockResolvedValue(detail.post);

    render(
      <MemoryRouter initialEntries={["/admin/blog/moderation/rev-pending"]}>
        <Routes>
          <Route path="/admin/blog/moderation/:revisionId" element={<AdminBlogModerationDetailPage />} />
          <Route path="/admin/blog/moderation" element={<div>Queue</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Nội dung bản chờ duyệt mới")).toBeInTheDocument();
    expect(screen.getAllByText("BTC Ánh Dương").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("org-1")).not.toBeInTheDocument();

    // Chuyển sang xem bản đang công khai
    fireEvent.click(screen.getByRole("button", { name: /Bản đang công khai/i }));
    expect(screen.getByText("Nội dung đang hiển thị cho khách")).toBeInTheDocument();

    // Chuyển sang so sánh thay đổi
    fireEvent.click(screen.getByRole("button", { name: /So sánh thay đổi/i }));
    expect(screen.getByText("Tiêu đề bản đang công khai")).toBeInTheDocument();
    expect(screen.getByText("Tiêu đề bản chỉnh sửa chờ duyệt")).toBeInTheDocument();

    // Duyệt và kiểm tra expectedVersion === 14 (Revision.version, không phải versionNumber = 2)
    fireEvent.click(screen.getByRole("button", { name: /Duyệt và xuất bản/i }));
    const confirmButtons = await screen.findAllByRole("button", { name: /Duyệt và xuất bản/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(blogManagementApi.adminApproveRevision).toHaveBeenCalledWith("rev-pending", {
        expectedVersion: 14,
        reason: undefined,
      });
    });
  });
});

describe("Cross-scope link state — EventManage scoping & BlogEventSelector locking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(blogApi.getCategories).mockResolvedValue([]);
    vi.mocked(blogApi.getTags).mockResolvedValue([]);
    vi.mocked(eventApi.getMyEvents).mockResolvedValue([]);
  });

  it("queries organizer posts scoped by eventId and displays 403 scope error cleanly", async () => {
    vi.mocked(blogManagementApi.organizerListPosts).mockRejectedValue({
      response: {
        status: 403,
        data: { code: "BLOG_EVENT_FORBIDDEN", message: "forbidden" },
      },
    });

    render(
      <MemoryRouter>
        <OrganizerPostsPage scopedEventId="evt-42" scopedEventTitle="Halo Music Fest" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(blogManagementApi.organizerListPosts).toHaveBeenCalledWith(
        expect.objectContaining({ eventId: "evt-42" }),
      );
    });

    expect(
      await screen.findByText(/Bạn không có quyền quản lý Blog cho một hoặc nhiều sự kiện/i),
    ).toBeInTheDocument();
  });

  it("prevents unlinking lockedEventId while allowing additional events to be linked", () => {
    const onChange = vi.fn();
    render(
      <BlogEventSelector
        events={[
          { id: "evt-locked", title: "Sự kiện hiện tại" },
          { id: "evt-extra", title: "Sự kiện bổ sung" },
        ]}
        selectedIds={["evt-locked"]}
        lockedEventId="evt-locked"
        onChange={onChange}
      />,
    );

    // Không có nút bỏ chọn cho sự kiện bị khóa ngữ cảnh
    expect(screen.queryByRole("button", { name: /Bỏ liên kết sự kiện/i })).not.toBeInTheDocument();

    // Có thể chọn thêm sự kiện khác
    fireEvent.click(screen.getByRole("button", { name: /Sự kiện bổ sung/i }));
    expect(onChange).toHaveBeenCalledWith(["evt-locked", "evt-extra"]);
  });
});
