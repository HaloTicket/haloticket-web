import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, ClipboardCheck, Eye, FileText, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { blogManagementApi } from "@/services/blogManagementApi";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { BlogRiskCell } from "@/features/admin/blog/BlogRiskControls";
import type { ApprovalListRecord } from "@/features/admin/events/eventApprovalListUtils";
import type { AiRiskScoreResponse } from "@/types/ai";
import type { BlogModerationItem } from "@/types/blog";

type QueueTab = "events" | "blog";

export interface ModerationQueueCardProps {
  events: ApprovalListRecord[];
  eventsCount: number | null;
  eventsState: "loading" | "ready" | "error";
  riskMap: Record<string, AiRiskScoreResponse>;
  riskState: "idle" | "loading" | "ready" | "error";
  onRetryEvents: () => void;
  posts: BlogModerationItem[];
  postsCount: number | null;
  postsState: "loading" | "ready" | "error";
  onRetryPosts: () => void;
}

function Thumbnail({ src, fallbackIcon }: { src?: string | null; fallbackIcon?: "event" | "blog" }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className="grid size-12 shrink-0 place-items-center rounded-lg border app-border bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500"
      >
        <FileText className="size-4" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className="size-12 shrink-0 rounded-lg border app-border object-cover"
      data-kind={fallbackIcon}
    />
  );
}

/**
 * Thẻ "Yêu cầu kiểm duyệt" với 2 tab Sự kiện / Bài viết đồng bộ style tab Quản lý bài viết
 * (gạch chân xanh khi active, badge đỏ chữ trắng khi > 0, không hiển thị badge khi = 0).
 * Chỉ cho phép mở xem chi tiết để kiểm duyệt, không phê duyệt trực tiếp tại Dashboard.
 */
