// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { setLanguage } from "@/i18n";
import { AdminBlogPostsPage } from "@/features/admin/blog/AdminBlogPostsPage";
import { AdminBlogModerationQueuePage } from "@/features/admin/blog/AdminBlogModerationQueuePage";
import { AdminBlogTaxonomyPage } from "@/features/admin/blog/AdminBlogTaxonomyPage";
import { blogManagementApi } from "@/services/blogManagementApi";
import type { BlogCategoryAdmin, BlogManagePost } from "@/types/blog";

vi.mock("@/services/blogManagementApi", async () => ({
  ...(await vi.importActual<typeof import("@/services/blogManagementApi")>("@/services/blogManagementApi")),
  blogManagementApi: {
    adminListCategories: vi.fn(),
    adminListTags: vi.fn(),
    adminGetStats: vi.fn(),
    adminListPosts: vi.fn(),
    adminModerationQueue: vi.fn(),
    adminApproveRevision: vi.fn(),
    adminRejectRevision: vi.fn(),
    adminDetachTerms: vi.fn(),
    adminMoveCategory: vi.fn(),
  },
}));

const categories: BlogCategoryAdmin[] = [
  { id: "music", name: "Âm nhạc", slug: "am-nhac", active: true, displayOrder: 1, postCount: 1 },
  { id: "news", name: "Tin tức", slug: "tin-tuc", active: false, displayOrder: 2, postCount: 0 },
];
const post: BlogManagePost = {
  id: "post-1", authorType: "ADMIN", authorId: "admin-1", slug: "festival",
  author: { type: "ADMIN", name: "HaloTicket" }, status: "PUBLISHED",
  latestRevision: { id: "rev", postId: "post-1", version: 0, versionNumber: 1, status: "APPROVED",
    title: "Halo Music Night", content: { type: "doc", content: [] },
    tagIds: [], relatedEventIds: [], categoryId: "music", readingTime: 1 },
  viewCount: 25, featured: false, hasPendingRevision: false,
};
const emptyPage = {
  content: [], totalElements: 0, totalPages: 0, size: 5, number: 0, numberOfElements: 0, empty: true, first: true, last: true,
};

beforeEach(async () => {
  vi.clearAllMocks();
  await setLanguage("vi");
  vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue(categories);
  vi.mocked(blogManagementApi.adminListTags).mockResolvedValue([]);
  vi.mocked(blogManagementApi.adminGetStats).mockResolvedValue({
    total: 24, published: 18, pendingReview: 3, draft: 4, rejected: 0, unpublished: 2, totalViews: 25,
  });
  vi.mocked(blogManagementApi.adminListPosts).mockResolvedValue({
    content: [post], totalElements: 24, totalPages: 5, size: 5, number: 0, numberOfElements: 1, empty: false, first: true, last: false,
  });
  vi.mocked(blogManagementApi.adminModerationQueue).mockResolvedValue(emptyPage);
});

