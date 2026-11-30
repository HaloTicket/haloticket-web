// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import { AdminBlogModerationDetailPage } from "@/features/admin/blog/AdminBlogModerationDetailPage";
import { EventManagePostsPage } from "@/features/organizer/blog/EventManagePostsPage";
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

afterEach(cleanup);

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
      submittedByName: "Trần Công Minh",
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
    expect(screen.getByText("Trần Công Minh")).toBeInTheDocument();
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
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

  it.each([
    { path: "/organizer/my-posts", scope: undefined, heading: "Bài viết của tôi" },
    { path: "/organizer/events/evt-42/manage/posts", scope: "evt-42", heading: "Bài viết sự kiện" },
  ])("retains the table and pagination with an empty list at $path", async ({ path, scope, heading }) => {
    vi.mocked(blogManagementApi.organizerListPosts).mockResolvedValue({
      content: [], number: 0, size: 5, totalElements: 0, totalPages: 0, numberOfElements: 0, first: true, last: true, empty: true,
    });
    vi.mocked(blogManagementApi.organizerGetStats).mockResolvedValue({
      total: 0, draft: 0, pendingReview: 0, published: 0, rejected: 0, unpublished: 0, totalViews: 0,
    });

    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/organizer/my-posts" element={<OrganizerPostsPage />} />
          <Route path="/organizer/events/:eventId/manage/posts" element={<EventManagePostsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    expect(await screen.findByText("Chưa có bài viết nào")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "STT" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Số bản ghi/trang" })).toHaveValue("5");
    expect(Boolean(screen.queryByRole("combobox", { name: "Lọc theo sự kiện liên kết" }))).toBe(!scope);

    const table = screen.getByRole("table");
    const titleColumn = within(table).getByRole("columnheader", { name: /^Tiêu đề bài viết$/ });
    const resizeHandle = within(titleColumn).getByRole("separator");
    expect(table).not.toHaveClass("blog-management-table-resizable");
    table.querySelectorAll("thead th").forEach((header) => {
      vi.spyOn(header, "getBoundingClientRect").mockReturnValue({ width: 240 } as DOMRect);
    });
    fireEvent.keyDown(resizeHandle, { key: "ArrowRight" });
    expect(table).toHaveClass("blog-management-table-resizable");
    expect(table.querySelectorAll("col")).toHaveLength(scope ? 7 : 8);
    const resizedWidths = Array.from(table.querySelectorAll("col"), (column) => Number.parseFloat((column as HTMLElement).style.width));
    expect(resizedWidths[1]).toBe(256);
    expect(resizedWidths[2]).toBe(224);
    expect(resizedWidths.reduce((sum, width) => sum + width, 0)).toBe((scope ? 7 : 8) * 240);
    fireEvent.doubleClick(resizeHandle);
    expect(table).not.toHaveClass("blog-management-table-resizable");

    for (let index = 0; index < 20; index += 1) {
      fireEvent.keyDown(resizeHandle, { key: "ArrowLeft" });
    }
    const minTitleWidth = Array.from(table.querySelectorAll("col"), (column) => Number.parseFloat((column as HTMLElement).style.width))[1];
    expect(minTitleWidth).toBe(176);

    fireEvent.doubleClick(resizeHandle);
    for (let index = 0; index < 20; index += 1) {
      fireEvent.keyDown(resizeHandle, { key: "ArrowRight" });
    }
    const minimumWidths = Array.from(table.querySelectorAll("col"), (column) => Number.parseFloat((column as HTMLElement).style.width));
    expect(minimumWidths[2]).toBe(scope ? 78 : 112);
    expect(minimumWidths[1]).toBe(560);
    expect(minimumWidths.reduce((sum, width) => sum + width, 0)).toBe((scope ? 7 : 8) * 240 + 320 - (240 - minimumWidths[2]));
    fireEvent.doubleClick(resizeHandle);
    expect(table).not.toHaveClass("blog-management-table-resizable");

    expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    expect(screen.getByLabelText("Từ ngày")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-28" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(blogManagementApi.organizerListPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventId: scope, fromDate: "2026-11-01", toDate: "2026-11-28", page: 0 }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    await waitFor(() => expect(blogManagementApi.organizerListPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventId: scope, fromDate: undefined, toDate: undefined }),
    ));


    fireEvent.click(screen.getByRole("button", { name: /Bản nháp/ }));
    await waitFor(() => expect(blogManagementApi.organizerListPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventId: scope, revisionStatus: "DRAFT", page: 0, size: 5 }),
    ));
    expect(screen.getByRole("button", { name: /Bản nháp/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(screen.getByRole("combobox", { name: "Số bản ghi/trang" }), { target: { value: "10" } });
    await waitFor(() => expect(blogManagementApi.organizerListPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventId: scope, revisionStatus: "DRAFT", page: 0, size: 10 }),
    ));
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

  it("renders post title without a cover thumbnail in the table cell", async () => {
    vi.mocked(blogManagementApi.organizerListPosts).mockResolvedValue({
      content: [
        {
          id: "post-cover",
          slug: "aurora-music-festival",
          status: "PUBLISHED",
          authorType: "ORGANIZER",
          authorId: "user-1",
          organizerId: "org-1",
          publishedRevisionId: "rev-7",
          latestRevision: {
            id: "rev-7",
            postId: "post-cover",
            versionNumber: 7,
            version: 7,
            status: "APPROVED",
            title: "AURORA Music Festival 2026",
            excerpt: "Hòa mình vào không gian âm nhạc bùng nổ",
            content: { type: "doc", content: [] },
            coverMediaId: "cov-1",
            categoryId: "cat-1",
            tagIds: [],
            relatedEventIds: [],
            readingTime: 3,
          },
          media: { "cov-1": "https://cdn.haloticket.vn/blog/cover.jpg" },
          viewCount: 9,
          featured: false,
          hasPendingRevision: false,
        },
      ],
      number: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
      numberOfElements: 1,
      first: true,
      last: true,
      empty: false,
    });
    vi.mocked(blogManagementApi.organizerGetStats).mockResolvedValue({
      total: 1, draft: 0, pendingReview: 0, published: 1, rejected: 0, unpublished: 0, totalViews: 9,
    });

    render(
      <MemoryRouter initialEntries={["/organizer/my-posts"]}>
        <OrganizerPostsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("AURORA Music Festival 2026")).toBeInTheDocument();
    expect(screen.getByText("Hòa mình vào không gian âm nhạc bùng nổ")).toBeInTheDocument();
    expect(screen.getByText("v7")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(table.querySelector("tbody img")).toBeNull();
  });
});
