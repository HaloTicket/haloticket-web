// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryRouter,
  Link,
  Outlet,
  RouterProvider,
  useParams,
} from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import { BlogEditorWorkspace } from "@/components/blog/management/BlogEditorWorkspace";
import { OrganizerPostEditorPage } from "@/features/organizer/blog/OrganizerPostEditorPage";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi } from "@/services/blogManagementApi";
import { eventApi, type EventApiData } from "@/services/eventApi";
import { organizerApi } from "@/services/organizerApi";
import type { BlogManagePost } from "@/types/blog";

vi.mock("@/services/blogManagementApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/blogManagementApi")>();
  return {
    ...actual,
    blogManagementApi: {
      ...actual.blogManagementApi,
      organizerCreatePost: vi.fn(),
      organizerSaveDraft: vi.fn(),
      organizerGetPost: vi.fn(),
      organizerSubmit: vi.fn(),
      organizerRevisions: vi.fn(),
      organizerAudit: vi.fn(),
      organizerCreateTag: vi.fn(),
      uploadMedia: vi.fn(),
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
    },
  };
});

vi.mock("@/services/eventApi", () => ({
  eventApi: {
    getMyEvents: vi.fn(),
  },
}));

vi.mock("@/services/organizerApi", () => ({
  organizerApi: {
    getOrganizerProfile: vi.fn(),
  },
}));

// Giả lập gọn nhẹ Rich Text editor để tập trung kiểm thử điều hướng useBlocker và vòng đời tạo bài.
vi.mock("@/components/blog/management/BlogRichTextEditor", () => ({
  BlogRichTextEditor: () => <div data-testid="mock-rich-text-editor" />,
}));

function makeCreatedPost(overrides: Partial<BlogManagePost> = {}): BlogManagePost {
  return {
    id: "post-new-1",
    slug: "bai-viet-moi",
    status: "DRAFT",
    authorType: "ORGANIZER",
    authorId: "user-1",
    organizerId: "org-1",
    publishedRevisionId: null,
    latestRevision: {
      id: "rev-1",
      postId: "post-new-1",
      versionNumber: 1,
      version: 1,
      status: "DRAFT",
      title: "Tiêu đề 1",
      excerpt: "",
      content: { type: "doc", content: [{ type: "paragraph" }] },
      categoryId: "cat-1",
      tagIds: [],
      relatedEventIds: [],
      readingTime: 1,
    },
    publishedRevision: null,
    viewCount: 0,
    featured: false,
    hasPendingRevision: false,
    ...overrides,
  };
}

function EditorRouteAdapter() {
  const { postId } = useParams<{ postId?: string }>();
  return (
    <BlogEditorWorkspace
      scope="organizer"
      postId={postId}
      backPath="/organizer/my-posts"
      backLabel="Bài viết của tôi"
      buildEditPath={(id) => `/organizer/my-posts/${id}/edit`}
    />
  );
}

function renderWithDataRouter(initialEntries: string[]) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <div>
            <nav>
              <Link to="/organizer/my-events">Sự kiện của tôi</Link>
            </nav>
            <Outlet />
          </div>
        ),
        children: [
          { path: "organizer/my-events", element: <div>MY_EVENTS_PAGE</div> },
          { path: "organizer/my-posts", element: <div>MY_POSTS_PAGE</div> },
          { path: "organizer/my-posts/new", element: <EditorRouteAdapter /> },
          { path: "organizer/my-posts/:postId/edit", element: <EditorRouteAdapter /> },
        ],
      },
    ],
    { initialEntries },
  );

  const utils = render(<RouterProvider router={router} />);
  return { router, ...utils };
}