it("filters moderation requests and routes the decision through the revision detail", async () => {
  vi.mocked(blogManagementApi.adminModerationQueue).mockResolvedValue({
    ...emptyPage, totalElements: 1, totalPages: 1, numberOfElements: 1, empty: false,
    content: [{
      revisionId: "rev-edit", postId: "post-1", slug: "festival", versionNumber: 2, version: 7,
      title: "Bản cập nhật lễ hội", categoryId: "music", authorId: "private-id", organizerId: "private-id",
      organizerName: "BTC Sao Mai", relatedEventIds: [], submittedAt: "2026-11-28T00:00:00Z",
      requestType: "EDIT", postStatus: "PUBLISHED", featuredRequested: true,
      risk: { revisionId: "rev-edit", status: "QUEUED" },
    }],
  });
  vi.mocked(blogManagementApi.adminApproveRevision).mockResolvedValue(post);
  vi.mocked(blogManagementApi.adminRejectRevision).mockResolvedValue(post);
  render(<MemoryRouter initialEntries={["/admin/blog/moderation"]}><Routes>
    <Route path="/admin/blog/moderation" element={<AdminBlogModerationQueuePage />} />
    <Route path="/admin/blog/moderation/rev-edit" element={<h1>Chi tiết phiên bản</h1>} />
  </Routes></MemoryRouter>);
  await screen.findByText("BTC Sao Mai");
  expect(screen.queryByText("private-id")).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Loại yêu cầu" }), { target: { value: "EDIT" } });
  await waitFor(() => expect(blogManagementApi.adminModerationQueue).toHaveBeenLastCalledWith(
    expect.objectContaining({ requestType: "EDIT", page: 0 }),
  ));

  await screen.findByText("BTC Sao Mai");
  expect(within(screen.getByRole("table")).getByText("Đang chờ chấm")).toBeInTheDocument();
  expect(screen.queryByTestId("risk-badge")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Rủi ro" }));
  await waitFor(() => expect(blogManagementApi.adminModerationQueue).toHaveBeenLastCalledWith(
    expect.objectContaining({ sort: "risk", direction: "desc" }),
  ));
  await screen.findByText("BTC Sao Mai");
  fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
  expect(screen.getByText("Từ chối").closest("a")).toHaveAttribute("href", "/admin/blog/moderation/rev-edit");
  fireEvent.click(screen.getByText("Duyệt bài viết"));
  expect(await screen.findByRole("heading", { name: "Chi tiết phiên bản" })).toBeInTheDocument();
  expect(blogManagementApi.adminApproveRevision).not.toHaveBeenCalled();
  expect(blogManagementApi.adminRejectRevision).not.toHaveBeenCalled();
});

afterEach(cleanup);

it("detaches classification for just the chosen post and revision", async () => {
  vi.mocked(blogManagementApi.adminDetachTerms).mockResolvedValue(post);
  render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);
  await screen.findByText("Halo Music Night");
  fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
  fireEvent.click(screen.getByText("Gỡ phân loại"));
  const dialog = screen.getByRole("dialog", { name: "Gỡ phân loại" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gỡ" }));
  await waitFor(() => expect(blogManagementApi.adminDetachTerms).toHaveBeenCalledWith("post-1", {
    expectedRevisionId: "rev", expectedVersion: 0, category: true, tags: false,
  }));
});

it("sends revision status, sorting and pagination to the list API and resets filters", async () => {
  render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);
  await screen.findByText("Halo Music Night");
  expect(within(screen.getByRole("table")).getByText("HaloTicket")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Chờ kiểm duyệt/ }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ revisionStatus: "PENDING_REVIEW", page: 0, size: 5 }),
  ));
  fireEvent.click(await screen.findByRole("button", { name: "Tiêu đề bài viết" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ sort: "title", direction: "asc" }),
  ));
  fireEvent.change(await screen.findByRole("combobox", { name: "Số bản ghi/trang" }), { target: { value: "10" } });
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ size: 10, page: 0 })));
  fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ revisionStatus: undefined })));
});

it("shows the assessed revision risk and sends both SesiScan filters and risk sorting", async () => {
  vi.mocked(blogManagementApi.adminListPosts).mockResolvedValue({
    ...emptyPage, totalElements: 1, totalPages: 1, empty: false,
    content: [{ ...post, risk: { revisionId: "rev", status: "COMPLETE", risk_level: "HIGH", risk_score: 83, complete: true } }],
  });
  render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);

  expect(await screen.findByTestId("risk-badge")).toHaveTextContent("83");
  expect(screen.queryByRole("combobox", { name: "Mức rủi ro" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Mức rủi ro" }), { target: { value: "HIGH" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Trạng thái chấm điểm" }), { target: { value: "COMPLETE" } });
  expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ riskLevel: undefined, riskStatus: undefined }));
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ riskLevel: "HIGH", riskStatus: "COMPLETE" })));
  fireEvent.click(screen.getByRole("button", { name: "Rủi ro" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({
    riskLevel: "HIGH", riskStatus: "COMPLETE", sort: "risk", direction: "desc",
  })));
});

