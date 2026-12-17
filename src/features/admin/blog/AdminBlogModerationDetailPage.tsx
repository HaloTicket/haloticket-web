import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Eye,
  List,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type {
  BlogCategoryAdmin,
  BlogLinkedEvent,
  BlogModerationDetail,
  BlogModerationRequest,
  BlogRevision,
  BlogTerm,
} from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { getLocale } from "@/i18n";
import { resolveBlogImageUrl } from "@/utils/blogRichText";
import { extractMediaIds, mapBlogErrorMessage } from "@/utils/blogManagement";
import { BlogApprovalDialog } from "./BlogApprovalDialog";
import { BlogRevisionStatusPill } from "@/components/blog/management/BlogStatusBadge";
import { BlogPreviewArticle } from "@/components/blog/management/BlogPreviewModal";
import { BlogRevisionHistory } from "@/components/blog/management/BlogRevisionHistory";
import { BlogRejectionDialog } from "@/components/blog/management/BlogRejectionDialog";
import { BlogModerationRiskCard } from "./BlogModerationRiskCard";
import { BlogModerationCard } from "./BlogModerationCard";
import { BlogRiskCell } from "./BlogRiskControls";
import { findBlogEvidence, selectBlogEvidence } from "./blogRiskEvidence";
import { useBlogRevisionRisk } from "./useBlogRevisionRisk";

const MODERATION_CHECKLIST = [
  "Tiêu đề và nội dung phù hợp với chính sách",
  "Thông tin sự kiện chính xác",
  "Liên kết và nguồn trích dẫn an toàn",
  "Hình ảnh sử dụng hợp lệ",
  "Không chứa nội dung nhạy cảm, spam",
  "Danh sách sự kiện liên kết hợp lệ",
];

type PreviewTab = "pending" | "published" | "diff";
const EVIDENCE_SELECTION = "selection:bg-amber-200 selection:text-amber-950 dark:selection:bg-amber-800 dark:selection:text-amber-50";

const NOTE_LIMIT = 500;
const TOOL_BUTTON = "inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200/90 app-bg-card px-3.5 py-1.5 text-xs font-bold app-text-main shadow-xs hover:border-blue-400 dark:border-zinc-700 cursor-pointer";
const VERSION_BUTTON = "inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-full border border-blue-300 bg-blue-50/40 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap text-blue-600 hover:bg-blue-50 aria-pressed:bg-blue-100/80 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer";
const DECISION_BUTTON = "inline-flex min-h-10 w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors disabled:opacity-50 enabled:cursor-pointer";

function submittedRevisionId(revision?: BlogRevision | null) {
  return revision?.submittedAt && revision.status !== "DRAFT" ? revision.id : undefined;
}

/**
 * Trang chi tiết kiểm duyệt bài viết Blog phía Admin (`/admin/blog/moderation/:revisionId`).
 * Bố cục hai cột gồm nội dung bên trái và các công cụ kiểm duyệt bên phải.
 * Hỗ trợ chuyển đổi & so sánh giữa phiên bản đang công khai (`publishedRevision`) và phiên bản chờ duyệt (`revision`).
 */
export const AdminBlogModerationDetailPage: React.FC = () => {
  const { revisionId = "" } = useParams<{ revisionId: string }>();
  return <AdminBlogModerationWorkspace key={revisionId} revisionId={revisionId} />;
};

