// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
      adminGetRevisionRisk: vi.fn(),
      adminRecheckRevisionRisk: vi.fn(),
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

  it("shows revision-specific SesiScan results and requires confirmation with a reason to approve high risk", async () => {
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
          submittedAt: "2026-11-19T10:00:00Z",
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
            { type: "paragraph", content: [{ type: "text", text: "Một đoạn khác lặp lại bản chờ duyệt mới" }] },
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Mục mở đầu" }] },
          ],
        },
        categoryId: "cat-1",
        tagIds: [],
        relatedEventIds: [],
        readingTime: 2,
        submittedAt: "2026-11-27T10:00:00Z",
        featuredRequested: true,
        coverMediaId: "cover-photo",
        coverAlt: "Ảnh bìa bản chỉnh sửa",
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
        submittedAt: "2026-11-19T10:00:00Z",
      },
      history: [],
      media: { "cover-photo": "https://example.com/cover.jpg" },
      submittedByName: "Trần Công Minh",
    };

    vi.mocked(blogManagementApi.adminModerationDetail).mockResolvedValue(detail);
    vi.mocked(blogManagementApi.adminGetRevisionRisk).mockImplementation(async (id) => ({
      revisionId: id, status: "COMPLETE", risk_level: id === "rev-pub" ? "LOW" : "HIGH",
      risk_score: id === "rev-pub" ? 5 : 82, complete: true, stored: true, ruleset_version: "blog-v1",
      assessed_at: "2026-11-27T10:01:00Z",
      ...(id === "rev-pending" ? {
        coverage: { rules: true, signals: { assessed: 3, total: 5, missing: ["UNAVAILABLE:blog_image"] }, ai: "ran", ai_meta: { text_truncated: true } },
        reason_items: [{
          code: "RULE_EXAMPLE", layer: "RULE", message: "Cần xem lại nội dung", weight: 82,
          evidence: [{ field: "content", start: 9, text: "bản chờ duyệt mới" }, { field: "title", text: "trích dẫn không khớp" }],
        }],
      } : {}),
    }));
    vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue([
      { id: "cat-1", name: "Âm nhạc", slug: "am-nhac", displayOrder: 1, active: true },
    ]);
    vi.mocked(blogManagementApi.adminListTags).mockResolvedValue([]);
    vi.mocked(blogManagementApi.adminApproveRevision).mockResolvedValue(detail.post);
    vi.mocked(blogManagementApi.adminRecheckRevisionRisk).mockResolvedValue({
      revisionId: "rev-pending", status: "QUEUED", risk_level: "HIGH", risk_score: 82,
    });

    const scrollHeight = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.id === "blog-moderation-preview" && this.classList.contains("overflow-clip") ? 640 : 0;
    });
    render(
      <MemoryRouter initialEntries={["/admin/blog/moderation/rev-pending"]}>
        <Routes>
          <Route path="/admin/blog/moderation/:revisionId" element={<AdminBlogModerationDetailPage />} />
          <Route path="/admin/blog/moderation" element={<div>Queue</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Nội dung bản chờ duyệt mới")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Chi tiết yêu cầu kiểm duyệt" })).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary");
    expect(within(sidebar).getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "Thông tin yêu cầu",
      "Checklist kiểm duyệt",
      "Ghi chú nội bộ",
      "Quyết định kiểm duyệt",
      "Lịch sử kiểm duyệt",
    ]);
    expect(within(sidebar).getAllByRole("checkbox")).toHaveLength(6);
    expect(screen.getAllByRole("heading", { name: "Thông tin yêu cầu" })).toHaveLength(1);
    expect(screen.getAllByRole("img", { name: "Ảnh bìa bản chỉnh sửa" })).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Ảnh bìa bản chỉnh sửa" }).closest("article")).toBeNull();
    const tocToggle = screen.getByRole("button", { name: "Mở rộng mục lục" });
    expect(tocToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("heading", { name: "Nội dung bài viết" })).toBeInTheDocument();
    const bodyPreview = document.getElementById("blog-moderation-preview");
    expect(bodyPreview).not.toBeNull();
    expect(bodyPreview).not.toContainElement(tocToggle);
    expect(bodyPreview).toContainElement(screen.getByText("Nội dung bản chờ duyệt mới"));
    expect(bodyPreview).not.toContainElement(screen.getByRole("heading", { level: 1, name: "Tiêu đề bản chỉnh sửa chờ duyệt" }));
    expect(bodyPreview).not.toContainElement(screen.getByText("Mô tả mới"));
    const expand = await screen.findByRole("button", { name: "Xem đầy đủ nội dung" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expand);
    const collapse = screen.getByRole("button", { name: "Thu gọn nội dung" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapse);
    expect(screen.getByRole("button", { name: "Xem đầy đủ nội dung" })).toBeInTheDocument();
    const compareBtn = screen.getByRole("button", { name: "So sánh phiên bản" });
    const viewApprovedBtn = screen.getByRole("button", { name: "Xem phiên bản đã duyệt" });
    expect(compareBtn.parentElement?.className).toContain("grid-cols-2");
    expect(viewApprovedBtn.parentElement).toBe(compareBtn.parentElement);
    const approveBtn = screen.getByRole("button", { name: "Phê duyệt cập nhật" });
    const requestRevisionBtn = screen.getByRole("button", { name: "Yêu cầu chỉnh sửa" });
    const rejectBtn = screen.getByRole("button", { name: "Từ chối duyệt" });
    expect(approveBtn.className).toContain("bg-emerald-600");
    expect(approveBtn.className).toContain("rounded-xl");
    expect(requestRevisionBtn.className).toContain("rounded-xl");
    expect(rejectBtn.className).toContain("rounded-xl");
    scrollHeight.mockRestore();
    const note = screen.getByRole("textbox", { name: "Ghi chú kiểm duyệt (tùy chọn khi duyệt)" });
    expect(screen.getByText("0/500")).toBeInTheDocument();
    fireEvent.change(note, { target: { value: "Đã kiểm tra bài viết" } });
    expect(screen.getByText("20/500")).toBeInTheDocument();
    expect(screen.getAllByText("BTC Ánh Dương").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Trần Công Minh")).toBeInTheDocument();
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
    expect(screen.queryByText("org-1")).not.toBeInTheDocument();
    const finding = await screen.findByText("Cần xem lại nội dung");
    const findingDetails = finding.closest("details");
    expect(findingDetails).not.toBeNull();
    fireEvent.click(findingDetails!.querySelector("summary")!);
    const quoteLink = screen.getByRole("button", { name: "bản chờ duyệt mới" });
    fireEvent.click(quoteLink);
    expect(document.getSelection()?.toString()).toBe("bản chờ duyệt mới");
    expect(screen.getByRole("button", { name: "Thu gọn nội dung" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn nội dung" }));
    expect(screen.getByText("trích dẫn không khớp").closest("button")).toBeNull();
    expect(screen.getByText("Kết quả phân tích AI")).toBeInTheDocument();
    expect(screen.queryByText(/đã chạy/i)).not.toBeInTheDocument();
    expect(screen.getByText("Bài viết vượt giới hạn đọc của AI. Kết quả AI chỉ phản ánh phần nội dung đã đọc.")).toBeInTheDocument();
    expect(screen.getByText(/Bộ luật blog-v1.*Đã lưu kết quả/)).toBeInTheDocument();

    vi.mocked(blogManagementApi.adminModerationDetail).mockResolvedValue({
      ...detail,
      history: [
        { id: "audit-recheck", postId: "post-1", revisionId: "rev-pending", action: "RISK_RECHECKED", createdAt: "2026-11-27T10:30:00Z" },
        { id: "audit-scored", postId: "post-1", revisionId: "rev-pending", action: "RISK_COMPLETED", createdAt: "2026-11-27T10:01:00Z",
          riskScore: 82, riskLevel: "HIGH", rulesetVersion: "blog-v1" },
      ],
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const recheckBtn = screen.getByRole("button", { name: "Chấm lại" });
      await act(async () => {
        fireEvent.click(recheckBtn);
        fireEvent.click(recheckBtn);
      });
      expect(blogManagementApi.adminRecheckRevisionRisk).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Đang chờ chấm")).toBeInTheDocument();
      expect(screen.queryByText("Yêu cầu SesiScan chấm lại")).not.toBeInTheDocument();
      const scoredEntry = within(screen.getByText("SesiScan đã chấm").closest("li")!);
      expect(scoredEntry.getByText("Phiên bản v2")).toBeInTheDocument();
      expect(scoredEntry.getByText("Cao 82/100")).toBeInTheDocument();
      expect(blogManagementApi.adminRecheckRevisionRisk).toHaveBeenCalledWith("rev-pending");
      vi.mocked(blogManagementApi.adminGetRevisionRisk).mockRejectedValueOnce(new Error("poll failed"));
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      expect(screen.getByRole("alert")).toHaveTextContent("Không thể tải kết quả SesiScan.");
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Thử lại" })); });
      expect(blogManagementApi.adminGetRevisionRisk).toHaveBeenCalledTimes(4);
      expect(screen.getByText("Cần xem lại nội dung")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    // Chuyển sang xem bản đang công khai
    fireEvent.click(screen.getByRole("button", { name: "Xem phiên bản đã duyệt" }));
    expect(screen.getByText("Nội dung đang hiển thị cho khách")).toBeInTheDocument();
    expect(screen.getAllByText("5/100").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Phê duyệt cập nhật" })).toBeDisabled();
    expect(note).toHaveValue("Đã kiểm tra bài viết");

    // Chuyển sang so sánh thay đổi
    fireEvent.click(screen.getByRole("button", { name: "So sánh phiên bản" }));
    expect(screen.getByText("Tiêu đề bản đang công khai")).toBeInTheDocument();
    expect(screen.getByText("Tiêu đề bản chỉnh sửa chờ duyệt")).toBeInTheDocument();
    expect(screen.getAllByTestId("risk-badge").map((badge) => badge.getAttribute("data-level"))).toEqual(["LOW", "HIGH"]);

    // Duyệt và kiểm tra expectedVersion === 14 (Revision.version, không phải versionNumber = 2)
    expect(screen.getByRole("button", { name: "Phê duyệt cập nhật" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "So sánh phiên bản" }));
    expect(note).toHaveValue("Đã kiểm tra bài viết");
    fireEvent.click(screen.getByRole("button", { name: "Phê duyệt cập nhật" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Phê duyệt cập nhật" });
    expect(confirm).toBeDisabled();
    fireEvent.click(dialog.getByRole("checkbox", { name: "Tôi đã xem kết quả và xác nhận vẫn duyệt phiên bản này." }));
    fireEvent.click(dialog.getByRole("checkbox", { name: "Đưa bài vào mục nổi bật" }));
    fireEvent.change(dialog.getByRole("textbox", { name: "Lý do duyệt dù rủi ro cao" }), { target: { value: "   " } });
    expect(confirm).toBeDisabled();
    fireEvent.change(dialog.getByRole("textbox", { name: "Lý do duyệt dù rủi ro cao" }), { target: { value: " Đã xác minh thông tin " } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(blogManagementApi.adminApproveRevision).toHaveBeenCalledWith("rev-pending", {
        expectedVersion: 14,
        reason: "Đã kiểm tra bài viết",
        featured: true,
        confirmHighRisk: true,
        overrideReason: "Đã xác minh thông tin",
      });
    });
  });

  it("renders organizer avatar when provided, falls back to initial, and supports rejection action on new post", async () => {
    const detail: BlogModerationDetail = {
      post: {
        id: "post-logo",
        slug: "su-kien-logo",
        status: "DRAFT",
        authorType: "ORGANIZER",
        authorId: "user-2",
        organizerId: "org-2",
        author: { name: "VinPalace", type: "ORGANIZER", avatarUrl: "https://example.com/vinpalace-logo.png" },
        latestRevision: {
          id: "rev-logo",
          postId: "post-logo",
          versionNumber: 1,
          version: 7,
          status: "PENDING_REVIEW",
          title: "Bài viết có logo BTC",
          excerpt: "Mô tả ngắn",
          content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nội dung chi tiết" }] }] },
          categoryId: "cat-1",
          tagIds: [],
          relatedEventIds: [],
          readingTime: 1,
          submittedAt: "2026-12-01T10:00:00Z",
        },
        viewCount: 0,
        featured: false,
        hasPendingRevision: true,
      },
      revision: {
        id: "rev-logo",
        postId: "post-logo",
        versionNumber: 1,
        version: 7,
        status: "PENDING_REVIEW",
        title: "Bài viết có logo BTC",
        excerpt: "Mô tả ngắn",
        content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nội dung chi tiết" }] }] },
        categoryId: "cat-1",
        tagIds: [],
        relatedEventIds: [],
        readingTime: 1,
        submittedAt: "2026-12-01T10:00:00Z",
      },
      history: [],
    };

    vi.mocked(blogManagementApi.adminModerationDetail).mockResolvedValue(detail);
    vi.mocked(blogManagementApi.adminGetRevisionRisk).mockResolvedValue({
      revisionId: "rev-logo",
      status: "COMPLETE",
      risk_level: "LOW",
      risk_score: 0,
      complete: true,
      coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "ran" },
      reason_items: [],
    });
    vi.mocked(blogManagementApi.adminListCategories).mockResolvedValue([]);
    vi.mocked(blogManagementApi.adminListTags).mockResolvedValue([]);
    vi.mocked(blogManagementApi.adminRejectRevision).mockResolvedValue(detail.post);

    render(
      <MemoryRouter initialEntries={["/admin/blog/moderation/rev-logo"]}>
        <Routes>
          <Route path="/admin/blog/moderation/:revisionId" element={<AdminBlogModerationDetailPage />} />
          <Route path="/admin/blog/moderation" element={<div>Queue</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const logoImg = await screen.findByRole("img", { name: "VinPalace" });
    expect(logoImg).toHaveAttribute("src", "https://example.com/vinpalace-logo.png");
    fireEvent.error(logoImg);
    expect(screen.queryByRole("img", { name: "VinPalace" })).not.toBeInTheDocument();
    expect(screen.getByText("V")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Duyệt và xuất bản" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Yêu cầu chỉnh sửa" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Yêu cầu chỉnh sửa bài viết")).toBeInTheDocument();
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "Cần bổ sung thời gian diễn ra sự kiện" } });
    fireEvent.click(dialog.getByRole("button", { name: "Gửi yêu cầu chỉnh sửa" }));

    await waitFor(() => {
      expect(blogManagementApi.adminRejectRevision).toHaveBeenCalledWith("rev-logo", {
        expectedVersion: 7,
        reason: "Cần bổ sung thời gian diễn ra sự kiện",
        requestChanges: true,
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
