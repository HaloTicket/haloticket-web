import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import type {
  BlogAuditEntry,
  BlogDraftRequest,
  BlogLinkedEvent,
  BlogMediaUploadResponse,
  BlogManagePost,
  BlogRevision,
  BlogRichTextDoc,
  BlogTerm,
} from "@/types/blog";
import { BLOG_OTHER_ID } from "@/types/blog";
import { blogApi } from "@/services/blogApi";
import {
  blogManagementApi,
  extractBlogApiError,
  type BlogManagementScope,
} from "@/services/blogManagementApi";
import { eventApi } from "@/services/eventApi";
import { organizerApi } from "@/services/organizerApi";
import { mapEventToBlogLinkedEvent, slugifyHeading } from "@/utils/blogRichText";
import {
  computeBlogWordStats,
  EMPTY_BLOG_DOC,
  extractEventCardIds,
  extractMediaIds,
  mapBlogErrorMessage,
  replaceBlogMediaIds,
  sanitizeDocForSave,
  stripUnlinkedEventCards,
} from "@/utils/blogManagement";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { BlogStatusBadge } from "./BlogStatusBadge";
import { BlogCoverUploader } from "./BlogCoverUploader";
import { BlogEventSelector, type SelectableBlogEvent } from "./BlogEventSelector";
import { BlogPreviewModal } from "./BlogPreviewModal";
import { BlogRevisionHistory } from "./BlogRevisionHistory";
import {
  BlogRichTextEditor,
  type BlogRichTextEditorHandle,
} from "./BlogRichTextEditor";
import { useBlogAutosave, type BlogAutosaveRevisionCursor } from "./useBlogAutosave";

const LOCAL_MEDIA_PREFIX = "local-image:";
const PENDING_TAG_PREFIX = "pending-tag:";
const MAX_BLOG_TAGS = 10;

