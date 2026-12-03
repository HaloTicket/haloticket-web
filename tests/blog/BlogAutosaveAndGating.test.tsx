// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBlogAutosave } from "@/components/blog/management/useBlogAutosave";
import { extractBlogApiError } from "@/services/blogManagementApi";
import {
  extractEventCardIds,
  getAdminPostActions,
  getOrganizerPostActions,
  mapBlogErrorMessage,
  sanitizeDocForSave,
  stripUnlinkedEventCards,
} from "@/utils/blogManagement";
import type { BlogDraftRequest, BlogManagePost, BlogRichTextDoc } from "@/types/blog";

function makePost(overrides: Partial<BlogManagePost> = {}): BlogManagePost {
  const baseRevision = {
    id: "rev-1",
    postId: "post-1",
    versionNumber: 3,
    version: 7,
    status: "DRAFT" as const,
    title: "Bài viết thử nghiệm",
    excerpt: "Mô tả ngắn",
    content: { type: "doc" as const, content: [{ type: "paragraph" }] },
    categoryId: "cat-1",
    tagIds: [],
    relatedEventIds: ["evt-1"],
    readingTime: 1,
  };
  return {
    id: "post-1",
    slug: "bai-viet-thu-nghiem",
    status: "DRAFT",
    authorType: "ORGANIZER",
    authorId: "user-1",
    organizerId: "org-1",
    publishedRevisionId: null,
    latestRevision: baseRevision,
    publishedRevision: null,
    viewCount: 0,
    featured: false,
    featuredOrder: null,
    hasPendingRevision: false,
    ...overrides,
  };
}