describe("BlogEditorWorkspace — React Router unsaved blocker & safe first-create URL sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.mocked(blogApi.getCategories).mockResolvedValue([
      { id: "cat-1", name: "Tin tức", slug: "tin-tuc" },
    ]);
    vi.mocked(blogApi.getTags).mockResolvedValue([]);
    vi.mocked(eventApi.getMyEvents).mockResolvedValue([]);
    vi.mocked(organizerApi.getOrganizerProfile).mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("previews the cover locally and uploads it only on explicit save", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = vi.fn(() => "blob:http://localhost/cover-preview");
      static revokeObjectURL = vi.fn();
    });
    const created = makeCreatedPost();
    vi.mocked(blogManagementApi.organizerCreatePost).mockResolvedValue(created);
    vi.mocked(blogManagementApi.uploadMedia).mockResolvedValue({ id: "cover-1", url: "https://assets.example.test/cover.png" });
    const { container } = renderWithDataRouter(["/organizer/my-posts/new"]);
    const file = new File(["cover"], "cover.png", { type: "image/png" });
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!;

    fireEvent.change(await screen.findByLabelText(/Tiêu đề bài viết/i), { target: { value: "Bài có ảnh bìa" } });
    fireEvent.change(input, { target: { files: [new File(["old"], "discarded.png", { type: "image/png" })] } });
    fireEvent.change(input, { target: { files: [file] } });
    await act(async () => { vi.advanceTimersByTime(2000); });

    expect(blogManagementApi.uploadMedia).not.toHaveBeenCalled();
    expect(blogManagementApi.organizerCreatePost).not.toHaveBeenCalled();
    expect(screen.getByRole("img", { name: "Ảnh bìa bài viết" })).toHaveAttribute("src", "blob:http://localhost/cover-preview");

    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() => expect(blogManagementApi.organizerCreatePost).toHaveBeenCalledWith(
      expect.objectContaining({ coverMediaId: "cover-1" }),
    ));
    expect(blogManagementApi.uploadMedia).toHaveBeenCalledExactlyOnceWith("organizer", file, "cover");
  });

  it("stages new tags with a red remove button, saves drafts without creating them, and persists them only on submit", async () => {
    vi.mocked(blogApi.getTags).mockResolvedValue([{ id: "existing-tag", name: "Live", slug: "live" }]);
    vi.mocked(blogManagementApi.organizerCreateTag).mockResolvedValue({ id: "new-tag", name: "Nhạc indie", slug: "nhac-indie" });
    const created = makeCreatedPost();
    vi.mocked(blogManagementApi.organizerCreatePost).mockResolvedValue(created);
    vi.mocked(blogManagementApi.organizerSaveDraft).mockResolvedValue(
      makeCreatedPost({ latestRevision: { ...created.latestRevision, version: 2 } }),
    );
    vi.mocked(blogManagementApi.organizerSubmit).mockResolvedValue(
      makeCreatedPost({ latestRevision: { ...created.latestRevision, status: "PENDING_REVIEW", version: 3 } }),
    );
    renderWithDataRouter(["/organizer/my-posts/new"]);

    fireEvent.click(await screen.findByRole("button", { name: "#Live" }));
    fireEvent.change(screen.getByLabelText("Tên thẻ mới"), { target: { value: "#Nhạc nháp" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo thẻ" }));
    expect(screen.getByText("#Nhạc nháp")).toBeVisible();
    const removeNewBtn = screen.getByRole("button", { name: /Xóa thẻ mới Nhạc nháp/i });
    expect(removeNewBtn.className).toContain("text-rose-600");
    expect(blogManagementApi.organizerCreateTag).not.toHaveBeenCalled();

    // Xóa thẻ vừa tạo bằng nút X màu đỏ
    fireEvent.click(removeNewBtn);
    expect(screen.queryByText("#Nhạc nháp")).not.toBeInTheDocument();

    // Tạo lại thẻ mới rồi Lưu nháp -> vẫn lưu bản nháp, chưa gọi organizerCreateTag
    fireEvent.change(screen.getByLabelText("Tên thẻ mới"), { target: { value: "#Nhạc indie" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo thẻ" }));
    expect(screen.getByText("#Nhạc indie")).toBeVisible();

    fireEvent.change(screen.getByLabelText(/Tiêu đề bài viết/i), { target: { value: "Bài có thẻ mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() => expect(blogManagementApi.organizerCreatePost).toHaveBeenCalledWith(
      expect.objectContaining({ tagIds: ["existing-tag"] }),
    ));
    expect(blogManagementApi.organizerCreateTag).not.toHaveBeenCalled();
    expect(screen.getByText("#Nhạc indie")).toBeVisible();

    // Khi Gửi duyệt mới gọi organizerCreateTag và lưu tagIds đầy đủ rồi submit
    fireEvent.click(screen.getByRole("button", { name: /Gửi duyệt/i }));
    expect(await screen.findByText("MY_POSTS_PAGE")).toBeInTheDocument();
    expect(blogManagementApi.organizerCreateTag).toHaveBeenCalledExactlyOnceWith("Nhạc indie");
    expect(blogManagementApi.organizerSaveDraft).toHaveBeenCalledWith(
      created.id,
      expect.objectContaining({ tagIds: ["existing-tag", "new-tag"] }),
    );
    expect(blogManagementApi.organizerSubmit).toHaveBeenCalledOnce();
  });

  it("blocks sidebar links and browser back while dirty, and proceeds only after confirmation", async () => {
    const { router } = renderWithDataRouter(["/organizer/my-posts", "/organizer/my-posts/new"]);

    const titleInput = await screen.findByLabelText(/Tiêu đề bài viết/i);
    fireEvent.change(titleInput, { target: { value: "Nội dung chưa lưu" } });

    // Bấm link sidebar khi đang dirty -> bị chặn và hiện hộp thoại xác nhận
    fireEvent.click(screen.getByRole("link", { name: "Sự kiện của tôi" }));
    expect(await screen.findByText(/Rời trang khi có thay đổi chưa lưu/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/organizer/my-posts/new");

    // Chọn Ở lại chỉnh sửa -> giữ nguyên trang và dữ liệu vừa nhập
    fireEvent.click(screen.getByRole("button", { name: /Ở lại chỉnh sửa/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Rời trang khi có thay đổi chưa lưu/i)).not.toBeInTheDocument();
    });
    expect(titleInput).toHaveValue("Nội dung chưa lưu");

    // Nhấn nút Back của trình duyệt -> cũng bị chặn
    await act(async () => {
      await router.navigate(-1);
    });
    expect(await screen.findByText(/Rời trang khi có thay đổi chưa lưu/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/organizer/my-posts/new");

    // Xác nhận rời khỏi trang -> điều hướng quay lại danh sách thành công
    fireEvent.click(screen.getByRole("button", { name: /Rời khỏi trang/i }));
    expect(await screen.findByText("MY_POSTS_PAGE")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/organizer/my-posts");
  });

  it("allows valid submit navigation without showing the unsaved-change confirmation modal", async () => {
    const created = makeCreatedPost();
    const submitted = makeCreatedPost({
      latestRevision: { ...created.latestRevision, status: "PENDING_REVIEW", version: 2 },
    });
    vi.mocked(blogManagementApi.organizerCreatePost).mockResolvedValue(created);
    vi.mocked(blogManagementApi.organizerSubmit).mockResolvedValue(submitted);

    const { router } = renderWithDataRouter(["/organizer/my-posts/new"]);

    const titleInput = await screen.findByLabelText(/Tiêu đề bài viết/i);
    fireEvent.change(titleInput, { target: { value: "Tiêu đề 1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Yêu cầu bài viết nổi bật" }));

    fireEvent.click(screen.getByRole("button", { name: /Gửi duyệt/i }));

    expect(await screen.findByText("MY_POSTS_PAGE")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/organizer/my-posts");
    expect(screen.queryByText(/Rời trang khi có thay đổi chưa lưu/i)).not.toBeInTheDocument();
    expect(blogManagementApi.organizerCreatePost).toHaveBeenCalledWith(expect.objectContaining({ featuredRequested: true }));
  });

  it("keeps edits typed while first create is in flight and replaces URL only after the draft is clean", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    let resolveCreate!: (post: BlogManagePost) => void;
    const createPromise = new Promise<BlogManagePost>((res) => {
      resolveCreate = res;
    });
    vi.mocked(blogManagementApi.organizerCreatePost).mockReturnValue(createPromise);
    vi.mocked(blogManagementApi.organizerSaveDraft).mockResolvedValue(
      makeCreatedPost({
        latestRevision: {
          ...makeCreatedPost().latestRevision,
          version: 2,
          title: "Tiêu đề 1 - gõ thêm khi đang tạo",
        },
      }),
    );

    const { router } = renderWithDataRouter(["/organizer/my-posts/new"]);

    const titleInput = await screen.findByLabelText(/Tiêu đề bài viết/i);
    fireEvent.change(titleInput, { target: { value: "Tiêu đề 1" } });

    // Kích hoạt lưu lần đầu (POST create đang bay)
    fireEvent.click(screen.getByRole("button", { name: /Lưu nháp/i }));
    await waitFor(() => {
      expect(blogManagementApi.organizerCreatePost).toHaveBeenCalledTimes(1);
    });

    // Trong lúc POST chưa xong, người dùng tiếp tục gõ nội dung mới
    fireEvent.change(titleInput, { target: { value: "Tiêu đề 1 - gõ thêm khi đang tạo" } });

    // POST hoàn tất: KHÔNG được đổi URL ngay khi vẫn còn thay đổi chưa lưu, và KHÔNG ghi đè input
    await act(async () => {
      resolveCreate(makeCreatedPost());
      await Promise.resolve();
    });

    expect(router.state.location.pathname).toBe("/organizer/my-posts/new");
    expect(titleInput).toHaveValue("Tiêu đề 1 - gõ thêm khi đang tạo");
    expect(blogManagementApi.organizerGetPost).not.toHaveBeenCalled();

    // Sau debounce, autosave gửi PATCH với expectedVersion=1 cho nội dung mới hơn
    await act(async () => {
      vi.advanceTimersByTime(1600);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(blogManagementApi.organizerSaveDraft).toHaveBeenCalledWith(
        "post-new-1",
        expect.objectContaining({
          expectedRevisionId: "rev-1",
          expectedVersion: 1,
          title: "Tiêu đề 1 - gõ thêm khi đang tạo",
        }),
      );
    });

    // Khi đã sạch hoàn toàn -> URL tự đồng bộ sang /:id/edit mà không gọi lại organizerGetPost
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/organizer/my-posts/post-new-1/edit");
    });
    expect(blogManagementApi.organizerGetPost).not.toHaveBeenCalled();
    expect(titleInput).toHaveValue("Tiêu đề 1 - gõ thêm khi đang tạo");
  });

  it("lets organizer choose BTC when no event is linked and auto-selects event BTC in Event Manage mode", async () => {
    vi.mocked(eventApi.getMyEvents).mockResolvedValue([
      {
        id: "evt-1",
        title: "Aurora Live",
        organizer: { id: "org-prof-1", name: "BTC Aurora", avatar: "" },
      } as unknown as EventApiData,
    ]);
    vi.mocked(blogManagementApi.organizerCreatePost).mockResolvedValue(
      makeCreatedPost({ organizerProfileId: "org-prof-1" }),
    );

    renderWithDataRouter(["/organizer/my-posts/new"]);
    const orgSelect = await screen.findByLabelText(/Ban tổ chức sự kiện/i);
    expect(await screen.findByRole("option", { name: /BTC Aurora/i })).toBeInTheDocument();

    fireEvent.change(orgSelect, { target: { value: "org-prof-1" } });
    fireEvent.change(screen.getByLabelText(/Tiêu đề bài viết/i), {
      target: { value: "Bài viết chọn BTC trước" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu nháp/i }));

    await waitFor(() => {
      expect(blogManagementApi.organizerCreatePost).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Bài viết chọn BTC trước",
          organizerProfileId: "org-prof-1",
        }),
      );
    });
  });

  it("auto-selects and locks the event BTC in Event Manage mode", async () => {
    vi.mocked(eventApi.getMyEvents).mockResolvedValue([
      {
        id: "evt-1",
        title: "Aurora Live",
        organizer: { id: "org-prof-1", name: "BTC Aurora", avatar: "" },
      } as unknown as EventApiData,
    ]);

    const eventRouter = createMemoryRouter(
      [
        {
          path: "/organizer/events/:eventId/manage/posts/new",
          element: (
            <BlogEditorWorkspace
              scope="organizer"
              preselectedEventId="evt-1"
              backPath="/organizer/events/evt-1/manage/posts"
              backLabel="Bài viết sự kiện"
            />
          ),
        },
      ],
      { initialEntries: ["/organizer/events/evt-1/manage/posts/new"] },
    );
    render(<RouterProvider router={eventRouter} />);
    await waitFor(() => {
      const select = screen.getByLabelText(/Ban tổ chức sự kiện/i) as HTMLSelectElement;
      expect(select.value).toBe("org-prof-1");
      expect(select.disabled).toBe(true);
    });
  });

  it("surfaces targeted moderation notice and reason when OrganizerPostEditorPage receives ?revisionId=", async () => {
    const post = makeCreatedPost({
      status: "UNPUBLISHED",
      latestRevision: {
        ...makeCreatedPost().latestRevision,
        id: "rev-1",
        status: "APPROVED",
      },
    });
    vi.mocked(blogManagementApi.organizerGetPost).mockResolvedValue(post);
    vi.mocked(blogManagementApi.organizerRevisions).mockResolvedValue([post.latestRevision]);
    vi.mocked(blogManagementApi.organizerAudit).mockResolvedValue([
      {
        id: "audit-1",
        postId: "post-new-1",
        revisionId: "rev-1",
        action: "UNPUBLISH",
        reason: "Ảnh bìa vi phạm bản quyền",
        createdAt: "2026-01-05T10:00:00Z",
      },
    ]);

    const editorRouter = createMemoryRouter(
      [
        {
          path: "/organizer/my-posts/:postId/edit",
          element: <OrganizerPostEditorPage />,
        },
      ],
      { initialEntries: ["/organizer/my-posts/post-new-1/edit?revisionId=rev-1"] },
    );

    render(<RouterProvider router={editorRouter} />);

    await waitFor(() => {
      expect(screen.getByText(/Thông báo kiểm duyệt · v1/)).toBeInTheDocument();
      expect(screen.getByText("Ảnh bìa vi phạm bản quyền")).toBeInTheDocument();
    });
  });
});
