import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import type {
  BlogAuditEntry,
  BlogLinkedEvent,
  BlogManagePost,
  BlogManagementStats,
  BlogPostStatus,
  BlogRevision,
  BlogRevisionStatus,
  BlogTerm,
} from "@/types/blog";
import { PATHS } from "@/routes/paths";
import { blogApi } from "@/services/blogApi";
import { blogManagementApi, extractBlogApiError } from "@/services/blogManagementApi";
import { eventApi } from "@/services/eventApi";
import { formatBlogDate, mapEventToBlogLinkedEvent } from "@/utils/blogRichText";
import { getOrganizerPostActions, mapBlogErrorMessage } from "@/utils/blogManagement";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { BlogStatusBadge } from "@/components/blog/management/BlogStatusBadge";
import { BlogPreviewModal } from "@/components/blog/management/BlogPreviewModal";
import { BlogRevisionHistory } from "@/components/blog/management/BlogRevisionHistory";

type FilterTab = "ALL" | "PUBLISHED" | "PENDING_REVIEW" | "REJECTED" | "DRAFT" | "UNPUBLISHED";

export interface OrganizerPostsPageProps {
  /** Khi truyền `scopedEventId`, trang hoạt động trong ngữ cảnh Quản trị sự kiện (`/organizer/events/:eventId/manage/posts`). */
  scopedEventId?: string;
  scopedEventTitle?: string;
}

/**
 * Trang quản lý bài viết Blog dùng chung cho cả Organizer Center (`/organizer/my-posts`)
 * và Event Management Portal (`/organizer/events/:eventId/manage/posts`).
 */