describe("useBlogAutosave — debounced serial saves & conflict protection", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses Revision.version (not versionNumber) and serializes overlapping edits without concurrent PATCHes", async () => {
    vi.useFakeTimers();

    let resolveFirst!: (post: BlogManagePost) => void;
    const firstPromise = new Promise<BlogManagePost>((res) => {
      resolveFirst = res;
    });

    const persist = vi
      .fn<
        (
          cursor: { postId: string | null; revisionId: string | null; version: number | null },
          payload: BlogDraftRequest,
        ) => Promise<BlogManagePost>
      >()
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(
        makePost({
          latestRevision: {
            ...makePost().latestRevision,
            id: "rev-1",
            versionNumber: 3,
            version: 9,
            title: "Bản sửa lần 2",
          },
        }),
      );

    let currentTitle = "Bản sửa lần 1";
    const onSaved = vi.fn();

    const { result } = renderHook(() =>
      useBlogAutosave({
        enabled: true,
        debounceMs: 300,
        cursor: { postId: "post-1", revisionId: "rev-1", version: 7 },
        getPayload: () => ({ title: currentTitle }),
        persist,
        onSaved,
      }),
    );

    // Chỉnh sửa lần 1 -> chờ debounce -> request 1 bay đi
    act(() => {
      result.current.markDirty();
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist.mock.calls[0][1]).toMatchObject({
      title: "Bản sửa lần 1",
      expectedRevisionId: "rev-1",
      expectedVersion: 7,
    });

    // Chỉnh sửa lần 2 trong lúc request 1 chưa xong -> KHÔNG gửi song song
    currentTitle = "Bản sửa lần 2";
    act(() => {
      result.current.markDirty();
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(persist).toHaveBeenCalledTimes(1);

    // Request 1 hoàn tất với version mới = 8 -> tự động lên lịch request 2 với expectedVersion = 8
    await act(async () => {
      resolveFirst(
        makePost({
          latestRevision: {
            ...makePost().latestRevision,
            id: "rev-1",
            versionNumber: 3,
            version: 8,
            title: "Bản sửa lần 1",
          },
        }),
      );
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[1][1]).toMatchObject({
      title: "Bản sửa lần 2",
      expectedRevisionId: "rev-1",
      expectedVersion: 8,
    });
    expect(result.current.status).toBe("saved");
    expect(result.current.isDirty).toBe(false);
  });

  it("enters conflict state on HTTP 409 stale version and refuses further automatic overwrites", async () => {
    vi.useFakeTimers();
    const conflictErr = {
      response: { status: 409, data: { code: "BLOG_STALE_VERSION", message: "version mismatch" } },
    };
    const persist = vi.fn().mockRejectedValue(conflictErr);

    const { result } = renderHook(() =>
      useBlogAutosave({
        enabled: true,
        debounceMs: 200,
        cursor: { postId: "post-1", revisionId: "rev-1", version: 7 },
        getPayload: () => ({ title: "Tiêu đề cũ" }),
        persist,
        onSaved: vi.fn(),
      }),
    );

    act(() => {
      result.current.markDirty();
    });
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(result.current.status).toBe("conflict");
    expect(result.current.errorMessage).toContain("tải lại");

    // Gõ tiếp khi đang conflict cũng không tự gửi PATCH ghi đè
    act(() => {
      result.current.markDirty();
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("does not trigger autosave when disabled (e.g. PENDING_REVIEW)", async () => {
    vi.useFakeTimers();
    const persist = vi.fn();

    const { result } = renderHook(() =>
      useBlogAutosave({
        enabled: false,
        debounceMs: 100,
        cursor: { postId: "post-1", revisionId: "rev-1", version: 7 },
        getPayload: () => ({ title: "Locked" }),
        persist,
        onSaved: vi.fn(),
      }),
    );

    act(() => {
      result.current.markDirty();
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(persist).not.toHaveBeenCalled();
  });
});

describe("Action gating & cross-scope document sanitization", () => {
  it("gates Organizer actions strictly by post status and revision status", () => {
    const publishedWithPendingEdit = makePost({
      status: "PUBLISHED",
      publishedRevisionId: "rev-pub",
      latestRevision: {
        ...makePost().latestRevision,
        id: "rev-pending",
        status: "PENDING_REVIEW",
      },
    });
    const flags = getOrganizerPostActions(publishedWithPendingEdit);
    expect(flags.canViewPublic).toBe(true);
    expect(flags.canEdit).toBe(false);
    expect(flags.canSubmit).toBe(false);
    expect(flags.canWithdraw).toBe(true);
    expect(flags.canUnpublish).toBe(true);

    const rejectedDraft = makePost({
      status: "DRAFT",
      latestRevision: {
        ...makePost().latestRevision,
        status: "REJECTED",
        rejectionReason: "Thiếu thông tin sự kiện",
      },
    });
    const rejFlags = getOrganizerPostActions(rejectedDraft);
    expect(rejFlags.canEdit).toBe(true);
    expect(rejFlags.canSubmit).toBe(false);
    expect(rejFlags.canViewRejection).toBe(true);
  });

  it("gates Admin actions so organizer posts cannot be overwritten and only published posts can be featured", () => {
    const organizerPending = makePost({
      authorType: "ORGANIZER",
      status: "DRAFT",
      latestRevision: { ...makePost().latestRevision, status: "PENDING_REVIEW" },
    });
    const adminFlagsOnOrg = getAdminPostActions(organizerPending);
    expect(adminFlagsOnOrg.canEditOfficial).toBe(false);
    expect(adminFlagsOnOrg.canPublish).toBe(false);
    expect(adminFlagsOnOrg.canModerate).toBe(true);
    expect(adminFlagsOnOrg.canToggleFeatured).toBe(false);

    const officialPublished = makePost({
      authorType: "ADMIN",
      status: "PUBLISHED",
      publishedRevisionId: "rev-1",
      latestRevision: { ...makePost().latestRevision, status: "APPROVED" },
    });
    const adminFlagsOnOfficial = getAdminPostActions(officialPublished);
    expect(adminFlagsOnOfficial.canEditOfficial).toBe(true);
    expect(adminFlagsOnOfficial.canToggleFeatured).toBe(true);
    expect(adminFlagsOnOfficial.canUnpublish).toBe(true);
    expect(adminFlagsOnOfficial.canModerate).toBe(false);
  });

  it("strips Base64/src from images and removes unlinked eventCard nodes", () => {
    const doc: BlogRichTextDoc = {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: { mediaId: "media-1", src: "data:image/png;base64,AAA", alt: "Cover" },
        },
        {
          type: "image",
          attrs: { src: "data:image/png;base64,NO_MEDIA_ID" },
        },
        { type: "eventCard", attrs: { eventId: "evt-1" } },
        { type: "eventCard", attrs: { eventId: "evt-removed" } },
      ],
    };

    const sanitized = sanitizeDocForSave(doc);
    const images = (sanitized.content ?? []).filter((n) => n.type === "image");
    expect(images).toHaveLength(1);
    expect(images[0].attrs).toEqual({ mediaId: "media-1", alt: "Cover" });

    expect(extractEventCardIds(sanitized)).toEqual(["evt-1", "evt-removed"]);

    const synced = stripUnlinkedEventCards(sanitized, ["evt-1"]);
    expect(extractEventCardIds(synced)).toEqual(["evt-1"]);
  });

  it("extracts nested BlogExceptionHandler error code and maps BLOG_FIELD_INVALID", () => {
    const info = extractBlogApiError({
      response: {
        status: 422,
        data: {
          status: 422,
          message: "invalid organizerProfileId",
          data: { code: "BLOG_FIELD_INVALID", detail: "invalid organizerProfileId" },
        },
      },
    });
    expect(info.status).toBe(422);
    expect(info.code).toBe("BLOG_FIELD_INVALID");
    expect(info.message).toBe("invalid organizerProfileId");
    expect(mapBlogErrorMessage(info.code, info.message)).toBe(
      "Dữ liệu không hợp lệ (invalid organizerProfileId).",
    );
  });
});