function normalizeTagName(raw: string): string {
  return raw.trim().replace(/^#+/, "").trim();
}

function pendingTagsStorageKey(scope: BlogManagementScope, postId: string): string {
  return `haloticket_blog_pending_tags:${scope}:${postId}`;
}

function readPendingTags(scope: BlogManagementScope, postId: string): BlogTerm[] {
  try {
    const raw = window.localStorage.getItem(pendingTagsStorageKey(scope, postId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is BlogTerm => Boolean(t && typeof t.id === "string" && typeof t.name === "string" && typeof t.slug === "string"))
      : [];
  } catch {
    return [];
  }
}

function writePendingTags(scope: BlogManagementScope, postId: string, list: BlogTerm[]) {
  try {
    const key = pendingTagsStorageKey(scope, postId);
    if (list.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Bỏ qua nếu môi trường không cho phép truy cập localStorage
  }
}

type StagedImage = {
  file: File;
  preview: string;
  kind: "cover" | "content";
  uploaded?: BlogMediaUploadResponse;
};

function releaseStagedImages(images: Map<string, StagedImage>) {
  for (const image of images.values()) URL.revokeObjectURL(image.preview);
  images.clear();
}

export interface BlogEditorWorkspaceProps {
  scope: BlogManagementScope;
  postId?: string;
  /** Sự kiện được chọn sẵn và khóa ngữ cảnh khi tạo bài từ Event Manage. */
  preselectedEventId?: string;
  /** Phiên bản được liên kết từ thông báo kiểm duyệt để làm nổi bật lý do/ghi chú. */
  highlightedRevisionId?: string | null;
  backPath: string;
  backLabel?: string;
  /** Đường dẫn trang chỉnh sửa sau khi tạo mới thành công (để cập nhật URL). */
  buildEditPath?: (createdPostId: string) => string;
}

/**
 * Giao diện tạo và chỉnh sửa bài viết Blog dùng chung cho Admin, Organizer Center và Event Management Portal.
 * Bố cục 2 cột (70% nội dung / 30% thiết lập), tích hợp debounced serial autosave, bảo vệ xung đột 409,
 * cảnh báo rời trang khi có thay đổi chưa lưu và xem trước dùng chung `BlogRichTextRenderer`.
 */
export const BlogEditorWorkspace: React.FC<BlogEditorWorkspaceProps> = ({
  scope,
  postId: initialPostId,
  preselectedEventId,
  highlightedRevisionId,
  backPath,
  backLabel,
  buildEditPath,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const editorHandleRef = useRef<BlogRichTextEditorHandle | null>(null);
  const stagedImages = useRef(new Map<string, StagedImage>());
  const imageSequence = useRef(0);
  const savedImageIds = useRef(new Map<string, string>());

  const [post, setPost] = useState<BlogManagePost | null>(null);
  const [revisions, setRevisions] = useState<BlogRevision[]>([]);
  const [history, setHistory] = useState<BlogAuditEntry[]>([]);
  const [categories, setCategories] = useState<BlogTerm[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [selectableEvents, setSelectableEvents] = useState<SelectableBlogEvent[]>([]);
  const [eventOrganizersByEventId, setEventOrganizersByEventId] = useState<
    Map<string, { id: string; name: string; avatar?: string }>
  >(new Map());
  const [organizerProfileFallback, setOrganizerProfileFallback] = useState<{
    id: string;
    name: string;
    avatar?: string;
  } | null>(null);
  const [linkedEventModels, setLinkedEventModels] = useState<Map<string, BlogLinkedEvent>>(new Map());
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [localMedia, setLocalMedia] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(Boolean(initialPostId));
  const [eventsLoading, setEventsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Trạng thái form chỉnh sửa
  const [title, setTitle] = useState("");
  const [featuredRequested, setFeaturedRequested] = useState(false);
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState<BlogRichTextDoc>(EMPTY_BLOG_DOC);
  const [categoryId, setCategoryId] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [pendingTags, setPendingTags] = useState<BlogTerm[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const pendingTagsRef = useRef<BlogTerm[]>([]);
  const pendingTagSequence = useRef(0);
  const overrideTagIdsRef = useRef<string[] | null>(null);
  const [chosenOrganizerProfileId, setOrganizerProfileId] = useState("");
  const [relatedEventIds, setRelatedEventIds] = useState<string[]>(
    preselectedEventId ? [preselectedEventId] : [],
  );
  const [coverMediaId, setCoverMediaId] = useState("");
  const [coverAlt, setCoverAlt] = useState("");
  const [coverCaption, setCoverCaption] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");

  const [previewOpen, setPreviewOpen] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);

  // Cho phép bỏ qua useBlocker đối với các điều hướng hợp lệ sau submit/publish hoặc đồng bộ URL nội bộ.
  const bypassBlockerRef = useRef(false);
  // Ghi nhớ postId vừa được tạo trong phiên này để không gọi lại loadPost làm mất trạng thái khi đổi URL /new -> /:id/edit.
  const skipInitialLoadPostIdRef = useRef<string | null>(null);

  const navigateWithoutBlock = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      bypassBlockerRef.current = true;
      navigate(to, options);
      queueMicrotask(() => {
        bypassBlockerRef.current = false;
      });
    },
    [navigate],
  );

  const activePostId = post?.id ?? initialPostId ?? null;
  const isPendingReview = post?.latestRevision.status === "PENDING_REVIEW";
  const isAdminReadOnlyOrganizerPost = scope === "admin" && post?.authorType === "ORGANIZER";
  const isArchived = post?.status === "ARCHIVED";
  const isReadOnly = Boolean(isPendingReview || isAdminReadOnlyOrganizerPost || isArchived);
  const preselectedOrganizer = scope === "organizer" && preselectedEventId
    ? eventOrganizersByEventId.get(preselectedEventId)
    : undefined;
  const organizerProfileId = chosenOrganizerProfileId || preselectedOrganizer?.id || "";

  const cursor: BlogAutosaveRevisionCursor = useMemo(
    () => ({
      postId: post?.id ?? null,
      revisionId: post?.latestRevision.id ?? null,
      version: post?.latestRevision.version ?? null,
    }),
    [post],
  );

  const hydrateFromPost = useCallback((loaded: BlogManagePost) => {
    releaseStagedImages(stagedImages.current);
    setLocalMedia({});
    setPost(loaded);
    const rev = loaded.latestRevision;
    setTitle(rev.title || "");
    setFeaturedRequested(
      loaded.authorType === "ADMIN" && rev.status === "APPROVED"
        ? loaded.featured
        : rev.featuredRequested ?? (loaded.authorType === "ADMIN" && loaded.featured),
    );
    setExcerpt(rev.excerpt || "");
    const nextDoc = rev.content ?? EMPTY_BLOG_DOC;
    setContent(nextDoc);
    editorHandleRef.current?.setContent(nextDoc);
    setCategoryId(rev.categoryId || "");
    setSelectedTagIds(rev.tagIds ?? []);
    const restoredPending = readPendingTags(scope, loaded.id).filter(
      (pt) => !rev.tagIds?.includes(pt.id),
    );
    pendingTagsRef.current = restoredPending;
    setPendingTags(restoredPending);
    setOrganizerProfileId(loaded.organizerProfileId || "");
    setRelatedEventIds(rev.relatedEventIds ?? []);
    setCoverMediaId(rev.coverMediaId || "");
    setCoverAlt(rev.coverAlt || "");
    setCoverCaption(rev.coverCaption || "");
    setSeoTitle(rev.seoTitle || "");
    setSeoDescription(rev.seoDescription || "");
    if (loaded.media) {
      setMediaMap((prev) => ({ ...prev, ...loaded.media }));
    }
  }, [scope]);

  useEffect(() => {
    const images = stagedImages.current;
    return () => releaseStagedImages(images);
  }, []);

  const stageImage = (file: File, kind: StagedImage["kind"]) => {
    const id = `${LOCAL_MEDIA_PREFIX}${++imageSequence.current}`;
    const preview = URL.createObjectURL(file);
    stagedImages.current.set(id, { file, preview, kind });
    setLocalMedia((previous) => ({ ...previous, [id]: preview }));
    return id;
  };

  const loadMetadata = useCallback(async () => {
    try {
      const [cats, tagList] = await Promise.all([blogApi.getCategories(), blogApi.getTags()]);
      setCategories(cats.filter((category) => category.id !== BLOG_OTHER_ID));
      setTags((previous) => {
        const allTags = new Map(previous.map((tag) => [tag.id, tag]));
        tagList.forEach((tag) => { if (tag.id !== BLOG_OTHER_ID) allTags.set(tag.id, tag); });
        return [...allTags.values()];
      });
    } catch {
      // Giữ danh sách rỗng nếu lỗi, không dùng dữ liệu giả.
    }

    setEventsLoading(true);
    try {
      const rawEvents =
        scope === "admin"
          ? await eventApi.getAllEvents({ includeEnded: true })
          : await eventApi.getMyEvents();
      const mapped: SelectableBlogEvent[] = [];
      const linkedMap = new Map<string, BlogLinkedEvent>();
      const orgByEvent = new Map<string, { id: string; name: string; avatar?: string }>();
      for (const ev of rawEvents) {
        const rec = ev as unknown as Record<string, unknown>;
        const id = String(rec.id ?? "").trim();
        const evTitle = String(rec.title ?? "").trim();
        if (!id || !evTitle) continue;
        mapped.push({
          id,
          title: evTitle,
          image: typeof rec.image === "string" ? rec.image : undefined,
          status: typeof rec.eventStatus === "string" ? rec.eventStatus : undefined,
          dateLabel: typeof rec.datesSummary === "string" ? rec.datesSummary : undefined,
        });
        const orgRec =
          rec.organizer && typeof rec.organizer === "object"
            ? (rec.organizer as Record<string, unknown>)
            : null;
        const orgId = orgRec && typeof orgRec.id === "string" ? orgRec.id.trim() : "";
        const orgName = orgRec && typeof orgRec.name === "string" ? orgRec.name.trim() : "";
        const orgAvatar = orgRec && typeof orgRec.avatar === "string" ? orgRec.avatar.trim() : undefined;
        if (orgId) {
          orgByEvent.set(id, {
            id: orgId,
            name: orgName || t("Ban tổ chức"),
            avatar: orgAvatar,
          });
        }
        const linked = mapEventToBlogLinkedEvent(rec);
        if (linked) linkedMap.set(id, linked);
      }
      setSelectableEvents(mapped);
      setEventOrganizersByEventId(orgByEvent);
      setLinkedEventModels(linkedMap);

      if (scope === "organizer") {
        const profile = await organizerApi.getOrganizerProfile().catch(() => null);
        if (
          profile &&
          typeof profile === "object" &&
          "id" in profile &&
          typeof profile.id === "string" &&
          profile.id.trim()
        ) {
          setOrganizerProfileFallback({
            id: profile.id.trim(),
            name:
              (typeof profile.name === "string" && profile.name.trim()) ||
              t("Ban tổ chức"),
            avatar: typeof profile.avatar === "string" ? profile.avatar : undefined,
          });
        }
      }
    } catch {
      setSelectableEvents([]);
    } finally {
      setEventsLoading(false);
    }
  }, [scope, t]);

  const loadPost = useCallback(
    async (id: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const [loadedPost, loadedRevs, loadedAudit] = await Promise.all([
          scope === "admin"
            ? blogManagementApi.adminGetPost(id)
            : blogManagementApi.organizerGetPost(id),
          scope === "admin"
            ? blogManagementApi.adminRevisions(id)
            : blogManagementApi.organizerRevisions(id),
          scope === "admin"
            ? blogManagementApi.adminAudit(id)
            : blogManagementApi.organizerAudit(id),
        ]);
        hydrateFromPost(loadedPost);
        setRevisions(loadedRevs);
        setHistory(loadedAudit);
        const idsToResolve = extractMediaIds(
          loadedPost.latestRevision.content,
          loadedPost.latestRevision.coverMediaId,
        ).filter((mid) => !loadedPost.media?.[mid]);
        if (idsToResolve.length > 0) {
          void blogManagementApi.resolveMediaUrls(scope, idsToResolve).then((resolved) => {
            if (Object.keys(resolved).length > 0) {
              setMediaMap((prev) => ({ ...prev, ...resolved }));
            }
          });
        }
        return loadedPost;
      } catch (err) {
        const info = extractBlogApiError(err);
        setLoadError(
          info.isNotFound
            ? t("Không tìm thấy bài viết hoặc bạn không có quyền truy cập bài viết này.")
            : mapBlogErrorMessage(info.code, info.message),
        );
        return null;
      } finally {
        setLoading(false);
      }
    },
    [hydrateFromPost, scope, t],
  );

  const hasStagedImages = useMemo(
    () => extractMediaIds(content, coverMediaId).some((id) => id.startsWith(LOCAL_MEDIA_PREFIX)),
    [content, coverMediaId],
  );

  const buildDraftPayload = useCallback((isManual: boolean): BlogDraftRequest | null => {
    const cleanTitle = title.trim();
    if (!cleanTitle || (!isManual && hasStagedImages)) return null;
    const sanitizedDoc = sanitizeDocForSave(content);
    const cardIds = extractEventCardIds(sanitizedDoc);
    // Đảm bảo mọi EventCard trong nội dung đều có mặt trong relatedEventIds (hợp lệ theo BE).
    const mergedEventIds = Array.from(new Set([...relatedEventIds, ...cardIds]));
    return {
      title: cleanTitle,
      featuredRequested,
      excerpt: excerpt.trim(),
      content: sanitizedDoc,
      categoryId: categoryId || "",
      tagIds: overrideTagIdsRef.current ?? selectedTagIds,
      relatedEventIds: mergedEventIds,
      coverMediaId: coverMediaId || "",
      coverAlt: coverAlt.trim(),
      coverCaption: coverCaption.trim(),
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      ...(scope === "organizer" && (organizerProfileId || post?.organizerProfileId)
        ? { organizerProfileId }
        : {}),
    };
  }, [
    categoryId,
    content,
    coverAlt,
    coverCaption,
    coverMediaId,
    excerpt,
    featuredRequested,
    hasStagedImages,
    organizerProfileId,
    post?.organizerProfileId,
    relatedEventIds,
    scope,
    selectedTagIds,
    seoDescription,
    seoTitle,
    title,
  ]);

  const persistDraft = useCallback(
    async (
      currentCursor: BlogAutosaveRevisionCursor,
      payload: BlogDraftRequest,
    ): Promise<BlogManagePost> => {
      const replacements = new Map<string, string>();
      for (const id of extractMediaIds(payload.content, payload.coverMediaId)) {
        if (!id.startsWith(LOCAL_MEDIA_PREFIX)) continue;
        const image = stagedImages.current.get(id);
        if (!image) throw new Error(t("Ảnh cục bộ không còn tồn tại. Vui lòng chọn lại ảnh."));
        image.uploaded ??= await blogManagementApi.uploadMedia(scope, image.file, image.kind);
        replacements.set(id, image.uploaded.id);
      }
      const draft = replacements.size > 0 ? {
        ...payload,
        content: payload.content && replaceBlogMediaIds(payload.content, replacements),
        coverMediaId: replacements.get(payload.coverMediaId ?? "") ?? payload.coverMediaId,
      } : payload;
      const savedPost = currentCursor.postId
        ? await (scope === "admin"
          ? blogManagementApi.adminSaveDraft(currentCursor.postId, draft)
          : blogManagementApi.organizerSaveDraft(currentCursor.postId, draft))
        : await (scope === "admin"
          ? blogManagementApi.adminCreatePost(draft)
          : blogManagementApi.organizerCreatePost(draft));
      savedImageIds.current = replacements;
      return savedPost;
    },
    [scope, t],
  );

  const autosave = useBlogAutosave({
    enabled: !isReadOnly && !loading && !loadError,
    cursor,
    getPayload: buildDraftPayload,
    persist: persistDraft,
    onSaved: (savedPost, isClean) => {
      const replacements = savedImageIds.current;
      if (replacements.size) {
        const uploadedUrls: Record<string, string> = {};
        const localPreviews: Record<string, string> = {};
        for (const [localId, id] of replacements) {
          const image = stagedImages.current.get(localId);
          if (!image) continue;
          if (image.uploaded?.url) uploadedUrls[id] = image.uploaded.url;
          else if (!savedPost.media?.[id]) localPreviews[id] = image.preview;
        }
        setMediaMap((previous) => ({ ...previous, ...uploadedUrls }));
        setLocalMedia((previous) => ({ ...previous, ...localPreviews }));
        setCoverMediaId((current) => replacements.get(current) ?? current);
        setContent((current) => replaceBlogMediaIds(current, replacements));
        editorHandleRef.current?.replaceImageIds(replacements);
      }
      setPost(savedPost);
      writePendingTags(scope, savedPost.id, pendingTagsRef.current);
      if (savedPost.media) {
        setMediaMap((prev) => ({ ...prev, ...savedPost.media }));
      }
      // Chỉ thay URL /new -> /:id/edit khi không còn thay đổi mới hơn đang chờ lưu để không làm mất dữ liệu người dùng vừa gõ.
      if (!initialPostId && isClean && buildEditPath) {
        skipInitialLoadPostIdRef.current = savedPost.id;
        navigateWithoutBlock(buildEditPath(savedPost.id), { replace: true });
      }
    },
  });

  // Chặn điều hướng trong ứng dụng (nút Back trình duyệt, link sidebar, nút quay lại) khi còn thay đổi chưa lưu hoặc đang lưu.
  const shouldBlockNavigation = autosave.isDirty || autosave.status === "saving";
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (bypassBlockerRef.current) return false;
    if (!shouldBlockNavigation) return false;
    return (
      currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search
    );
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMetadata();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadMetadata]);

  useEffect(() => {
    if (!initialPostId) return;
    if (skipInitialLoadPostIdRef.current === initialPostId) {
      skipInitialLoadPostIdRef.current = null;
      return;
    }
    const timer = setTimeout(() => {
      void loadPost(initialPostId).then((loaded) => {
        if (loaded) {
          autosave.resetClean({
            postId: loaded.id,
            revisionId: loaded.latestRevision.id,
            version: loaded.latestRevision.version,
          });
        }
      });
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPostId]);

  const handleBack = () => {
    navigate(backPath);
  };

  const handleReloadAfterConflict = async () => {
    if (!activePostId) return;
    const loaded = await loadPost(activePostId);
    if (loaded) {
      autosave.resetClean({
        postId: loaded.id,
        revisionId: loaded.latestRevision.id,
        version: loaded.latestRevision.version,
      });
      toast.success(t("Đã tải lại phiên bản mới nhất từ máy chủ."));
    }
  };

  const handleManualSave = async () => {
    if (!title.trim()) {
      toast.error(t("Vui lòng nhập tiêu đề bài viết trước khi lưu nháp."));
      return;
    }
    const saved = await autosave.saveNow();
    if (saved) {
      toast.success(t("Đã lưu bản nháp."));
    }
  };

  const handlePrimaryLifecycleAction = async () => {
    if (!title.trim()) {
      toast.error(t("Vui lòng nhập tiêu đề bài viết."));
      return;
    }
    setActionPending(true);
    try {
      // Chỉ lưu các thẻ mới tạo lên máy chủ khi người dùng bấm Gửi duyệt / Xuất bản.
      let resolvedNewTags = false;
      if (pendingTagsRef.current.length > 0) {
        setCreatingTag(true);
        const createdTerms: BlogTerm[] = [];
        for (const pending of pendingTagsRef.current) {
          const existing = tags.find(
            (tag) => tag.slug === pending.slug || tag.name.toLowerCase() === pending.name.toLowerCase(),
          );
          const created = existing ?? await (scope === "admin"
            ? blogManagementApi.adminCreateTag({ name: pending.name })
            : blogManagementApi.organizerCreateTag(pending.name));
          createdTerms.push(created);
        }
        const mergedTagsMap = new Map(tags.map((tItem) => [tItem.id, tItem]));
        for (const term of createdTerms) mergedTagsMap.set(term.id, term);
        const nextTagIds = Array.from(
          new Set([...selectedTagIds, ...createdTerms.map((term) => term.id)]),
        ).slice(0, MAX_BLOG_TAGS);
        setTags([...mergedTagsMap.values()]);
        setSelectedTagIds(nextTagIds);
        pendingTagsRef.current = [];
        setPendingTags([]);
        if (activePostId) writePendingTags(scope, activePostId, []);
        overrideTagIdsRef.current = nextTagIds;
        resolvedNewTags = true;
        setCreatingTag(false);
      }

      // Luôn lưu bản nháp mới nhất trước khi gửi duyệt / xuất bản để đồng bộ revision & version.
      let targetPost = post;
      if (!targetPost || autosave.isDirty || resolvedNewTags) {
        const saved = await autosave.saveNow();
        if (!saved) {
          return;
        }
        targetPost = saved;
      }

      const actionPayload = {
        expectedRevisionId: targetPost.latestRevision.id,
        expectedVersion: targetPost.latestRevision.version,
      };

      const updated =
        scope === "admin"
          ? await blogManagementApi.adminPublish(targetPost.id, actionPayload)
          : await blogManagementApi.organizerSubmit(targetPost.id, actionPayload);

      writePendingTags(scope, updated.id, []);
      hydrateFromPost(updated);
      autosave.resetClean({
        postId: updated.id,
        revisionId: updated.latestRevision.id,
        version: updated.latestRevision.version,
      });
      toast.success(
        scope === "admin"
          ? t("Đã xuất bản bài viết chính thức.")
          : t("Đã gửi bài viết chờ kiểm duyệt."),
      );
      navigateWithoutBlock(backPath);
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      overrideTagIdsRef.current = null;
      setCreatingTag(false);
      setActionPending(false);
    }
  };

  const handleWithdraw = async () => {
    if (!post) return;
    setActionPending(true);
    try {
      const updated = await blogManagementApi.organizerWithdraw(post.id, {
        expectedRevisionId: post.latestRevision.id,
        expectedVersion: post.latestRevision.version,
      });
      hydrateFromPost(updated);
      autosave.resetClean({
        postId: updated.id,
        revisionId: updated.latestRevision.id,
        version: updated.latestRevision.version,
      });
      setConfirmWithdrawOpen(false);
      toast.success(t("Đã rút yêu cầu kiểm duyệt. Bạn có thể tiếp tục chỉnh sửa."));
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const handleRelatedEventsChange = (nextIds: string[]) => {
    const embedded = extractEventCardIds(content);
    const removedEmbedded = embedded.filter((id) => !nextIds.includes(id));
    if (removedEmbedded.length > 0) {
      const stripped = stripUnlinkedEventCards(content, nextIds);
      setContent(stripped);
      editorHandleRef.current?.setContent(stripped);
      toast.info(t("Đã tự động gỡ thẻ sự kiện tương ứng khỏi nội dung để đồng bộ liên kết."));
    }
    if (scope === "organizer" && !organizerProfileId && nextIds.length > 0) {
      for (const eid of nextIds) {
        const org = eventOrganizersByEventId.get(eid);
        if (org?.id) {
          setOrganizerProfileId(org.id);
          break;
        }
      }
    }
    setRelatedEventIds(nextIds);
    autosave.markDirty();
  };

  const handleLinkEventIfNeeded = useCallback(
    (eventId: string) => {
      if (scope === "organizer" && !organizerProfileId) {
        const org = eventOrganizersByEventId.get(eventId);
        if (org?.id) setOrganizerProfileId(org.id);
      }
      setRelatedEventIds((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
      autosave.markDirty();
    },
    [autosave, eventOrganizersByEventId, organizerProfileId, scope],
  );

  const organizerOptions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; avatar?: string; eventTitles: string[] }
    >();
    for (const ev of selectableEvents) {
      const org = eventOrganizersByEventId.get(ev.id);
      if (!org?.id) continue;
      const existing = map.get(org.id);
      if (existing) {
        existing.eventTitles.push(ev.title);
      } else {
        map.set(org.id, { ...org, eventTitles: [ev.title] });
      }
    }
    if (organizerProfileFallback?.id && !map.has(organizerProfileFallback.id)) {
      map.set(organizerProfileFallback.id, { ...organizerProfileFallback, eventTitles: [] });
    }
    return Array.from(map.values());
  }, [selectableEvents, eventOrganizersByEventId, organizerProfileFallback]);

  const selectedOrganizer = useMemo(
    () => organizerOptions.find((o) => o.id === organizerProfileId) ?? null,
    [organizerOptions, organizerProfileId],
  );

  const totalSelectedTags = selectedTagIds.length + pendingTags.length;

  const toggleTag = (tagId: string) => {
    if (isReadOnly) return;
    setSelectedTagIds((prev) => {
      if (prev.includes(tagId)) return prev.filter((id) => id !== tagId);
      if (prev.length + pendingTagsRef.current.length >= MAX_BLOG_TAGS) return prev;
      return [...prev, tagId];
    });
    autosave.markDirty();
  };

  const removePendingTag = (pendingId: string) => {
    if (isReadOnly || actionPending || creatingTag) return;
    const next = pendingTagsRef.current.filter((tag) => tag.id !== pendingId);
    pendingTagsRef.current = next;
    setPendingTags(next);
    if (activePostId) writePendingTags(scope, activePostId, next);
    autosave.markDirty();
  };

  const clearAllTags = () => {
    setSelectedTagIds([]);
    pendingTagsRef.current = [];
    setPendingTags([]);
    if (activePostId) writePendingTags(scope, activePostId, []);
    autosave.markDirty();
  };

  const createTag = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = normalizeTagName(newTagName);
    if (!name || creatingTag || isReadOnly || actionPending || totalSelectedTags >= MAX_BLOG_TAGS) return;
    const slug = slugifyHeading(name);
    const existing = tags.find((tag) => tag.slug === slug || tag.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setSelectedTagIds((current) => current.includes(existing.id) ? current : [...current, existing.id]);
      setNewTagName("");
      autosave.markDirty();
      return;
    }
    const alreadyPending = pendingTagsRef.current.some(
      (tag) => tag.slug === slug || tag.name.toLowerCase() === name.toLowerCase(),
    );
    if (alreadyPending) {
      setNewTagName("");
      return;
    }
    const staged: BlogTerm = {
      id: `${PENDING_TAG_PREFIX}${slug || "tag"}:${++pendingTagSequence.current}`,
      name,
      slug: slug || name.toLowerCase(),
    };
    const next = [...pendingTagsRef.current, staged];
    pendingTagsRef.current = next;
    setPendingTags(next);
    setNewTagName("");
    autosave.markDirty();
  };

  const embeddedCardIds = useMemo(() => extractEventCardIds(content), [content]);
  const wordStats = useMemo(() => computeBlogWordStats(content), [content]);
  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? null,
    [categories, categoryId],
  );
  const selectedTagObjects = useMemo(
    () => [...tags.filter((tag) => selectedTagIds.includes(tag.id)), ...pendingTags],
    [tags, selectedTagIds, pendingTags],
  );

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="inline-flex items-center gap-2 text-sm app-text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-brand-primary" />
          <span>{t("Đang tải bài viết...")}</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card p-6 text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <p className="text-sm font-medium app-text-main">{loadError}</p>
        <button
          type="button"
          onClick={() => navigate(backPath)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel ?? t("Quay lại danh sách")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Thanh tiêu đề & thao tác chính */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border app-border app-bg-card px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 rounded-xl border app-border app-bg-page px-3 py-1.5 text-xs font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel ?? t("Quay lại")}</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-base font-extrabold app-text-main truncate">
              {activePostId ? t("Chỉnh sửa bài viết") : t("Tạo bài viết mới")}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              {post && (
                <BlogStatusBadge
                  postStatus={post.status}
                  revisionStatus={post.latestRevision.status}
                />
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-medium app-text-muted">
                {autosave.status === "saving" && (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin text-brand-primary" />
                    <span>{t("Đang lưu nháp...")}</span>
                  </>
                )}
                {autosave.status === "saved" && (
                  <>
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    <span>{t("Đã lưu bản nháp")}</span>
                  </>
                )}
                {autosave.status === "dirty" && (
                  <span>{t(hasStagedImages ? "Ảnh sẽ tải lên khi bạn lưu hoặc gửi bài." : "Có thay đổi chưa lưu")}</span>
                )}
                {autosave.status === "error" && (
                  <span className="text-rose-600 dark:text-rose-400">
                    {t("Lưu thất bại")}
                  </span>
                )}
                {autosave.status === "conflict" && (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {t("Xung đột phiên bản")}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border app-border app-bg-page px-3 py-2 text-xs font-bold app-text-main hover:border-brand-primary hover:text-brand-primary cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{t("Xem trước")}</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              disabled={autosave.status === "saving" || actionPending || creatingTag}
              onClick={() => void handleManualSave()}
              className="inline-flex items-center gap-1.5 rounded-xl border app-border app-bg-card px-3.5 py-2 text-xs font-bold app-text-main hover:border-brand-primary disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{t("Lưu nháp")}</span>
            </button>
          )}

          {scope === "organizer" && isPendingReview && (
            <button
              type="button"
              disabled={actionPending}
              onClick={() => setConfirmWithdrawOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t("Rút yêu cầu duyệt")}</span>
            </button>
          )}

          {!isReadOnly && (
            <button
              type="button"
              disabled={actionPending || creatingTag || autosave.status === "saving" || autosave.status === "conflict"}
              onClick={() => void handlePrimaryLifecycleAction()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white hover:bg-[var(--color-brand-hover)] disabled:opacity-50 cursor-pointer"
            >
              {actionPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : scope === "admin" ? (
                <Sparkles className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{scope === "admin" ? t("Xuất bản") : t("Gửi duyệt")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Cảnh báo xung đột 409 / lỗi autosave / trạng thái chờ duyệt / lý do từ chối */}
      {autosave.status === "conflict" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-600/50 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{autosave.errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleReloadAfterConflict()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("Tải lại phiên bản mới nhất")}</span>
          </button>
        </div>
      )}

      {autosave.status === "error" && autosave.errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/90 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
        >
          <span>{autosave.errorMessage}</span>
          <button
            type="button"
            onClick={() => void autosave.saveNow()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("Thử lưu lại")}</span>
          </button>
        </div>
      )}

      {isPendingReview && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
          {t(
            "Phiên bản hiện tại đang chờ Admin kiểm duyệt nên tạm khóa chỉnh sửa. Bạn có thể rút yêu cầu duyệt nếu muốn cập nhật thêm.",
          )}
        </div>
      )}

      {isAdminReadOnlyOrganizerPost && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          {t(
            "Admin không được ghi đè nội dung bài viết của Ban tổ chức. Hãy kiểm duyệt hoặc từ chối kèm lý do để Ban tổ chức tự chỉnh sửa.",
          )}
        </div>
      )}

      {(() => {
        if (!highlightedRevisionId || !post) return null;
        const targetRev = revisions.find((r) => r.id === highlightedRevisionId)
          ?? (post.latestRevision.id === highlightedRevisionId ? post.latestRevision : null);
        const matchingAudit = history.find((entry) => entry.revisionId === highlightedRevisionId && entry.reason)
          ?? history.find((entry) => entry.revisionId === highlightedRevisionId)
          ?? history.find((entry) => Boolean(entry.reason));
        const noticeReason = targetRev?.rejectionReason?.trim() || matchingAudit?.reason?.trim() || null;
        if (!targetRev && !matchingAudit && !noticeReason) return null;
        return (
          <div
            role="status"
            data-blog-revision-notice=""
            className="flex items-start gap-2.5 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
          >
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                {t("Thông báo kiểm duyệt")}
                {targetRev ? ` · v${targetRev.versionNumber}` : ""}
              </div>
              {noticeReason ? (
                <p className="mt-0.5 whitespace-pre-wrap">{noticeReason}</p>
              ) : (
                <p className="mt-0.5">{t("Vui lòng kiểm tra trạng thái phiên bản và lịch sử kiểm duyệt ở cột bên phải.")}</p>
              )}
            </div>
          </div>
        );
      })()}

      {post?.latestRevision.status === "REJECTED" && post.latestRevision.rejectionReason && highlightedRevisionId !== post.latestRevision.id && (() => {
        const latestAction = [...history]
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .find((entry) => entry.revisionId === post.latestRevision.id && (entry.action === "REQUEST_CHANGES" || entry.action === "REJECT"))
          ?.action;
        const isChangesRequested = latestAction === "REQUEST_CHANGES";
        return (
          <div className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
            isChangesRequested
              ? "border-amber-200 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
              : "border-rose-200 dark:border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
          }`}>
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                {t(isChangesRequested ? "Yêu cầu chỉnh sửa từ Admin:" : "Lý do từ chối từ Admin:")}
              </div>
              <p className="mt-0.5">{post.latestRevision.rejectionReason}</p>
            </div>
          </div>
        );
      })()}

      {/* Bố cục chính 2 cột: 70% nội dung / 30% thiết lập */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" inert={actionPending}>
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border app-border app-bg-card p-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="blog-title-input" className="text-xs font-bold app-text-main">
                {t("Tiêu đề bài viết")} <span className="text-rose-500">*</span>
              </label>
              <input
                id="blog-title-input"
                type="text"
                maxLength={200}
                disabled={isReadOnly}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  autosave.markDirty();
                }}
                placeholder={t("Nhập tiêu đề hấp dẫn cho bài viết...")}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2.5 text-lg font-extrabold app-text-main focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20 disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="blog-excerpt-input" className="text-xs font-bold app-text-main">
                {t("Mô tả ngắn (Excerpt)")}
              </label>
              <textarea
                id="blog-excerpt-input"
                rows={3}
                maxLength={500}
                disabled={isReadOnly}
                value={excerpt}
                onChange={(e) => {
                  setExcerpt(e.target.value);
                  autosave.markDirty();
                }}
                placeholder={t("Tóm tắt ngắn gọn nội dung bài viết (hiển thị trên thẻ bài và SEO)...")}
                className="w-full rounded-xl border app-border app-bg-page px-3.5 py-2 text-sm app-text-main focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20 disabled:opacity-60"
              />
            </div>
          </div>

          <BlogRichTextEditor
            value={content}
            mediaMap={mediaMap}
            localMedia={localMedia}
            selectableEvents={selectableEvents}
            linkedEventIds={relatedEventIds}
            disabled={isReadOnly || actionPending}
            editorHandleRef={editorHandleRef}
            onChange={(nextDoc) => {
              setContent(nextDoc);
              autosave.markDirty();
            }}
            onImageSelected={(file) => stageImage(file, "content")}
            onLinkEventIfNeeded={handleLinkEventIfNeeded}
          />
        </div>

        {/* Cột thiết lập 30% */}
        <aside className="space-y-4 lg:col-span-4">
          {!isAdminReadOnlyOrganizerPost && (
            <div className="flex items-start gap-3 rounded-2xl border app-border app-bg-card p-4">
              <Star className="mt-0.5 size-4 shrink-0 text-brand-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <label htmlFor="blog-featured-setting" className="text-xs font-bold app-text-main">
                  {t(scope === "admin" ? "Bài viết nổi bật" : "Yêu cầu bài viết nổi bật")}
                </label>
                <p id="blog-featured-description" className="text-xs app-text-muted">
                  {t(scope === "admin"
                    ? "Hiển thị ở vị trí nổi bật trên trang tin tức sau khi xuất bản."
                    : "Gửi yêu cầu hiển thị nổi bật để Admin xem xét khi duyệt bài.")}
                </p>
              </div>
              <input id="blog-featured-setting" type="checkbox" className="mt-0.5 size-4 accent-brand-primary"
                aria-describedby="blog-featured-description" checked={featuredRequested} disabled={isReadOnly || actionPending}
                onChange={(event) => { setFeaturedRequested(event.target.checked); autosave.markDirty(); }} />
            </div>
          )}
          <div className="rounded-2xl border app-border app-bg-card p-4">
            <BlogCoverUploader
              coverMediaId={coverMediaId}
              coverUrl={coverMediaId ? mediaMap[coverMediaId] : null}
              localCoverUrl={localMedia[coverMediaId]}
              coverAlt={coverAlt}
              coverCaption={coverCaption}
              disabled={isReadOnly || actionPending}
              onImageSelected={(file) => {
                setCoverMediaId(stageImage(file, "cover"));
                autosave.markDirty();
              }}
              onClear={() => {
                setCoverMediaId("");
                autosave.markDirty();
              }}
              onAltChange={(alt) => {
                setCoverAlt(alt);
                autosave.markDirty();
              }}
              onCaptionChange={(caption) => {
                setCoverCaption(caption);
                autosave.markDirty();
              }}
            />
          </div>

          {/* Danh mục & Tag */}
          <div className="rounded-2xl border app-border app-bg-card p-4 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="blog-category-select" className="text-xs font-bold app-text-main">
                {t("Danh mục")}
              </label>
              <select
                id="blog-category-select"
                disabled={isReadOnly}
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  autosave.markDirty();
                }}
                className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs font-medium app-text-main focus:border-brand-primary focus:outline-none disabled:opacity-60"
              >
                <option value="">{t("Khác")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold app-text-main">
                <span>{t("Thẻ (Tags)")} ({totalSelectedTags}/{MAX_BLOG_TAGS})</span>
                {!isReadOnly && totalSelectedTags > 0 && (
                  <button type="button" className="cursor-pointer text-brand-primary hover:underline"
                    onClick={clearAllTags}>
                    {t("Gỡ tất cả thẻ")}
                  </button>
                )}
              </div>
              {totalSelectedTags === 0 && (
                <span className="inline-flex rounded-full border app-border app-bg-page px-2.5 py-1 text-[11px] font-semibold app-text-muted">
                  #{t("Khác")}
                </span>
              )}
              {tags.length === 0 && pendingTags.length === 0 ? (
                <p className="text-xs app-text-muted">{t("Chưa có thẻ khả dụng.")}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={active}
                        disabled={isReadOnly || actionPending || (!active && (creatingTag || totalSelectedTags >= MAX_BLOG_TAGS))}
                        onClick={() => toggleTag(tag.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          active
                            ? "border-brand-primary bg-brand-primary text-white"
                            : "app-border app-bg-page app-text-muted hover:border-brand-primary hover:text-brand-primary"
                        }`}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                  {pendingTags.map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary bg-brand-primary pl-2.5 pr-1.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <span>#{tag.name}</span>
                      {!isReadOnly && (
                        <button
                          type="button"
                          disabled={actionPending || creatingTag}
                          onClick={() => removePendingTag(tag.id)}
                          aria-label={t("Xóa thẻ mới {{name}}", { name: tag.name })}
                          title={t("Xóa thẻ mới")}
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        >
                          <X className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {!isReadOnly && (
                <form className="flex flex-wrap gap-2" onSubmit={createTag}>
                  <input
                    type="text"
                    aria-label={t("Tên thẻ mới")}
                    placeholder={t("Tên thẻ mới")}
                    value={newTagName}
                    maxLength={60}
                    disabled={creatingTag || actionPending || totalSelectedTags >= MAX_BLOG_TAGS}
                    onChange={(event) => setNewTagName(event.target.value)}
                    className="min-w-28 flex-1 rounded-lg border app-border app-bg-page px-2.5 py-2 text-xs app-text-main disabled:opacity-60"
                  />
                  <button type="submit" disabled={creatingTag || actionPending || !normalizeTagName(newTagName) || totalSelectedTags >= MAX_BLOG_TAGS}
                    className="inline-flex items-center gap-1.5 rounded-lg border app-border px-2.5 py-2 text-xs font-semibold text-brand-primary disabled:opacity-50">
                    {creatingTag ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    {t("Tạo thẻ")}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Ban tổ chức sự kiện (Organizer) */}
          {scope === "organizer" && (
            <div className="rounded-2xl border app-border app-bg-card p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="blog-organizer-select" className="text-xs font-bold app-text-main">
                  {t("Ban tổ chức sự kiện")}
                </label>
                {preselectedEventId && preselectedOrganizer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                    {t("Tự động chọn theo sự kiện đang quản lý")}
                  </span>
                )}
              </div>

              {organizerOptions.length === 0 && !eventsLoading ? (
                <p className="text-xs app-text-muted">
                  {t("Chưa có hồ sơ Ban tổ chức sự kiện khả dụng.")}
                </p>
              ) : (
                <select
                  id="blog-organizer-select"
                  disabled={isReadOnly || Boolean(preselectedEventId && preselectedOrganizer)}
                  value={organizerProfileId}
                  onChange={(e) => {
                    setOrganizerProfileId(e.target.value);
                    autosave.markDirty();
                  }}
                  className="w-full rounded-xl border app-border app-bg-page px-3 py-2 text-xs font-medium app-text-main focus:border-brand-primary focus:outline-none disabled:opacity-60"
                >
                  <option value="">{t("Chọn Ban tổ chức sự kiện...")}</option>
                  {organizerOptions.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.eventTitles.length > 0
                        ? `${org.name} (${org.eventTitles.slice(0, 2).join(", ")}${org.eventTitles.length > 2 ? ` +${org.eventTitles.length - 2}` : ""})`
                        : org.name}
                    </option>
                  ))}
                </select>
              )}

              {!preselectedEventId && relatedEventIds.length === 0 && (
                <p className="text-[11px] app-text-muted">
                  {t("Chọn Ban tổ chức đại diện khi chưa liên kết sự kiện cụ thể.")}
                </p>
              )}
            </div>
          )}

          {/* Liên kết sự kiện */}
          <div className="rounded-2xl border app-border app-bg-card p-4">
            <BlogEventSelector
              events={selectableEvents}
              selectedIds={relatedEventIds}
              lockedEventId={preselectedEventId}
              embeddedCardEventIds={embeddedCardIds}
              loading={eventsLoading}
              disabled={isReadOnly}
              onChange={handleRelatedEventsChange}
              onInsertCard={(eventId) => editorHandleRef.current?.insertEventCard(eventId)}
            />
          </div>

          {/* Thiết lập SEO */}
          <div className="rounded-2xl border app-border app-bg-card p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider app-text-muted">
              {t("Thiết lập SEO")}
            </h3>
            <div className="space-y-1.5">
              <label htmlFor="blog-seo-title" className="text-xs font-semibold app-text-main">
                {t("Tiêu đề SEO")}
              </label>
              <input
                id="blog-seo-title"
                type="text"
                maxLength={200}
                disabled={isReadOnly}
                value={seoTitle}
                onChange={(e) => {
                  setSeoTitle(e.target.value);
                  autosave.markDirty();
                }}
                placeholder={title || t("Mặc định theo tiêu đề bài viết")}
                className="w-full rounded-lg border app-border app-bg-page px-2.5 py-1.5 text-xs app-text-main focus:border-brand-primary focus:outline-none disabled:opacity-60"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="blog-seo-desc" className="text-xs font-semibold app-text-main">
                {t("Mô tả SEO")}
              </label>
              <textarea
                id="blog-seo-desc"
                rows={3}
                maxLength={320}
                disabled={isReadOnly}
                value={seoDescription}
                onChange={(e) => {
                  setSeoDescription(e.target.value);
                  autosave.markDirty();
                }}
                placeholder={excerpt || t("Mặc định theo mô tả ngắn bài viết")}
                className="w-full rounded-lg border app-border app-bg-page px-2.5 py-1.5 text-xs app-text-main focus:border-brand-primary focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          {/* Phiên bản & lịch sử kiểm duyệt */}
          {post && (
            <BlogRevisionHistory
              collapsible
              revisions={revisions}
              history={history}
              publishedRevisionId={post.publishedRevisionId}
              latestRevisionId={post.latestRevision.id}
              versionNumbers={{
                ...Object.fromEntries(revisions.map((r) => [r.id, r.versionNumber])),
                [post.latestRevision.id]: post.latestRevision.versionNumber,
                ...(post.publishedRevision && { [post.publishedRevision.id]: post.publishedRevision.versionNumber }),
              }}
            />
          )}
        </aside>
      </div>

      {/* Modal Xem trước */}
      <BlogPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={title}
        excerpt={excerpt}
        content={content}
        authorType={scope === "admin" ? "ADMIN" : "ORGANIZER"}
        authorName={selectedOrganizer?.name || post?.author?.name}
        authorAvatarUrl={post?.author?.avatarUrl}
        category={selectedCategory}
        tags={selectedTagObjects}
        coverUrl={coverMediaId ? mediaMap[coverMediaId] : null}
        localCoverUrl={localMedia[coverMediaId]}
        coverAlt={coverAlt}
        coverCaption={coverCaption}
        readingTime={wordStats.readingTime}
        updatedAt={post?.latestRevision.updatedAt}
        media={mediaMap}
        localMedia={localMedia}
        relatedEventIds={relatedEventIds}
        eventsById={linkedEventModels}
      />

      {/* Xác nhận rời trang khi còn thay đổi chưa lưu (chặn cả nút Back trình duyệt và link sidebar qua useBlocker) */}
      {blocker.state === "blocked" && (
        <AdminConfirmModal
          title={t("Rời trang khi có thay đổi chưa lưu?")}
          subtitle={t("Các thay đổi chưa được lưu sẽ bị mất nếu bạn rời khỏi trình soạn thảo ngay bây giờ.")}
          confirmText={t("Rời khỏi trang")}
          cancelText={t("Ở lại chỉnh sửa")}
          isDanger
          onClose={() => blocker.reset?.()}
          onConfirm={() => blocker.proceed?.()}
        />
      )}

      {/* Xác nhận rút yêu cầu duyệt */}
      {confirmWithdrawOpen && (
        <AdminConfirmModal
          title={t("Rút yêu cầu kiểm duyệt?")}
          subtitle={t("Phiên bản đang chờ duyệt sẽ chuyển sang trạng thái Đã rút duyệt để bạn tiếp tục chỉnh sửa.")}
          confirmText={t("Rút yêu cầu")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={actionPending}
          onClose={() => setConfirmWithdrawOpen(false)}
          onConfirm={() => void handleWithdraw()}
        />
      )}
    </div>
  );
};

export default BlogEditorWorkspace;