export function ModerationQueueCard({
  events,
  eventsCount,
  eventsState,
  riskMap,
  riskState,
  onRetryEvents,
  posts,
  postsCount,
  postsState,
  onRetryPosts,
}: ModerationQueueCardProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<QueueTab>("events");
  const [blogCoverUrls, setBlogCoverUrls] = useState<Record<string, string>>({});
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const visibleEvents = events.slice(0, 3);
  const visiblePosts = posts.slice(0, 3);

  // Giải quyết URL ảnh bìa cho tối đa 3 bài viết hiển thị khi có coverMediaId
  useEffect(() => {
    const missingIds = visiblePosts
      .map((p) => p.coverMediaId?.trim() ?? "")
      .filter((id) => Boolean(id) && !(id in blogCoverUrls));

    if (missingIds.length === 0) return;

    let active = true;
    void blogManagementApi
      .resolveMediaUrls("admin", missingIds)
      .then((resolved) => {
        if (!active || Object.keys(resolved).length === 0) return;
        setBlogCoverUrls((prev) => ({ ...prev, ...resolved }));
      })
      .catch(() => {
        // Giữ fallback icon khi không đọc được URL ảnh bài viết
      });
    return () => {
      active = false;
    };
  }, [visiblePosts, blogCoverUrls]);

  const tabs: { id: QueueTab; label: string; count: number | null }[] = [
    { id: "events", label: t("Sự kiện"), count: eventsCount },
    { id: "blog", label: t("Bài viết"), count: postsCount },
  ];

  const onTabKeyDown = (event: ReactKeyboardEvent, index: number) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextIdx = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActiveTab(tabs[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  const viewAllLink =
    activeTab === "events" ? PATHS.ADMIN_EVENTS_APPROVAL : PATHS.ADMIN_BLOG_MODERATION;

  const eventRiskFallbackLabel =
    riskState === "error"
      ? t("ai.risk.loadFailed")
      : riskState === "loading"
        ? t("Đang tải")
        : undefined;

  return (
    <section
      aria-label={t("Yêu cầu kiểm duyệt")}
      className="blog-management-panel flex h-full flex-col justify-between p-4 sm:p-5"
    >
      <div className="space-y-3">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
            <ClipboardCheck className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t("Yêu cầu kiểm duyệt")}</span>
          </h2>
          <Link
            to={viewAllLink}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
          >
            <span>{t("Xem tất cả")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Tab bar chuẩn Quản lý bài viết */}
        <div className="border-b app-border">
          <div role="tablist" aria-label={t("Loại yêu cầu kiểm duyệt")} className="flex flex-wrap">
            {tabs.map((tab, index) => {
              const isActive = activeTab === tab.id;
              const showBadge = typeof tab.count === "number" && tab.count > 0;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  type="button"
                  role="tab"
                  data-blog-page-tab=""
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                  className="cursor-pointer"
                >
                  <span>{tab.label}</span>
                  {showBadge && (
                    <span className="admin-dashboard-tab-badge" data-testid={`queue-badge-${tab.id}`}>
                      {tab.count! > 99 ? "99+" : tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Nội dung Tab Sự kiện */}
        {activeTab === "events" && (
          <div key={activeTab} className="admin-tab-panel-transition">
            {eventsState === "loading" && visibleEvents.length === 0 ? (
              <div role="status" aria-busy="true" className="space-y-2.5 pt-1">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-18 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60"
                  />
                ))}
              </div>
            ) : eventsState === "error" ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs dark:border-rose-800/70 dark:bg-rose-950/40"
              >
                <span className="font-semibold text-rose-700 dark:text-rose-300">
                  {t("Không thể tải danh sách sự kiện chờ duyệt.")}
                </span>
                <button
                  type="button"
                  onClick={onRetryEvents}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:text-rose-300"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>{t("Thử lại")}</span>
                </button>
              </div>
            ) : visibleEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed app-border py-8 text-center text-xs app-text-muted">
                <CheckCircle2 className="size-6 text-emerald-500" aria-hidden="true" />
                <p className="font-bold app-text-main">{t("Không có sự kiện nào đang chờ duyệt")}</p>
                <p>{t("Tất cả yêu cầu đăng tải và cập nhật sự kiện đã được xử lý.")}</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {visibleEvents.map((ev) => {
                  const isUpdate = String(ev.eventApprovalStatus).toUpperCase() === "UPDATE_PENDING";
                  const organizerText = ev.organizerName?.trim() || t("Ban tổ chức");
                  const categoryText = ev.categoryName?.trim();
                  const subtitle = categoryText
                    ? `${organizerText} · ${categoryText}`
                    : organizerText;

                  return (
                    <li key={ev.id} data-testid="moderation-event-item" className="admin-dashboard-queue-row">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Thumbnail
                          src={ev.posterImage || ev.bannerUrl}
                          fallbackIcon="event"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate text-xs font-extrabold app-text-main sm:text-[13px]">
                            {ev.hasRealTitle ? ev.title : t("Sự kiện chưa đặt tên")}
                          </p>
                          <p className="truncate text-[11px] app-text-muted">{subtitle}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                isUpdate
                                  ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300"
                                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300"
                              }`}
                            >
                              {isUpdate ? t("Cập nhật") : t("Chờ duyệt mới")}
                            </span>
                            <RiskBadge
                              assessment={riskMap[String(ev.id)]}
                              label={eventRiskFallbackLabel}
                              showScore
                              compact
                            />
                          </div>
                        </div>
                      </div>

                      <Link
                        to={PATHS.ADMIN_EVENT_APPROVAL_DETAIL(ev.id)}
                        aria-label={t("Xem chi tiết kiểm duyệt: {{title}}", {
                          title: ev.hasRealTitle ? ev.title : ev.id,
                        })}
                        title={t("Xem chi tiết")}
                        className="blog-management-icon shrink-0 text-slate-600 hover:text-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Nội dung Tab Bài viết */}
        {activeTab === "blog" && (
          <div key={activeTab} className="admin-tab-panel-transition">
            {postsState === "loading" && visiblePosts.length === 0 ? (
              <div role="status" aria-busy="true" className="space-y-2.5 pt-1">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-18 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60"
                  />
                ))}
              </div>
            ) : postsState === "error" ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs dark:border-rose-800/70 dark:bg-rose-950/40"
              >
                <span className="font-semibold text-rose-700 dark:text-rose-300">
                  {t("Không thể tải danh sách bài viết chờ duyệt.")}
                </span>
                <button
                  type="button"
                  onClick={onRetryPosts}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:text-rose-300"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>{t("Thử lại")}</span>
                </button>
              </div>
            ) : visiblePosts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed app-border py-8 text-center text-xs app-text-muted">
                <CheckCircle2 className="size-6 text-emerald-500" aria-hidden="true" />
                <p className="font-bold app-text-main">{t("Không có bài viết nào đang chờ kiểm duyệt")}</p>
                <p>{t("Tất cả yêu cầu kiểm duyệt từ Ban tổ chức đã được xử lý.")}</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {visiblePosts.map((post) => {
                  const coverUrl = post.coverMediaId ? blogCoverUrls[post.coverMediaId] : undefined;
                  const isEdit = post.requestType === "EDIT";
                  return (
                    <li key={post.revisionId} data-testid="moderation-blog-item" className="admin-dashboard-queue-row">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Thumbnail src={coverUrl} fallbackIcon="blog" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate text-xs font-extrabold app-text-main sm:text-[13px]">
                            {post.title}
                          </p>
                          <p className="truncate text-[11px] app-text-muted">
                            {post.organizerName?.trim() || t("Ban tổ chức")}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                isEdit
                                  ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300"
                                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300"
                              }`}
                            >
                              {isEdit ? t("Cập nhật") : t("Bài viết mới")}
                            </span>
                            <BlogRiskCell risk={post.risk} />
                          </div>
                        </div>
                      </div>

                      <Link
                        to={PATHS.ADMIN_BLOG_MODERATION_DETAIL(post.revisionId)}
                        aria-label={t("Xem chi tiết kiểm duyệt: {{title}}", { title: post.title })}
                        title={t("Xem chi tiết")}
                        className="blog-management-icon shrink-0 text-slate-600 hover:text-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