it("filters real category counts and reloads the reordered server list", async () => {
  vi.mocked(blogManagementApi.adminMoveCategory).mockResolvedValue([
    { ...categories[1], displayOrder: 1 }, { ...categories[0], displayOrder: 2 },
  ]);
  render(<AdminBlogTaxonomyPage />);
  await screen.findByText("Âm nhạc");
  fireEvent.click(screen.getByRole("button", { name: /Đã tắt/ }));
  expect(screen.queryByText("Âm nhạc")).toBeNull();
  expect(screen.getByText("Tin tức")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Tất cả/ }));
  const newsRow = screen.getByRole("row", { name: /Tin tức/ });
  fireEvent.click(within(newsRow).getByRole("button", { name: "Đưa lên" }));
  await waitFor(() => expect(within(screen.getAllByRole("row")[1]).getByText("Tin tức")).toBeTruthy());
  expect(blogManagementApi.adminMoveCategory).toHaveBeenCalledWith("news", "up");
});

it("shows draft as a neutral status and refreshes without resetting the filter", async () => {
  vi.mocked(blogManagementApi.adminListPosts).mockResolvedValue({
    ...emptyPage, totalElements: 1, totalPages: 1, numberOfElements: 1, empty: false,
    content: [{ ...post, status: "DRAFT", latestRevision: { ...post.latestRevision, status: "DRAFT" } }],
  });
  render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);
  await screen.findByText("Halo Music Night");

  expect(screen.getByText("1 – 1 / 1").tagName).toBe("STRONG");
  const draft = screen.getByRole("button", { name: /Bản nháp/ });
  expect(draft.querySelector("[data-semantic-dot]")?.getAttribute("data-semantic-dot")).toBe("draft");
  fireEvent.click(draft);
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ status: "DRAFT" })));
  await screen.findByText("Halo Music Night");
  expect(within(screen.getByRole("table")).getByText("Bản nháp").className).toContain("bg-zinc-100");

  const previousCalls = vi.mocked(blogManagementApi.adminListPosts).mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenCalledTimes(previousCalls + 1));
  expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(expect.objectContaining({ status: "DRAFT", page: 0, size: 5 }));
});