const AdminBlogModerationWorkspace: React.FC<{ revisionId: string }> = ({ revisionId }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<BlogModerationDetail | null>(null);
  const [categories, setCategories] = useState<BlogCategoryAdmin[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [eventsById, setEventsById] = useState<Map<string, BlogLinkedEvent>>(new Map());
  const [resolvedMedia, setResolvedMedia] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  const [requestedTab, setPreviewTab] = useState<PreviewTab>("pending");
  const hasPublishedComparison = Boolean(detail?.publishedRevision && detail.publishedRevision.id !== detail.revision.id);
  const previewTab = hasPublishedComparison ? requestedTab : "pending";
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [approveNote, setApproveNote] = useState("");
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [requireHighRiskConfirmation, setRequireHighRiskConfirmation] = useState(false);
  const [rejectMode, setRejectMode] = useState<"request_revision" | "reject" | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [preview, setPreview] = useState<HTMLDivElement | null>(null);
  const [bodyPreview, setBodyPreview] = useState<HTMLDivElement | null>(null);
  const [contentClips, setContentClips] = useState(false);
  const [contentExpanded, setContentExpanded] = useState(false);
  const contentHeader = useRef<HTMLHeadingElement>(null);
  const detailRequest = useRef(0);

  const refreshDetail = useCallback(() => {
    const request = ++detailRequest.current;
    void blogManagementApi.adminModerationDetail(revisionId).then((value) => {
      if (request === detailRequest.current) setDetail(value);
    }).catch(() => { });
  }, [revisionId]);

  const organizerPost = detail?.post.authorType === "ORGANIZER";
  const pendingRiskId = organizerPost ? submittedRevisionId(detail?.revision) : undefined;
  const publishedRiskId = organizerPost ? submittedRevisionId(detail?.publishedRevision) : undefined;
  const pendingRisk = useBlogRevisionRisk(pendingRiskId, refreshDetail);
  const publishedRisk = useBlogRevisionRisk(publishedRiskId === pendingRiskId ? undefined : publishedRiskId, refreshDetail);

  const loadDetail = useCallback(async () => {
    if (!revisionId) return;
    ++detailRequest.current;
    setLoading(true);
    setError(null);
    setConflictMsg(null);
    try {
      const [modDetail, cats, tagList] = await Promise.all([
        blogManagementApi.adminModerationDetail(revisionId),
        blogManagementApi.adminListCategories().catch(() => []),
        blogManagementApi.adminListTags().catch(() => []),
      ]);
      setDetail(modDetail);
      setCategories(cats);
      setTags(tagList);

      const existingMedia = modDetail.media ?? modDetail.post.media ?? {};
      const mediaIds = Array.from(
        new Set([
          ...extractMediaIds(modDetail.revision.content, modDetail.revision.coverMediaId),
          ...(modDetail.publishedRevision
            ? extractMediaIds(
              modDetail.publishedRevision.content,
              modDetail.publishedRevision.coverMediaId,
            )
            : []),
        ]),
      ).filter((mid) => !existingMedia[mid]);
      if (mediaIds.length > 0) {
        const freshUrls = await blogManagementApi.resolveMediaUrls("admin", mediaIds);
        setResolvedMedia({ ...existingMedia, ...freshUrls });
      } else {
        setResolvedMedia(existingMedia);
      }

      const allEventIds = Array.from(
        new Set([
          ...(modDetail.revision.relatedEventIds ?? []),
          ...(modDetail.publishedRevision?.relatedEventIds ?? []),
        ]),
      );
      if (allEventIds.length > 0) {
        const resolved = await blogApi.resolveLinkedEvents(allEventIds);
        const map = new Map<string, BlogLinkedEvent>();
        for (const ev of resolved) map.set(ev.id, ev);
        setEventsById(map);
      } else {
        setEventsById(new Map());
      }
    } catch (err) {
      const info = extractBlogApiError(err);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setLoading(false);
    }
  }, [revisionId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDetail]);

  useEffect(() => {
    if (!bodyPreview) return;
    const measure = () => setContentClips(bodyPreview.scrollHeight > bodyPreview.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(bodyPreview);
    if (bodyPreview.firstElementChild) observer.observe(bodyPreview.firstElementChild);
    return () => observer.disconnect();
  }, [bodyPreview, contentExpanded, detail?.revision.id, previewTab]);

  const switchView = (view: PreviewTab) => {
    setContentExpanded(false);
    setPreviewTab(view);
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, BlogCategoryAdmin>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const handleApprove = async (options: Pick<BlogModerationRequest, "featured" | "confirmHighRisk" | "overrideReason">) => {
    if (!detail || previewTab !== "pending" || detail.revision.status !== "PENDING_REVIEW") return;
    setActionPending(true);
    setConflictMsg(null);
    try {
      await blogManagementApi.adminApproveRevision(detail.revision.id, {
        expectedVersion: detail.revision.version,
        reason: approveNote.trim() || undefined,
        ...options,
      });
      toast.success(t("Đã phê duyệt và xuất bản phiên bản bài viết."));
      setApproveConfirmOpen(false);
      navigate(PATHS.ADMIN_BLOG_MODERATION);
    } catch (err) {
      const info = extractBlogApiError(err);
      const msg = mapBlogErrorMessage(info.code, info.message);
      if (info.code === "BLOG_HIGH_RISK_CONFIRMATION_REQUIRED") {
        setRequireHighRiskConfirmation(true);
      } else if (info.isConflict) {
        setConflictMsg(msg);
        setApproveConfirmOpen(false);
      } else {
        toast.error(msg);
      }
    } finally {
      setActionPending(false);
    }
  };

  const handleReject = async (reason: string, mode: "request_revision" | "reject") => {
    if (!detail || previewTab !== "pending" || detail.revision.status !== "PENDING_REVIEW") return;
    setActionPending(true);
    setConflictMsg(null);
    try {
      await blogManagementApi.adminRejectRevision(detail.revision.id, {
        expectedVersion: detail.revision.version,
        reason,
        ...(mode === "request_revision" ? { requestChanges: true } : {}),
      });
      toast.success(
        mode === "request_revision"
          ? t("Đã gửi yêu cầu chỉnh sửa cho Ban tổ chức.")
          : t("Đã từ chối phiên bản bài viết và gửi thông báo cho Ban tổ chức."),
      );
      setRejectMode(null);
      navigate(PATHS.ADMIN_BLOG_MODERATION);
    } catch (err) {
      const info = extractBlogApiError(err);
      const msg = mapBlogErrorMessage(info.code, info.message);
      if (info.isConflict) {
        setConflictMsg(msg);
        setRejectMode(null);
      } else {
        toast.error(msg);
      }
    } finally {
      setActionPending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-brand-primary" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card p-6 text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <p className="text-sm app-text-main">{error ?? t("Không tìm thấy yêu cầu kiểm duyệt.")}</p>
        <button
          type="button"
          onClick={() => navigate(PATHS.ADMIN_BLOG_MODERATION)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t("Quay lại hàng đợi kiểm duyệt")}</span>
        </button>
      </div>
    );
  }

  const { post, revision, publishedRevision, history } = detail;
  const media = resolvedMedia;
  const pendingRevision = revision.status === "PENDING_REVIEW";
  const canDecide = pendingRevision && organizerPost;
  const canAct = canDecide && previewTab === "pending";
  const isPublic = post.status === "PUBLISHED";
  const approveLabel = t(hasPublishedComparison ? "Phê duyệt cập nhật" : "Duyệt và xuất bản");
  const pendingSummary = pendingRisk.assessment ?? (post.risk?.revisionId === revision.id ? post.risk : undefined);
  const publishedSummary = publishedRisk.assessment ?? (post.risk?.revisionId === publishedRevision?.id ? post.risk : undefined);
  const highRisk = requireHighRiskConfirmation || pendingSummary?.risk_level === "HIGH";
  const shownRisk = previewTab === "published" ? publishedRisk : pendingRisk;
  const shownRiskId = previewTab === "published" ? publishedRiskId : pendingRiskId;
  const shownSummary = previewTab === "published" ? publishedSummary : pendingSummary;
  const riskStatus = shownSummary?.status ?? "UNSCORED";
  const shownRevision = previewTab === "published" && publishedRevision ? publishedRevision : revision;
  const coverUrl = resolveBlogImageUrl(shownRevision.coverMediaId ? media[shownRevision.coverMediaId] : null);
  const submittedAt = revision.submittedAt
    ? new Date(revision.submittedAt).toLocaleString(getLocale(), { dateStyle: "short", timeStyle: "short" })
    : "—";
  const revisionLabel = previewTab === "published" ? "blog.moderation.viewingApproved"
    : pendingRevision ? "blog.moderation.viewingPending" : "blog.moderation.viewingSelected";
  const organizerName = post.author?.name || t("Ban tổ chức");
  const requestFields: Array<{ label: string; value: React.ReactNode }> = [
    { label: t("Loại yêu cầu"), value: t(hasPublishedComparison ? "Bản chỉnh sửa" : "Bài viết mới") },
    { label: t("Ban tổ chức"), value: organizerName },
    { label: t("Người gửi"), value: detail.submittedByName || organizerName },
    { label: t("Thời điểm gửi"), value: submittedAt },
    { label: t("Phiên bản"), value: `v${revision.versionNumber}` },
    {
      label: t("Sự kiện liên kết"),
      value: revision.relatedEventIds.length > 0 ? (
        <span className="font-bold text-blue-600 dark:text-blue-400">
          {revision.relatedEventIds.length} {t("sự kiện")}
        </span>
      ) : (
        0
      ),
    },
    { label: t("Yêu cầu nổi bật"), value: t(revision.featuredRequested ? "Có" : "Không") },
  ];
  const riskPanel = (
    <BlogModerationRiskCard
      assessment={shownSummary}
      status={riskStatus}
      loading={shownRisk.loading}
      refreshing={shownRisk.refreshing}
      error={shownRisk.error}
      onRefresh={shownRiskId ? () => void shownRisk.recheck() : undefined}
      renderEvidence={(piece) => {
        const range = preview && preview.dataset.blogRiskRevision === shownRiskId ? findBlogEvidence(preview, piece) : null;
        if (!range) return null;
        return (
          <button
            type="button"
            title={t("blog.risk.jumpToEvidence")}
            onClick={() => {
              if (contentClips) flushSync(() => setContentExpanded(true));
              selectBlogEvidence(range);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-100/70 px-1.5 py-0.5 text-left text-slate-900 underline decoration-dotted underline-offset-2 hover:bg-amber-200/80 dark:bg-amber-400/20 dark:text-amber-100 dark:hover:bg-amber-400/30"
          >
            <q>{piece.text}</q>
            <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
          </button>
        );
      }}
    />
  );

  const toggleContentExpanded = () => {
    if (!contentExpanded) {
      setContentExpanded(true);
      return;
    }
    flushSync(() => setContentExpanded(false));
    contentHeader.current?.focus({ preventScroll: true });
    contentHeader.current?.scrollIntoView?.({ block: "nearest" });
  };

  const renderRevisionPreview = (rev: BlogRevision) => (
    <BlogPreviewArticle
      title={rev.title}
      excerpt={rev.excerpt}
      content={rev.content}
      authorType={post.authorType}
      authorName={post.author?.name}
      authorAvatarUrl={post.author?.avatarUrl}
      organizerProfileId={post.author?.organizerProfileId}
      category={rev.categoryId ? (categoryMap.get(rev.categoryId) ?? null) : null}
      tags={rev.tagIds.flatMap((id) => tags.find((tag) => tag.id === id) ?? [])}
      bodyHeading={t("blog.moderation.content")}
      readingTime={rev.readingTime}
      updatedAt={post.publishedRevisionId === rev.id
        ? rev.reviewedAt ?? post.publishedAt ?? rev.updatedAt
        : rev.updatedAt}
      media={media}
      relatedEventIds={rev.relatedEventIds}
      eventsById={eventsById}
      bodyContainerId="blog-moderation-preview"
      bodyContainerRef={setBodyPreview}
      collapsedBody={!contentExpanded}
      bodyClipped={contentClips}
      onBodyFocusExpand={() => flushSync(() => setContentExpanded(true))}
      onToggleBodyExpand={toggleContentExpanded}
    />
  );

  const diffRows = hasPublishedComparison && publishedRevision
    ? [
      {
        label: t("Tiêu đề"),
        before: publishedRevision.title,
        after: revision.title,
        changed: publishedRevision.title !== revision.title,
      },
      {
        label: t("Mô tả ngắn"),
        before: publishedRevision.excerpt || "—",
        after: revision.excerpt || "—",
        changed: (publishedRevision.excerpt || "") !== (revision.excerpt || ""),
      },
      {
        label: t("Danh mục"),
        before:
          (publishedRevision.categoryId && categoryMap.get(publishedRevision.categoryId)?.name) ||
          "—",
        after: (revision.categoryId && categoryMap.get(revision.categoryId)?.name) || "—",
        changed: (publishedRevision.categoryId || "") !== (revision.categoryId || ""),
      },
      {
        label: t("Sự kiện liên kết"),
        before: `${publishedRevision.relatedEventIds.length} ${t("sự kiện")}`,
        after: `${revision.relatedEventIds.length} ${t("sự kiện")}`,
        changed:
          JSON.stringify(publishedRevision.relatedEventIds) !==
          JSON.stringify(revision.relatedEventIds),
      },
      {
        label: t("Nội dung"),
        before: `${publishedRevision.readingTime} ${t("phút đọc")}`,
        after: `${revision.readingTime} ${t("phút đọc")}`,
        changed:
          JSON.stringify(publishedRevision.content) !== JSON.stringify(revision.content),
      },
    ]
    : [];

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <nav aria-label={t("blog.moderation.breadcrumb")} className="flex flex-wrap items-center gap-x-2 text-xs font-medium app-text-muted">
          <span>{t("Quản lý nội dung")}</span>
          <span aria-hidden="true">/</span>
          <Link to={PATHS.ADMIN_BLOG_MODERATION} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">{t("blog.moderation.queue")}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-bold text-blue-600 dark:text-blue-400">{t("blog.moderation.detail")}</span>
        </nav>
        <h1 className="text-xl font-extrabold tracking-tight app-text-main sm:text-2xl">{t("blog.moderation.detail")}</h1>
        <p className="text-sm app-text-muted">{t("blog.moderation.description")}</p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 py-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <Link to={PATHS.ADMIN_BLOG_MODERATION} className={TOOL_BUTTON}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {t("Quay lại danh sách")}
          </Link>
          <div className="space-y-0.5 text-xs">
            {pendingRevision
              ? <p className="font-extrabold app-text-main">{t("blog.moderation.pendingArticle")}</p>
              : <BlogRevisionStatusPill status={revision.status} />}
            <p className="app-text-muted">{t("blog.moderation.source", { name: organizerName })}</p>
            {post.status === "UNPUBLISHED" && <span className="app-text-muted">{t("Ngừng công khai")}</span>}
          </div>
        </div>
        {hasPublishedComparison && (
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
            <button type="button" aria-pressed={previewTab === "diff"} className={VERSION_BUTTON}
              onClick={() => switchView(previewTab === "diff" ? "pending" : "diff")}>
              <List className="size-3.5" aria-hidden="true" />
              {t("blog.moderation.compare")}
            </button>
            <button type="button" aria-pressed={previewTab === "published"} className={VERSION_BUTTON}
              onClick={() => switchView(previewTab === "published" ? "pending" : "published")}>
              <Eye className="size-3.5" aria-hidden="true" />
              {t(previewTab === "published"
                ? pendingRevision ? "blog.moderation.returnToPending" : "blog.moderation.returnToRequest"
                : "blog.moderation.viewApproved")}
            </button>
          </div>
        )}
      </div>

      {conflictMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-600/50 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{conflictMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("Tải lại")}</span>
          </button>
        </div>
      )}

      {/* Bố cục 2 cột: 70% Preview / 30% Thông tin & Kiểm duyệt */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <div className="min-w-0 space-y-4">
          {previewTab !== "diff" && (
            <>
              {coverUrl && (
                <figure className="overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm">
                  <img src={coverUrl} alt={shownRevision.coverAlt || shownRevision.title}
                    className="aspect-[2.6/1] w-full object-cover lg:aspect-[3.1/1]" />
                  {shownRevision.coverCaption && (
                    <figcaption className="px-4 py-2 text-center text-xs app-text-muted">{shownRevision.coverCaption}</figcaption>
                  )}
                </figure>
              )}
              {riskPanel}
            </>
          )}

          {previewTab === "diff" && publishedRevision && (
            <div className="rounded-2xl border app-border app-bg-card p-5 space-y-4">
              <h2 className="text-sm font-extrabold app-text-main">
                {t("blog.moderation.comparisonTitle")}
              </h2>
              <div className="overflow-x-auto rounded-xl border app-border">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b app-border bg-slate-50 dark:bg-zinc-900/60 text-left font-bold app-text-muted">
                      <th className="px-3 py-2">{t("Trường")}</th>
                      <th className="px-3 py-2">{t(isPublic ? "Đang công khai" : "Đã duyệt")} (v{publishedRevision.versionNumber})</th>
                      <th className="px-3 py-2">{t(pendingRevision ? "Chờ duyệt" : "Phiên bản được chọn")} (v{revision.versionNumber})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    <tr>
                      <td className="px-3 py-2.5 font-bold app-text-main">{t("blog.risk.column")}</td>
                      <td className="px-3 py-2.5"><BlogRiskCell risk={publishedSummary} loading={publishedRisk.loading} /></td>
                      <td className="px-3 py-2.5"><BlogRiskCell risk={pendingSummary} loading={pendingRisk.loading} /></td>
                    </tr>
                    {diffRows.map((row) => (
                      <tr
                        key={row.label}
                        className={
                          row.changed ? "bg-amber-50/50 dark:bg-amber-950/20" : undefined
                        }
                      >
                        <td className="px-3 py-2.5 font-bold app-text-main whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="px-3 py-2.5 app-text-muted">{row.before}</td>
                        <td className="px-3 py-2.5 font-medium app-text-main">{row.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {previewTab !== "diff" && (
            <section aria-label={t("blog.moderation.content")} className="overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm">
              <div className="px-4 pt-4 sm:px-5">
                <h3 ref={contentHeader} tabIndex={-1} className="mb-3 inline-flex rounded-full bg-emerald-100/75 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/55 dark:text-emerald-300">
                  {t(revisionLabel, { version: shownRevision.versionNumber })}
                </h3>
                <div
                  ref={setPreview}
                  data-blog-risk-revision={shownRevision.id}
                  className={EVIDENCE_SELECTION}
                >
                  {renderRevisionPreview(shownRevision)}
                </div>
              </div>
              {(contentExpanded || contentClips) && (
                <div className="mt-4 border-t border-slate-100 px-4 py-2.5 text-center dark:border-zinc-800">
                  <button type="button" aria-controls="blog-moderation-preview" aria-expanded={contentExpanded}
                    className="inline-flex cursor-pointer items-center gap-1 px-3 py-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
                    onClick={toggleContentExpanded}>
                    <span>{t(contentExpanded ? "blog.moderation.collapseContent" : "blog.moderation.expandContent")}</span>
                    {contentExpanded ? (
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
              {!contentExpanded && !contentClips && <div className="pb-4" />}
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <BlogModerationCard title={t("Thông tin yêu cầu")}>
            <dl className="space-y-1 px-4 py-2.5 text-xs">
              {requestFields.map(({ label, value }) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-1">
                  <dt className="shrink-0 app-text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-semibold app-text-main">{value}</dd>
                </div>
              ))}
            </dl>
          </BlogModerationCard>

          <BlogModerationCard title={t("Checklist kiểm duyệt")}>
            <ul className="space-y-1.5 px-4 py-3">
              {MODERATION_CHECKLIST.map((item, idx) => (
                <li key={item}>
                  <label className="flex cursor-pointer items-start gap-2.5 py-0.5 text-xs leading-snug app-text-main">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[idx])}
                      onChange={(event) => setCheckedItems((previous) => ({ ...previous, [idx]: event.target.checked }))}
                      className="mt-0.5 accent-[var(--color-brand-primary)]"
                    />
                    <span>{t(item)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </BlogModerationCard>

          {canDecide && (
            <BlogModerationCard title={t("blog.moderation.note")}>
              <div className="p-4">
                <label htmlFor="moderation-note" className="sr-only">
                  {t("Ghi chú kiểm duyệt (tùy chọn khi duyệt)")}
                </label>
                <div className="relative">
                  <textarea
                    id="moderation-note"
                    rows={3}
                    value={approveNote}
                    maxLength={NOTE_LIMIT}
                    placeholder={t("blog.moderation.notePlaceholder")}
                    onChange={(event) => setApproveNote(event.target.value)}
                    className="w-full rounded-xl border app-border app-bg-page px-3 py-2 pb-6 text-xs app-text-main placeholder:app-text-muted focus:border-blue-500 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute bottom-2 right-3 text-[11px] tabular-nums app-text-muted">
                    {approveNote.length}/{NOTE_LIMIT}
                  </span>
                </div>
              </div>
            </BlogModerationCard>
          )}

          <BlogModerationCard title={t("Quyết định kiểm duyệt")}>
            <div className="space-y-2 p-4">
              {!canDecide ? (
                <p className="text-xs app-text-muted">
                  {t("Phiên bản này không còn ở trạng thái chờ duyệt nên không thể phê duyệt hoặc từ chối.")}
                </p>
              ) : (
                <>
                  {!canAct && (
                    <p className="text-xs app-text-muted">{t("blog.moderation.returnToDecide")}</p>
                  )}
                  <button type="button" disabled={!canAct || actionPending || pendingRisk.loading}
                    onClick={() => setApproveConfirmOpen(true)}
                    className={`${DECISION_BUTTON} bg-emerald-600 text-white shadow-xs hover:bg-emerald-700`}>
                    {approveLabel}
                  </button>
                  <button type="button" disabled={!canAct || actionPending || pendingRisk.loading}
                    onClick={() => setRejectMode("request_revision")}
                    className={`${DECISION_BUTTON} border border-blue-400 bg-blue-50/30 text-blue-600 hover:bg-blue-50 dark:border-blue-600 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50`}>
                    {t("blog.moderation.requestRevision")}
                  </button>
                  <button type="button" disabled={!canAct || actionPending || pendingRisk.loading}
                    onClick={() => setRejectMode("reject")}
                    className={`${DECISION_BUTTON} border border-rose-300 bg-rose-50/40 text-rose-600 hover:bg-rose-50 dark:border-rose-500/50 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50`}>
                    {t("blog.moderation.rejectAction")}
                  </button>
                </>
              )}
            </div>
          </BlogModerationCard>

          <BlogRevisionHistory
            compactModeration
            history={history}
            publishedRevisionId={post.publishedRevisionId}
            latestRevisionId={post.latestRevision.id}
            versionNumbers={{
              [post.latestRevision.id]: post.latestRevision.versionNumber,
              [revision.id]: revision.versionNumber,
              ...(publishedRevision && { [publishedRevision.id]: publishedRevision.versionNumber }),
            }}
          />
        </aside>
      </div>

      {/* Confirmation duyệt bài */}
      {approveConfirmOpen && canAct && (
        <BlogApprovalDialog
          confirmText={approveLabel}
          subtitle={
            hasPublishedComparison && isPublic
              ? t("Phiên bản mới sẽ thay thế phiên bản đang hiển thị trên trang Customer Blog.")
              : t("Bài viết sẽ được công khai ngay trên trang Customer Blog.")
          }
          featuredRequested={revision.featuredRequested}
          highRisk={highRisk}
          pending={actionPending}
          onClose={() => setApproveConfirmOpen(false)}
          onConfirm={(options) => void handleApprove(options)}
        />
      )}

      {/* Dialog yêu cầu chỉnh sửa hoặc từ chối kèm lý do bắt buộc */}
      {rejectMode !== null && canAct && (
        <BlogRejectionDialog
          title={t(rejectMode === "request_revision" ? "Yêu cầu chỉnh sửa bài viết" : "Từ chối phiên bản bài viết")}
          subtitle={
            hasPublishedComparison && isPublic
              ? t("Phiên bản đang công khai hiện tại vẫn sẽ tiếp tục hiển thị trên Customer Blog.")
              : revision.title
          }
          confirmText={t(rejectMode === "request_revision" ? "Gửi yêu cầu chỉnh sửa" : "Xác nhận từ chối")}
          isDanger={rejectMode === "reject"}
          pending={actionPending}
          onClose={() => setRejectMode(null)}
          onConfirm={(reason) => void handleReject(reason, rejectMode)}
        />
      )}
    </div>
  );
};

export default AdminBlogModerationDetailPage;