export const OrganizerPostsPage: React.FC<OrganizerPostsPageProps> = ({
  scopedEventId,
  scopedEventTitle,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [posts, setPosts] = useState<BlogManagePost[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [stats, setStats] = useState<BlogManagementStats | null>(null);
  const [categories, setCategories] = useState<BlogTerm[]>([]);
  const [tags, setTags] = useState<BlogTerm[]>([]);
  const [myEvents, setMyEvents] = useState<{ id: string; title: string; linked?: BlogLinkedEvent }[]>([]);

  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [eventFilter, setEventFilter] = useState(scopedEventId ?? "");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [previewPost, setPreviewPost] = useState<BlogManagePost | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{
    post: BlogManagePost;
    revisions: BlogRevision[];
    audit: BlogAuditEntry[];
    loading: boolean;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: "submit" | "withdraw" | "unpublish";
    post: BlogManagePost;
  } | null>(null);
  const [actionPending, setActionPending] = useState(false);

  const effectiveEventId = scopedEventId ?? eventFilter;

  const createPath = scopedEventId
    ? PATHS.EVENT_MANAGE_POST_NEW(scopedEventId)
    : PATHS.ORGANIZER_POST_NEW;

  const buildEditPath = (postId: string) =>
    scopedEventId
      ? PATHS.EVENT_MANAGE_POST_EDIT(scopedEventId, postId)
      : PATHS.ORGANIZER_POST_EDIT(postId);

  useEffect(() => {
    Promise.all([blogApi.getCategories(), blogApi.getTags()])
      .then(([cats, tagList]) => {
        setCategories(cats);
        setTags(tagList);
      })
      .catch(() => {});

    eventApi
      .getMyEvents()
      .then((list) => {
        const mapped = list
          .map((item) => {
            const rec = item as unknown as Record<string, unknown>;
            const id = String(rec.id ?? "").trim();
            const title = String(rec.title ?? "").trim();
            if (!id || !title) return null;
            return {
              id,
              title,
              linked: mapEventToBlogLinkedEvent(rec) ?? undefined,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        setMyEvents(mapped);
      })
      .catch(() => {});
  }, []);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      let status: BlogPostStatus | "" = "";
      let revisionStatus: BlogRevisionStatus | "" = "";
      if (activeTab === "PUBLISHED") status = "PUBLISHED";
      else if (activeTab === "UNPUBLISHED") status = "UNPUBLISHED";
      else if (activeTab === "DRAFT") revisionStatus = "DRAFT";
      else if (activeTab === "PENDING_REVIEW") revisionStatus = "PENDING_REVIEW";
      else if (activeTab === "REJECTED") revisionStatus = "REJECTED";

      const [pageData, statsData] = await Promise.all([
        blogManagementApi.organizerListPosts({
          q: searchQuery || undefined,
          status,
          revisionStatus,
          categoryId: categoryFilter || undefined,
          eventId: effectiveEventId || undefined,
          page,
          size: 12,
        }),
        scopedEventId
          ? Promise.resolve(null)
          : blogManagementApi.organizerGetStats().catch(() => null),
      ]);

      setPosts(pageData.content);
      setTotalElements(pageData.totalElements);
      setTotalPages(pageData.totalPages);
      if (statsData) setStats(statsData);
    } catch (err) {
      const info = extractBlogApiError(err);
      setForbidden(info.isForbidden);
      setError(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setLoading(false);
    }
  }, [activeTab, categoryFilter, effectiveEventId, page, scopedEventId, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPosts();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPosts]);

  const openHistory = async (post: BlogManagePost) => {
    setHistoryTarget({ post, revisions: [], audit: [], loading: true });
    try {
      const [revs, audit] = await Promise.all([
        blogManagementApi.organizerRevisions(post.id),
        blogManagementApi.organizerAudit(post.id),
      ]);
      setHistoryTarget({ post, revisions: revs, audit, loading: false });
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
      setHistoryTarget(null);
    }
  };

  const executeLifecycleAction = async () => {
    if (!confirmAction) return;
    const { type, post } = confirmAction;
    setActionPending(true);
    try {
      if (type === "submit") {
        await blogManagementApi.organizerSubmit(post.id, {
          expectedRevisionId: post.latestRevision.id,
          expectedVersion: post.latestRevision.version,
        });
        toast.success(t("Đã gửi bài viết chờ kiểm duyệt."));
      } else if (type === "withdraw") {
        await blogManagementApi.organizerWithdraw(post.id, {
          expectedRevisionId: post.latestRevision.id,
          expectedVersion: post.latestRevision.version,
        });
        toast.success(t("Đã rút yêu cầu kiểm duyệt."));
      } else if (type === "unpublish") {
        await blogManagementApi.organizerUnpublish(post.id, {
          expectedRevisionId: post.publishedRevisionId ?? undefined,
          expectedVersion: post.publishedRevision?.version ?? undefined,
        });
        toast.success(t("Đã ngừng công khai bài viết."));
      }
      setConfirmAction(null);
      void loadPosts();
    } catch (err) {
      const info = extractBlogApiError(err);
      toast.error(mapBlogErrorMessage(info.code, info.message));
    } finally {
      setActionPending(false);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, BlogTerm>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const eventTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of myEvents) map.set(e.id, e.title);
    return map;
  }, [myEvents]);

  const linkedEventsMap = useMemo(() => {
    const map = new Map<string, BlogLinkedEvent>();
    for (const e of myEvents) {
      if (e.linked) map.set(e.id, e.linked);
    }
    return map;
  }, [myEvents]);

  const scopedTotalViews = useMemo(
    () => posts.reduce((sum, p) => sum + (p.viewCount || 0), 0),
    [posts],
  );

  const tabs: { id: FilterTab; label: string; count?: number }[] = [
    { id: "ALL", label: t("Tất cả"), count: stats?.total },
    { id: "PUBLISHED", label: t("Đã xuất bản"), count: stats?.published },
    { id: "PENDING_REVIEW", label: t("Chờ duyệt"), count: stats?.pendingReview },
    { id: "REJECTED", label: t("Bị từ chối"), count: stats?.rejected },
    { id: "DRAFT", label: t("Bản nháp"), count: stats?.draft },
    { id: "UNPUBLISHED", label: t("Ngừng công khai"), count: stats?.unpublished },
  ];

  return (
    <div className={scopedEventId ? "space-y-5" : "mx-auto max-w-7xl px-4 py-6 md:px-8 space-y-6"}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight app-text-main">
            {scopedEventId ? t("Bài viết sự kiện") : t("Bài viết của tôi")}
          </h2>
          <p className="mt-1 text-xs sm:text-sm app-text-muted">
            {scopedEventId
              ? scopedEventTitle || t("Quản lý các bài viết Blog được liên kết với sự kiện này.")
              : t("Soạn thảo, liên kết sự kiện và theo dõi kiểm duyệt bài viết Blog của Ban tổ chức.")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(createPath)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[var(--color-brand-hover)] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{scopedEventId ? t("Viết bài về sự kiện") : t("Tạo bài viết")}</span>
        </button>
      </div>

      {/* Thống kê gọn gàng */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border app-border app-bg-card px-4 py-3">
          <div className="text-[11px] font-semibold app-text-muted">
            {scopedEventId ? t("Bài viết liên quan") : t("Tổng bài viết")}
          </div>
          <div className="mt-1 text-xl font-extrabold app-text-main">
            {scopedEventId ? totalElements : (stats?.total ?? totalElements)}
          </div>
        </div>
        {!scopedEventId && (
          <>
            <div className="rounded-xl border app-border app-bg-card px-4 py-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Đã xuất bản")}</div>
              <div className="mt-1 text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {stats?.published ?? 0}
              </div>
            </div>
            <div className="rounded-xl border app-border app-bg-card px-4 py-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Chờ duyệt")}</div>
              <div className="mt-1 text-xl font-extrabold text-blue-600 dark:text-blue-400">
                {stats?.pendingReview ?? 0}
              </div>
            </div>
            <div className="rounded-xl border app-border app-bg-card px-4 py-3">
              <div className="text-[11px] font-semibold app-text-muted">{t("Bản nháp")}</div>
              <div className="mt-1 text-xl font-extrabold app-text-main">{stats?.draft ?? 0}</div>
            </div>
          </>
        )}
        <div className="rounded-xl border app-border app-bg-card px-4 py-3">
          <div className="text-[11px] font-semibold app-text-muted">{t("Tổng lượt đọc")}</div>
          <div className="mt-1 text-xl font-extrabold app-text-main">
            {(scopedEventId ? scopedTotalViews : (stats?.totalViews ?? 0)).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Bộ lọc trạng thái & tìm kiếm */}
      <div className="rounded-2xl border app-border app-bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "app-border app-bg-page app-text-muted hover:border-brand-primary hover:app-text-main"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active ? "bg-white/20 text-white" : "bg-slate-200/80 dark:bg-zinc-800"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form
            className="relative flex-1 min-w-[220px]"
            onSubmit={(e) => {
              e.preventDefault();
              setSearchQuery(searchInput);
              setPage(0);
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 app-text-muted" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Tìm kiếm theo tiêu đề bài viết...")}
              className="w-full rounded-xl border app-border app-bg-page pl-9 pr-3 py-2 text-xs app-text-main focus:border-brand-primary focus:outline-none"
            />
          </form>

          <select
            aria-label={t("Lọc theo danh mục")}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main focus:border-brand-primary focus:outline-none"
          >
            <option value="">{t("Tất cả danh mục")}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          {!scopedEventId && (
            <select
              aria-label={t("Lọc theo sự kiện liên kết")}
              value={eventFilter}
              onChange={(e) => {
                setEventFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border app-border app-bg-page px-3 py-2 text-xs app-text-main focus:border-brand-primary focus:outline-none max-w-[220px]"
            >
              <option value="">{t("Tất cả sự kiện")}</option>
              {myEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void loadPosts()}
            title={t("Làm mới danh sách")}
            className="inline-flex items-center gap-1.5 rounded-xl border app-border app-bg-page px-3 py-2 text-xs font-semibold app-text-main hover:border-brand-primary cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("Làm mới")}</span>
          </button>
        </div>
      </div>

      {/* Nội dung danh sách */}
      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border app-border app-bg-card">
          <Loader2 className="h-6 w-6 animate-spin text-brand-primary" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/30 app-bg-card p-8 text-center space-y-3"
        >
          <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
          <div className="text-sm font-bold app-text-main">
            {forbidden ? t("Không đủ quyền truy cập Blog") : t("Không thể tải danh sách bài viết")}
          </div>
          <p className="text-xs app-text-muted max-w-md mx-auto">{error}</p>
          {!forbidden && (
            <button
              type="button"
              onClick={() => void loadPosts()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t("Thử lại")}</span>
            </button>
          )}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed app-border app-bg-card p-10 text-center space-y-3">
          <FileText className="mx-auto h-10 w-10 app-text-muted opacity-50" />
          <div className="text-sm font-bold app-text-main">{t("Chưa có bài viết nào")}</div>
          <p className="text-xs app-text-muted">
            {scopedEventId
              ? t("Bắt đầu viết bài giới thiệu hoặc tổng kết để quảng bá cho sự kiện này.")
              : t("Tạo bài viết đầu tiên để chia sẻ câu chuyện và quảng bá sự kiện trên HaloTicket Blog.")}
          </p>
          <button
            type="button"
            onClick={() => navigate(createPath)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{scopedEventId ? t("Viết bài về sự kiện") : t("Tạo bài viết")}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const rev = post.latestRevision;
            const actions = getOrganizerPostActions(post);
            const category = rev.categoryId ? categoryMap.get(rev.categoryId) : null;

            return (
              <div
                key={post.id}
                className="rounded-2xl border app-border app-bg-card p-4 transition-colors hover:border-brand-primary/40 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <BlogStatusBadge postStatus={post.status} revisionStatus={rev.status} />
                      {category && (
                        <span className="rounded-full bg-slate-100 dark:bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold app-text-muted">
                          {category.name}
                        </span>
                      )}
                      <span className="text-[11px] font-mono app-text-muted">v{rev.versionNumber}</span>
                    </div>

                    <h3 className="text-base font-extrabold app-text-main line-clamp-2">
                      {rev.title}
                    </h3>

                    {rev.excerpt && (
                      <p className="text-xs app-text-muted line-clamp-2">{rev.excerpt}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] app-text-muted">
                      <span>{t("Lượt đọc")}: {post.viewCount.toLocaleString()}</span>
                      {post.updatedAt && (
                        <span>{t("Cập nhật: {{date}}", { date: formatBlogDate(post.updatedAt) })}</span>
                      )}
                      {post.publishedAt && (
                        <span>{t("Xuất bản: {{date}}", { date: formatBlogDate(post.publishedAt) })}</span>
                      )}
                      {rev.relatedEventIds.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-brand-primary" />
                          <span>
                            {rev.relatedEventIds
                              .slice(0, 2)
                              .map((id) => eventTitleMap.get(id) ?? id)
                              .join(", ")}
                            {rev.relatedEventIds.length > 2
                              ? ` +${rev.relatedEventIds.length - 2}`
                              : ""}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Các thao tác hợp lệ theo trạng thái */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {actions.canViewPublic && (
                      <Link
                        to={PATHS.BLOG_DETAIL(post.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border app-border px-2.5 py-1.5 text-xs font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{t("Xem bài")}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => setPreviewPost(post)}
                      className="inline-flex items-center gap-1 rounded-lg border app-border px-2.5 py-1.5 text-xs font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{t("Xem trước")}</span>
                    </button>

                    {actions.canEdit && (
                      <button
                        type="button"
                        onClick={() => navigate(buildEditPath(post.id))}
                        className="inline-flex items-center gap-1 rounded-lg border app-border px-2.5 py-1.5 text-xs font-semibold app-text-main hover:border-brand-primary hover:text-brand-primary cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t("Chỉnh sửa")}</span>
                      </button>
                    )}

                    {actions.canSubmit && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: "submit", post })}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-primary px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-brand-hover)] cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{t("Gửi duyệt")}</span>
                      </button>
                    )}

                    {actions.canWithdraw && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: "withdraw", post })}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t("Rút duyệt")}</span>
                      </button>
                    )}

                    {actions.canUnpublish && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: "unpublish", post })}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/40 px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>{t("Ngừng công khai")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void openHistory(post)}
                      title={t("Xem lịch sử kiểm duyệt")}
                      className="inline-flex items-center gap-1 rounded-lg border app-border px-2.5 py-1.5 text-xs font-semibold app-text-muted hover:app-text-main cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>{t("Lịch sử")}</span>
                    </button>
                  </div>
                </div>

                {actions.canViewRejection && rev.rejectionReason && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">{t("Lý do từ chối")}: </span>
                      <span>{rev.rejectionReason}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs app-text-muted">
              <span>{t("Trang {{current}} / {{total}}", { current: page + 1, total: totalPages })}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border app-border app-bg-card px-3 py-1.5 font-semibold app-text-main disabled:opacity-40 cursor-pointer"
                >
                  {t("Trang trước")}
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border app-border app-bg-card px-3 py-1.5 font-semibold app-text-main disabled:opacity-40 cursor-pointer"
                >
                  {t("Trang sau")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Xem trước */}
      {previewPost && (
        <BlogPreviewModal
          open
          onClose={() => setPreviewPost(null)}
          title={previewPost.latestRevision.title}
          excerpt={previewPost.latestRevision.excerpt}
          content={previewPost.latestRevision.content}
          authorType={previewPost.authorType}
          authorName={previewPost.author?.name}
          category={
            previewPost.latestRevision.categoryId
              ? (categoryMap.get(previewPost.latestRevision.categoryId) ?? null)
              : null
          }
          tags={tags.filter((tag) => previewPost.latestRevision.tagIds.includes(tag.id))}
          coverUrl={
            previewPost.latestRevision.coverMediaId
              ? previewPost.media?.[previewPost.latestRevision.coverMediaId]
              : null
          }
          coverAlt={previewPost.latestRevision.coverAlt}
          coverCaption={previewPost.latestRevision.coverCaption}
          readingTime={previewPost.latestRevision.readingTime}
          updatedAt={previewPost.latestRevision.updatedAt}
          media={previewPost.media}
          relatedEventIds={previewPost.latestRevision.relatedEventIds}
          eventsById={linkedEventsMap}
        />
      )}

      {/* Modal Lịch sử kiểm duyệt */}
      {historyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border app-border app-bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b app-border px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold app-text-main truncate">
                  {historyTarget.post.latestRevision.title}
                </h3>
                <p className="text-xs app-text-muted">{t("Phiên bản & lịch sử kiểm duyệt")}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded-lg border app-border p-1.5 app-text-muted hover:app-text-main cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {historyTarget.loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-brand-primary" />
                </div>
              ) : (
                <BlogRevisionHistory
                  revisions={historyTarget.revisions}
                  history={historyTarget.audit}
                  publishedRevisionId={historyTarget.post.publishedRevisionId}
                  latestRevisionId={historyTarget.post.latestRevision.id}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog cho submit / withdraw / unpublish */}
      {confirmAction && (
        <AdminConfirmModal
          title={
            confirmAction.type === "submit"
              ? t("Gửi bài viết chờ kiểm duyệt?")
              : confirmAction.type === "withdraw"
                ? t("Rút yêu cầu kiểm duyệt?")
                : t("Ngừng công khai bài viết?")
          }
          subtitle={
            confirmAction.type === "submit"
              ? t("Bài viết sẽ chuyển sang trạng thái chờ Admin kiểm duyệt và tạm khóa chỉnh sửa.")
              : confirmAction.type === "withdraw"
                ? t("Yêu cầu duyệt sẽ bị hủy để bạn có thể chỉnh sửa lại nội dung.")
                : t("Bài viết sẽ không còn hiển thị trên trang Blog công khai của Customer.")
          }
          confirmText={
            confirmAction.type === "submit"
              ? t("Gửi duyệt")
              : confirmAction.type === "withdraw"
                ? t("Rút duyệt")
                : t("Ngừng công khai")
          }
          cancelText={t("Hủy bỏ")}
          isDanger={confirmAction.type === "unpublish"}
          pending={actionPending}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void executeLifecycleAction()}
        />
      )}
    </div>
  );
};

export default OrganizerPostsPage;