it("keeps the table headers and an in-table empty state for posts, the queue, categories and tags", async () => {
  vi.mocked(blogManagementApi.adminListPosts).mockResolvedValue(emptyPage);
  vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue([]);

  const { rerender } = render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);
  const postsTable = screen.getByRole("table");
  expect(within(postsTable).getByRole("columnheader", { name: "Tiêu đề bài viết" })).toBeTruthy();
  expect(await within(postsTable).findByText("Chưa có bài viết nào")).toBeTruthy();

  rerender(<MemoryRouter><AdminBlogModerationQueuePage /></MemoryRouter>);
  const queueTable = screen.getByRole("table");
  expect(within(queueTable).getByRole("columnheader", { name: "Bài viết" })).toBeTruthy();
  expect(within(queueTable).getByRole("columnheader", { name: "STT" })).toBeTruthy();
  expect(await within(queueTable).findByText("Không có bài viết nào đang chờ kiểm duyệt")).toBeTruthy();
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>("button", { name: "Làm mới" }).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await waitFor(() => expect(blogManagementApi.adminModerationQueue).toHaveBeenCalledTimes(2));

  rerender(<MemoryRouter><AdminBlogTaxonomyPage /></MemoryRouter>);
  const taxonomyTable = screen.getByRole("table");
  fireEvent.click(screen.getByRole("button", { name: "Thêm danh mục" }));
  expect(screen.getByRole("dialog", { name: "Thêm danh mục mới" })).toBeTruthy();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hủy" }));
  expect(within(taxonomyTable).getByRole("columnheader", { name: "Tên danh mục" })).toBeTruthy();
  expect(await within(taxonomyTable).findByText("Chưa có danh mục nào")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Thẻ" }));
  expect(within(taxonomyTable).getByRole("columnheader", { name: "Tên thẻ" })).toBeTruthy();
  expect(within(taxonomyTable).getByRole("columnheader", { name: "Cập nhật lần cuối" })).toBeTruthy();
  expect(within(taxonomyTable).getByText("Chưa có thẻ nào")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ" }));
  expect(screen.getByRole("dialog", { name: "Thêm thẻ mới" })).toBeTruthy();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hủy" }));
  const previousTagCalls = vi.mocked(blogManagementApi.adminListTags).mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await waitFor(() => expect(blogManagementApi.adminListTags).toHaveBeenCalledTimes(previousTagCalls + 1));
});

it("uses from/to date filters across posts, moderation and taxonomy tables and supports resizable column headers", async () => {
  const today = new Date().toISOString().slice(0, 10);
  vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue([
    { ...categories[0], updatedAt: `${today}T08:00:00Z` },
    { ...categories[1], updatedAt: "2020-01-10T08:00:00Z" },
  ]);
  vi.mocked(blogManagementApi.adminListTags).mockResolvedValue([
    { id: "tag-1", name: "Live", slug: "live", updatedAt: `${today}T09:00:00Z` },
    { id: "tag-2", name: "Old", slug: "old", updatedAt: "2020-01-10T09:00:00Z" },
  ]);

  const { rerender } = render(<MemoryRouter><AdminBlogPostsPage /></MemoryRouter>);
  await screen.findByText("Halo Music Night");
  expect(screen.queryByPlaceholderText(/Mã BTC/i)).toBeNull();

  const postsTable = screen.getByRole("table");
  const separators = within(postsTable).getAllByRole("separator");
  expect(separators.length).toBeGreaterThanOrEqual(7);
  fireEvent.pointerDown(separators[1], { clientX: 200 });
  fireEvent.pointerMove(window, { clientX: 260 });
  fireEvent.pointerUp(window);
  expect(postsTable.className).toContain("blog-management-table-resizable");
  fireEvent.doubleClick(separators[1]);
  expect(postsTable.className).not.toContain("blog-management-table-resizable");

  expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  expect(screen.getByLabelText("Từ ngày")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-28" } });
  expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ fromDate: undefined, toDate: undefined }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ fromDate: "2026-11-01", toDate: "2026-11-28", page: 0 }),
  ));
  fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
  await waitFor(() => expect(blogManagementApi.adminListPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ fromDate: undefined, toDate: undefined }),
  ));

  rerender(<MemoryRouter><AdminBlogModerationQueuePage /></MemoryRouter>);
  expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  expect(screen.getByLabelText("Từ ngày")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-11-10" } });
  fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-20" } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  await waitFor(() => expect(blogManagementApi.adminModerationQueue).toHaveBeenLastCalledWith(
    expect.objectContaining({ fromDate: "2026-11-10", toDate: "2026-11-20", page: 0 }),
  ));

  rerender(<AdminBlogTaxonomyPage />);
  await screen.findByText("Âm nhạc");
  expect(screen.getByText("Tin tức")).toBeTruthy();
  expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  expect(screen.getByLabelText("Từ ngày")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: today } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  expect(screen.getByText("Âm nhạc")).toBeTruthy();
  expect(screen.queryByText("Tin tức")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Thẻ" }));
  expect(screen.getByText("#Live")).toBeTruthy();
  expect(screen.getByText("#Old")).toBeTruthy();
  expect(screen.getByLabelText("Từ ngày")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  expect(screen.getByLabelText("Từ ngày")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: today } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  expect(screen.getByText("#Live")).toBeTruthy();
  expect(screen.queryByText("#Old")).toBeNull();
});
