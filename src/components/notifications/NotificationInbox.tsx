import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiAlertCircle, FiArrowLeft, FiCalendar, FiCheck, FiChevronDown, FiCornerUpLeft, FiExternalLink, FiFileText, FiInbox, FiLayers, FiMessageSquare, FiRotateCcw, FiSearch, FiStar, FiTag, FiUser, FiUsers, FiX } from "react-icons/fi";

import { AdminPagination } from "@/components/admin/AdminPagination";
import { StarRating } from "@/components/interaction/StarRating";
import type { ServerNotificationPagination } from "@/hooks/useServerNotificationPage";
import { PATHS } from "@/routes/paths";
import type { NotificationInboxCategory, NotificationItem } from "@/types";
import { notificationCopy } from "@/utils/notificationCopy";
import { parseNotificationVariables, type NotificationRole } from "@/utils/notificationTarget";
import type { NotificationTargetResolution } from "@/utils/notificationTargetResolver";
import { notificationPriorities } from "./notificationPriority";
import { NotificationActionMenu } from "./NotificationActionMenu";
import { InternalBadge, PromotionBadge, SourceGlyph } from "./NotificationBadges";
import {
  inboxCategoryMeta,
  isImportant,
  isInternalNotification,
  isOrganizer,
  isUnread,
  itemVisual,
  moderationReasonOf,
  organizerDisplayName,
  resolveInboxCategory,
  sourceText,
} from "./notificationMeta";
import { relativeTime, useLabel } from "./useLabel";

export interface NotificationActions {
  onMarkAsRead?: (id: string) => Promise<unknown> | void;
  onMarkAsUnread?: (id: string) => Promise<unknown> | void;
  onDelete?: (id: string) => Promise<boolean | undefined>;
  pendingIds?: ReadonlySet<string>;
  markingAll?: boolean;
}

/** Props của hộp thư thông báo: danh sách, trạng thái tải/lỗi, các callback, chế độ gọn, phân trang máy chủ và kiểm tra đích đến. */
export interface NotificationInboxProps extends NotificationActions {
  notifications: NotificationItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onNotificationClick: (item: NotificationItem) => void;
  onMarkAllAsRead: () => Promise<void> | void;
  compact?: boolean;
  getTarget?: (item: NotificationItem) => string | null;
  organizers?: Array<{ id: string; name: string }>;
  serverPagination?: ServerNotificationPagination;
  resolveTarget?: (item: NotificationItem) => Promise<NotificationTargetResolution>;
  role?: NotificationRole;
  pageSize?: number;
  importantCount?: number;
}

/** Bộ lọc: tất cả, chưa đọc, quan trọng (gồm Quan trọng và Khẩn cấp). */
type Filter = "all" | "unread" | "important";
type CategoryFilter = NotificationInboxCategory | "ALL";

const INBOX_CATEGORIES: readonly NotificationInboxCategory[] = ["SYSTEM", "EVENT", "BLOG", "INTERACTION", "FINANCE"];

const validDate = (item: NotificationItem) => {
  if (!item.createdAt) return null;
  const date = new Date(item.createdAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

function isToday(item: NotificationItem) {
  const date = validDate(item);
  const now = new Date();
  return !!date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

function isMobileViewport() {
  return window.matchMedia?.("(max-width: 1023px)").matches ?? false;
}

/** Loại thông báo được xem ngay trong hộp, không điều hướng đi nơi khác. */
const inlineTypes = new Set(["SYSTEM_ANNOUNCEMENT", "ORGANIZER_ANNOUNCEMENT"]);

/**
 * Hộp thư thông báo. Chế độ `compact` dựng danh sách gọn (nhóm Hôm nay/Trước đó) cho bảng chuông; chế độ đầy đủ là
 * hai khung danh sách/chi tiết với bộ lọc trạng thái, danh mục, BTC, tìm kiếm và phân trang máy chủ.
 */
export function NotificationInbox({
  notifications,
  loading = false,
  error = null,
  onRetry,
  onNotificationClick,
  onMarkAllAsRead,
  onMarkAsRead,
  onMarkAsUnread,
  onDelete,
  pendingIds,
  markingAll = false,
  compact = false,
  getTarget,
  organizers,
  serverPagination,
  resolveTarget,
  role = "customer",
  pageSize = 6,
  importantCount,
}: NotificationInboxProps) {
  const { label, locale } = useLabel();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [organizerFilter, setOrganizerFilter] = useState("");
  const [query, setQuery] = useState("");
  const [localPage, setLocalPage] = useState(0);
  const [compactSelectedId, setCompactSelectedId] = useState<string | null>(null);
  const [resolvedTargetState, setResolvedTargetState] = useState<{
    id: string;
    result: NotificationTargetResolution;
  } | null>(null);

  const detailRef = useRef<HTMLElement>(null);
  const latestSearchParams = useRef(searchParams);
  const mounted = useRef(false);
  const selectedId = searchParams.get("notificationId");
  const selected = notifications.find((item) => item.id === selectedId) ?? null;
  const compactSelected = notifications.find((item) => item.id === compactSelectedId);

  const localUnreadCount = notifications.filter(isUnread).length;
  const unreadCount = serverPagination?.unreadCount ?? localUnreadCount;
  const canMarkAll = !markingAll && !pendingIds?.size && unreadCount > 0;

  useEffect(() => { latestSearchParams.current = searchParams; }, [searchParams]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!selectedId || !isMobileViewport()) return;
    requestAnimationFrame(() => detailRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }));
  }, [selectedId]);

  useEffect(() => {
    if (compact || !selected || !resolveTarget) return;
    let cancelled = false;
    const itemId = selected.id;
    resolveTarget(selected)
      .then((result) => {
        if (!cancelled) setResolvedTargetState({ id: itemId, result });
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = getTarget?.(selected) ?? null;
          setResolvedTargetState({
            id: itemId,
            result: fallback ? { status: "ok", url: fallback } : { status: "none" },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [compact, selected, resolveTarget, getTarget]);

  const emitServerQuery = (
    next: Partial<{ status: Filter; category: CategoryFilter; organizerId: string; q: string; page: number }>,
  ) => {
    if (!serverPagination) {
      setLocalPage(next.page ?? 0);
      return;
    }
    serverPagination.onQueryChange({
      status: next.status ?? filter,
      category: next.category ?? categoryFilter,
      organizerId: next.organizerId ?? organizerFilter,
      q: next.q ?? query,
      page: next.page ?? 0,
    });
  };

  const handleStatusChange = (nextStatus: Filter) => {
    setFilter(nextStatus);
    emitServerQuery({ status: nextStatus, page: 0 });
  };

  const handleCategoryChange = (nextCategory: CategoryFilter) => {
    setCategoryFilter(nextCategory);
    emitServerQuery({ category: nextCategory, page: 0 });
  };

  const handleOrganizerChange = (nextOrgId: string) => {
    setOrganizerFilter(nextOrgId);
    emitServerQuery({ organizerId: nextOrgId, page: 0 });
  };

  const handleQueryInput = (nextQ: string) => {
    setQuery(nextQ);
    emitServerQuery({ q: nextQ, page: 0 });
  };

  const handleResetFilters = () => {
    setFilter("all");
    setCategoryFilter("ALL");
    setOrganizerFilter("");
    setQuery("");
    emitServerQuery({ status: "all", category: "ALL", organizerId: "", q: "", page: 0 });
  };

  const visible = useMemo(() => {
    if (!compact && serverPagination) {
      return notifications;
    }
    return notifications.filter((item) => {
      if (filter === "unread" && !isUnread(item)) return false;
      if (filter === "important" && !isImportant(item)) return false;
      if (!compact && categoryFilter !== "ALL" && resolveInboxCategory(item) !== categoryFilter) return false;
      if (!compact && organizerFilter && item.organizerId !== organizerFilter) return false;
      const needle = query.trim().toLowerCase();
      if (!compact && needle) {
        const orgName = organizerDisplayName(item) ?? "";
        const { title, message } = notificationCopy(item, locale);
        return `${title} ${message} ${item.title} ${item.message} ${item.eventTitle ?? ""} ${orgName}`.toLowerCase().includes(needle);
      }
      return true;
    });
  }, [notifications, filter, categoryFilter, organizerFilter, query, compact, serverPagination, locale]);

  const canDelete = (item: NotificationItem) => Boolean(onDelete) && item.userId !== "ADMIN" && !item.id.startsWith("notif-");

  const select = (item: NotificationItem) => {
    if (isUnread(item) && !markingAll && !pendingIds?.has(item.id)) {
      void onMarkAsRead?.(item.id);
    }
    if (compact && inlineTypes.has(item.type)) {
      setCompactSelectedId(item.id);
      return;
    }
    if (!compact) {
      const params = new URLSearchParams(searchParams);
      params.set("notificationId", item.id);
      setSearchParams(params);
    }
    onNotificationClick(item);
  };

  const deleteItem = async (id: string) => {
    const deleted = await onDelete?.(id);
    if (deleted && mounted.current && compactSelectedId === id) setCompactSelectedId(null);
    if (!deleted || !mounted.current || latestSearchParams.current.get("notificationId") !== id) return;
    const params = new URLSearchParams(latestSearchParams.current);
    params.delete("notificationId");
    setSearchParams(params, { replace: true });
  };

  const priorityBadge = (item: NotificationItem) => {
    const value = item.priority ?? "NORMAL";
    if (value === "NORMAL") return null;
    const priority = notificationPriorities[value];
    return <span className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-semibold ${priority.tone}`}>{label(priority.label, { NORMAL: "Normal", IMPORTANT: "Important", URGENT: "Urgent" }[value])}</span>;
  };

  const groupedBadge = (item: NotificationItem) => {
    const count = item.aggregatedCount ?? 1;
    if (count <= 1) return null;
    return (
      <span
        data-notification-group-count=""
        className="inline-flex items-center rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
        title={label(`${count} hoạt động được gộp`, `${count} grouped updates`)}
      >
        ×{count}
      </span>
    );
  };

  const categoryBadge = (item: NotificationItem) => {
    const category = resolveInboxCategory(item);
    const meta = inboxCategoryMeta[category];
    return (
      <span className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.tone}`}>
        {label(...meta.label)}
      </span>
    );
  };

  const organizerBadge = (item: NotificationItem) => {
    const name = organizerDisplayName(item);
    if (!name) return null;
    return (
      <span className="inline-flex max-w-44 items-center gap-1 truncate rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-zinc-700/60 dark:text-zinc-200">
        <FiUsers className="size-2.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{name}</span>
      </span>
    );
  };

  const hasContextBadges = (item: NotificationItem) =>
    item.priority === "IMPORTANT" || item.priority === "URGENT" || isInternalNotification(item)
    || (isOrganizer(item) && item.category === "PROMOTION")
    || (item.aggregatedCount ?? 1) > 1
    || Boolean(organizerDisplayName(item));

  const menuFor = (item: NotificationItem) => (
    <NotificationActionMenu
      title={notificationCopy(item, locale).title}
      disabled={markingAll || pendingIds?.has(item.id)}
      onMarkRead={isUnread(item) && onMarkAsRead ? () => void onMarkAsRead(item.id) : undefined}
      onMarkUnread={!isUnread(item) && onMarkAsUnread ? () => void onMarkAsUnread(item.id) : undefined}
      onDelete={canDelete(item) ? () => void deleteItem(item.id) : undefined}
    />
  );

  const row = (item: NotificationItem) => {
    const { Icon, tone } = itemVisual(item);
    const { title, message } = notificationCopy(item, locale);
    const date = validDate(item);
    const unread = isUnread(item);
    const isSelected = !compact && selectedId === item.id;
    return (
      <div
        key={item.id}
        role="group"
        aria-label={title}
        data-notification-row={isSelected || unread ? "highlighted" : ""}
        data-unread={unread || undefined}
        className={`flex min-w-0 items-start gap-1 ${compact
          ? `rounded-xl px-2 py-1 ${unread ? "bg-blue-50 dark:bg-blue-500/10" : ""}`
          : `border-b app-border px-2 last:border-b-0 sm:px-3 ${isSelected ? "rounded-xl bg-blue-50 dark:bg-blue-500/15" : "hover:bg-blue-50/45 dark:hover:bg-blue-500/5"}`}`}
      >
        <button
          type="button"
          className={`flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-lg text-left transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 ${compact ? "p-2 hover:bg-slate-100/70 dark:hover:bg-slate-800/50" : "py-2.5 pr-1"}`}
          onClick={() => select(item)}
          aria-current={isSelected ? "true" : undefined}
        >
          <span data-notification-icon="" className={`mt-0.5 grid shrink-0 place-items-center ${compact ? "size-9 rounded-full" : "size-10 rounded-xl"} ${tone}`} aria-hidden="true"><Icon className={compact ? "size-4" : "size-[19px]"} /></span>
          {!compact && (
            <span className="mt-2.5 grid size-2.5 shrink-0 place-items-center">
              {unread && <span data-notification-unread-dot="" className="size-2 rounded-full bg-blue-600 dark:bg-blue-400" role="img" aria-label={label("Chưa đọc", "Unread")} />}
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            {compact && <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 dark:text-blue-200"><SourceGlyph item={item} /><span className="truncate">{sourceText(item, label)}</span></span>}
            <span data-notification-title="" className={`wrap-anywhere leading-tight app-text-main ${compact ? "text-[13px]" : "text-sm"} ${unread || isSelected ? "font-bold" : "font-semibold"}`}>{title}</span>
            <span data-notification-description="" className={`line-clamp-2 leading-snug app-text-muted ${compact ? "text-[12px]" : "text-[13px]"}`}>{message}</span>
            {(compact ? hasContextBadges(item) : true) && (
              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                {groupedBadge(item)}
                {!compact && categoryBadge(item)}
                {priorityBadge(item)}
                <InternalBadge item={item} label={label} />
                <PromotionBadge item={item} label={label} />
                {!compact && organizerBadge(item)}
              </span>
            )}
          </span>
        </button>
        <div className={`flex shrink-0 flex-col items-end gap-0.5 ${compact ? "pt-2" : "pt-3"}`}>
          <span className="flex items-center gap-2">
            {compact && unread && <span data-notification-unread-dot="" className="size-2 rounded-full bg-blue-500" role="img" aria-label={label("Chưa đọc", "Unread")} />}
            {date && <time className="text-[11px] app-text-muted whitespace-nowrap" dateTime={date.toISOString()} title={date.toLocaleString(locale)}>{relativeTime(date, locale)}</time>}
          </span>
          {menuFor(item)}
        </div>
      </div>
    );
  };

  const inboxImportantCount = importantCount ?? (serverPagination ? 0 : notifications.filter(isImportant).length);
  const filters = (
    <div data-notification-tabs="" className={`flex gap-1 ${compact ? "" : "overflow-x-auto border-b app-border"}`} role="group" aria-label={label("Lọc theo trạng thái", "Filter by status")}>
      {(["all", "unread", "important"] as const).map((value) => {
        const text = value === "all" ? label("Tất cả", "All")
          : value === "unread" ? `${label("Chưa đọc", "Unread")}${unreadCount ? ` (${unreadCount})` : ""}`
            : `${label("Quan trọng", "Important")}${!compact && inboxImportantCount ? ` (${inboxImportantCount})` : ""}`;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => handleStatusChange(value)}
            className={`min-h-11 sm:min-h-10 shrink-0 border-b-2 px-3 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 ${filter === value ? "border-brand-primary app-text-brand" : "border-transparent app-text-muted hover:app-text-main"}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );

  const markAll = (
    <button data-notification-mark-all="" type="button" className="inline-flex min-h-11 sm:min-h-9 items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400" onClick={() => void onMarkAllAsRead()} disabled={!canMarkAll}>
      <FiCheck aria-hidden="true" />{compact ? label("Đọc tất cả", "Mark all read") : label("Đánh dấu tất cả đã đọc", "Mark all as read")}
    </button>
  );

  const hasActiveFilters = filter !== "all" || categoryFilter !== "ALL" || Boolean(organizerFilter) || Boolean(query.trim());

  const emptyText = notifications.length === 0 && !hasActiveFilters
    ? label("Bạn đã xem hết thông báo.", "You're all caught up.")
    : filter === "unread" && categoryFilter === "ALL" && !query.trim() && !organizerFilter
      ? label("Không có thông báo chưa đọc.", "No unread notifications.")
      : filter === "important" && categoryFilter === "ALL" && !query.trim() && !organizerFilter
        ? label("Không có thông báo quan trọng.", "No important notifications.")
        : label("Không tìm thấy thông báo phù hợp.", "No notifications match your filters.");

  const body = loading ? <p className="p-6 text-center text-[13px] app-text-muted" role="status">{label("Đang tải thông báo…", "Loading notifications…")}</p>
    : error ? <div className="flex flex-col items-center gap-2 p-6 text-center" role="alert"><p className="text-[13px] text-rose-500">{error}</p>{onRetry && <button type="button" className="min-h-11 rounded-md bg-rose-50 px-3 py-1.5 text-[13px] font-medium text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-400" onClick={onRetry}>{label("Thử lại", "Try again")}</button>}</div>
      : visible.length === 0 ? <p className="p-6 text-center text-[13px] app-text-muted">{emptyText}</p>
        : null;

  if (compact) {
    const copy = compactSelected ? notificationCopy(compactSelected, locale) : null;
    const today = visible.filter(isToday);
    const earlier = visible.filter((item) => !isToday(item));
    const heading = (text: string) => <h3 data-notification-group="" className="sticky top-0 z-10 mt-1 rounded-lg bg-slate-100 px-3 py-1.5 text-[12px] font-bold app-text-main dark:bg-slate-800">{text}</h3>;
    return (
      <section data-notification-inbox="" className="flex w-full flex-1 flex-col overflow-hidden app-bg-card" aria-label={label("Thông báo", "Notifications")}>
        <div data-notification-toolbar="" className="flex items-center justify-between gap-2 border-b app-border px-3">
          {filters}
          {markAll}
        </div>
        <div data-notification-scroll="" className="max-h-[50vh] min-h-[150px] flex-1 overflow-y-auto px-1 pb-2" data-menu-boundary>
          {compactSelected && copy ? (
            <article key={compactSelected.id} className="notification-enter space-y-2 p-3" aria-label={label("Chi tiết thông báo", "Notification details")}>
              <button type="button" className="min-h-9 text-xs font-semibold app-text-brand" onClick={() => setCompactSelectedId(null)}>&larr; {label("Quay lại", "Back")}</button>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 dark:text-blue-200"><SourceGlyph item={compactSelected} />{sourceText(compactSelected, label)}</p>
              <h3 className="wrap-anywhere text-sm font-bold app-text-main">{copy.title}</h3>
              <div className="flex flex-wrap gap-1.5">{groupedBadge(compactSelected)}{priorityBadge(compactSelected)}<InternalBadge item={compactSelected} label={label} /><PromotionBadge item={compactSelected} label={label} /></div>
              <p className="whitespace-pre-wrap wrap-anywhere text-sm app-text-main">{copy.message}</p>
            </article>
          ) : body ?? <div className="flex flex-col">
            {today.length > 0 && <>{heading(label("Hôm nay", "Today"))}{today.map(row)}</>}
            {earlier.length > 0 && <>{heading(label("Trước đó", "Earlier"))}{earlier.map(row)}</>}
          </div>}
        </div>
      </section>
    );
  }

  const selectedVisual = selected ? itemVisual(selected) : null;
  const selectedCopy = selected ? notificationCopy(selected, locale) : null;
  const selectedDate = selected ? validDate(selected) : null;
  const selectedReason = selected ? moderationReasonOf(selected) : null;
  const syncTarget = selected ? getTarget?.(selected) ?? null : null;
  const checkingTarget = Boolean(selected && resolveTarget && syncTarget && resolvedTargetState?.id !== selected.id);
  const activeResolution: NotificationTargetResolution = !selected
    ? { status: "none" }
    : resolveTarget && resolvedTargetState?.id === selected.id
      ? resolvedTargetState.result
      : syncTarget && !resolveTarget
        ? { status: "ok", url: syncTarget }
        : { status: "none" };
  const detail = activeResolution.status === "ok" ? activeResolution.detail : undefined;
  const metadata = selected ? parseNotificationVariables(selected) : {};
  const textField = (key: string) => typeof metadata[key] === "string" ? metadata[key].trim() : "";
  const eventTitle = detail?.eventTitle || selected?.eventTitle || textField("eventTitle");
  const actorName = detail?.actorName || textField("actorName");
  const postTitle = textField("postTitle");
  const categoryName = detail?.categoryName || textField("categoryName");
  const isReview = Boolean(selected?.type.startsWith("REVIEW_"));
  const rawRating = detail?.rating ?? Number(metadata.rating);
  const rating = isReview && rawRating >= 1 && rawRating <= 5 ? rawRating : null;
  const publishedAt = detail?.publishedAt || textField("publishedAt");
  const publishedDate = publishedAt ? new Date(publishedAt) : null;
  const isBlogPost = Boolean(selected && resolveInboxCategory(selected) === "BLOG" && !selected.type.startsWith("BLOG_COMMENT_"));
  const targetUrl = activeResolution.status === "ok" ? activeResolution.url : null;
  const replyTarget = role === "organizer" && selected?.type === "REVIEW_CREATED" && targetUrl?.startsWith("/organizer/")
    ? new URL(targetUrl, "http://haloticket.local") : null;
  replyTarget?.searchParams.set("reply", "1");
  const replyUrl = replyTarget ? `${replyTarget.pathname}${replyTarget.search}${replyTarget.hash}` : null;
  const detailRows = [
    { text: label("Sự kiện", "Event"), Icon: FiCalendar, value: eventTitle },
    { text: label("Bài viết", "Blog post"), Icon: FiFileText, value: postTitle },
    { text: isReview ? label("Người đánh giá", "Reviewer") : isBlogPost ? label("Tác giả", "Author") : label("Người thực hiện", "Author"),
      Icon: FiUser, value: actorName },
    { text: label("Danh mục", "Category"), Icon: FiTag, value: categoryName },
    { text: label("Thời gian đăng", "Published at"), Icon: FiCalendar,
      value: publishedDate && !Number.isNaN(publishedDate.getTime()) ? <time dateTime={publishedDate.toISOString()}>{publishedDate.toLocaleString(locale)}</time> : null },
    { text: label("Đánh giá", "Rating"), Icon: FiStar, value: rating !== null
      ? <span className="inline-flex flex-wrap items-center gap-2"><StarRating value={rating} size="sm" />{rating.toFixed(1)}</span> : null },
  ].filter(({ value }) => Boolean(value));

  const clearSelection = () => {
    const params = new URLSearchParams(searchParams);
    params.delete("notificationId");
    setSearchParams(params);
  };

  const totalCountLabel = serverPagination ? serverPagination.total : visible.length;
  const pageCount = serverPagination?.totalPages ?? Math.ceil(totalCountLabel / pageSize);
  const page = serverPagination?.page ?? Math.min(localPage, Math.max(0, pageCount - 1));
  const rows = serverPagination ? visible : visible.slice(page * pageSize, (page + 1) * pageSize);
  const showOrganizerFilter = role === "organizer" || Boolean(organizers?.length);
  const showDetailOnMobile = Boolean(selected || (selectedId && !loading));
  const selectClass = "min-h-10 w-full appearance-none truncate rounded-lg border app-border app-bg-card pl-9 pr-8 text-[13px] font-medium app-text-main shadow-xs focus-visible:outline-2 focus-visible:outline-brand-primary";
  const categorySelect = (
    <label className="relative block min-w-0">
      <FiLayers className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
      <select
        aria-label={label("Danh mục thông báo", "Notification category")}
        value={categoryFilter}
        onChange={(event) => handleCategoryChange(event.target.value as CategoryFilter)}
        className={selectClass}
      >
        <option value="ALL">{label("Tất cả phân loại", "All categories")}</option>
        {INBOX_CATEGORIES.map((category) => <option key={category} value={category}>{label(...inboxCategoryMeta[category].label)}</option>)}
      </select>
      <FiChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
    </label>
  );
  const search = (
    <label className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border app-border bg-slate-100/70 px-3 py-1.5 text-[13px] focus-within:ring-2 focus-within:ring-blue-500/30 dark:bg-black/20">
      <FiSearch className="size-4 shrink-0 app-text-muted" aria-hidden="true" />
      <span className="sr-only">{label("Tìm thông báo", "Search notifications")}</span>
      <input
        className="min-w-0 flex-1 border-none bg-transparent outline-none app-text-main placeholder-slate-400"
        value={query}
        onChange={(event) => handleQueryInput(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") emitServerQuery({ q: query, page: 0 }); }}
        placeholder={label("Tìm kiếm nội dung thông báo...", "Search notifications...")}
      />
      {query && (
        <button type="button" onClick={() => handleQueryInput("")}
          aria-label={label("Xóa từ khóa", "Clear search")}
          className="grid size-7 shrink-0 place-items-center rounded-md app-text-muted hover:app-text-main">
          <FiX className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </label>
  );

  return (
    <section className="grid min-h-96 gap-4 lg:grid-cols-[minmax(0,12fr)_minmax(0,13fr)]" aria-label={label("Hộp thư thông báo", "Notification inbox")}>
      <div className={`${showDetailOnMobile ? "hidden lg:flex" : "flex"} min-w-0 flex-col overflow-hidden rounded-xl border app-border app-bg-card shadow-sm`}>
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b app-border px-4 py-1">
          <h2 className="text-base font-extrabold tracking-tight app-text-main">
            {filter === "unread" ? label("Chưa đọc", "Unread") : filter === "important" ? label("Quan trọng", "Important") : label("Tất cả", "All")} ({totalCountLabel})
          </h2>
          {markAll}
        </header>
        <div className="flex flex-col gap-2.5 border-b app-border px-3 pb-3">
          {filters}
          {showOrganizerFilter ? (
            <>
              {search}
              <div className="grid grid-cols-2 gap-2">
                {categorySelect}
                <label className="relative block min-w-0">
                  <FiUsers className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
                  <select value={organizerFilter} onChange={(event) => handleOrganizerChange(event.target.value)}
                    aria-label={label("Ban tổ chức", "Organizer")} className={selectClass}>
                    <option value="">{label("Ban tổ chức: Tất cả", "All organizers")}</option>
                    {organizers?.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
                  </select>
                  <FiChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 app-text-muted" aria-hidden="true" />
                </label>
              </div>
            </>
          ) : (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,36%)]">
              {search}
              {categorySelect}
            </div>
          )}
          {hasActiveFilters && (
            <button type="button" onClick={handleResetFilters}
              className="inline-flex min-h-7 items-center gap-1.5 self-end rounded-md px-1.5 text-xs font-semibold app-text-brand hover:underline">
              <FiRotateCcw className="size-3.5" aria-hidden="true" />
              {label("Đặt lại", "Reset")}
            </button>
          )}
        </div>
        <div className="min-h-40 flex-1 px-1.5 py-0.5 sm:px-2" aria-live="polite" data-menu-boundary>
          {body ?? rows.map(row)}
        </div>
        <AdminPagination currentPage={page + 1} pageSize={pageSize} totalPages={pageCount}
          totalItems={totalCountLabel} loading={loading} itemLabel={label("thông báo", "notifications")}
          onPageChange={(nextPage) => emitServerQuery({ page: nextPage - 1 })} />
      </div>
      <article
        key={selected?.id}
        ref={detailRef}
        className={`${showDetailOnMobile ? "block" : "hidden lg:block"} min-w-0 rounded-xl border app-border app-bg-card p-4 shadow-sm sm:p-5 xl:p-6`}
        aria-label={label("Chi tiết thông báo", "Notification details")}
        aria-live="polite"
      >
        {selected && selectedVisual && selectedCopy ? (
          <>
            <button
              type="button"
              className="mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold app-text-brand hover:bg-slate-100 dark:hover:bg-slate-800/60 lg:hidden"
              onClick={clearSelection}
            >
              <FiArrowLeft className="size-4" aria-hidden="true" />
              <span>{label("Quay lại danh sách", "Back to list")}</span>
            </button>
            <div className="flex items-start gap-3.5 border-b app-border pb-5 sm:gap-4">
              <span className={`grid size-12 shrink-0 place-items-center rounded-full sm:size-14 ${selectedVisual.tone}`} aria-hidden="true"><selectedVisual.Icon className="size-6" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="wrap-anywhere text-lg font-extrabold leading-tight tracking-tight app-text-main sm:text-xl xl:text-2xl">{selectedCopy.title}</h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] app-text-muted">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-0.5 font-bold text-blue-800 dark:bg-blue-500/10 dark:text-blue-200">
                    <SourceGlyph item={selected} />{(role === "organizer" && organizerDisplayName(selected)) || sourceText(selected, label)}
                  </span>
                  {groupedBadge(selected)}
                  {priorityBadge(selected)}
                  <InternalBadge item={selected} label={label} />
                  <PromotionBadge item={selected} label={label} />
                  {selectedDate && <time dateTime={selectedDate.toISOString()}>{selectedDate.toLocaleString(locale)}</time>}
                </div>
              </div>
              {menuFor(selected)}
            </div>
            <p className="mt-4 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed app-text-main">{selectedCopy.message}</p>
            {(detailRows.length > 0 || detail?.reviewContent) && (
              <dl className="mt-4 overflow-hidden rounded-xl border app-border bg-slate-50/80 px-3 text-[13px] dark:bg-white/3 sm:px-4">
                {detailRows.map(({ text, Icon, value }) => (
                  <div key={text} className="grid grid-cols-[minmax(6.75rem,38%)_minmax(0,1fr)] items-start gap-2 border-b app-border py-3 last:border-b-0">
                    <dt className="flex items-center gap-2 font-semibold app-text-main">
                      <Icon className="size-4 shrink-0 app-text-muted" aria-hidden="true" />{text}
                    </dt>
                    <dd className="m-0 wrap-anywhere app-text-main">{value}</dd>
                  </div>
                ))}
                {detail?.reviewContent && (
                  <div className="py-3">
                    <dt className="flex items-center gap-2 font-semibold app-text-main">
                      <FiMessageSquare className="size-4 shrink-0 app-text-muted" aria-hidden="true" />
                      {label("Nội dung đánh giá", "Review content")}
                    </dt>
                    <dd className="mt-1 ml-6 whitespace-pre-wrap wrap-anywhere app-text-main">{detail.reviewContent}</dd>
                  </div>
                )}
              </dl>
            )}
            {selectedReason && (
              <div
                data-notification-moderation-reason=""
                className="mt-4 rounded-xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200"
              >
                <p className="font-bold">
                  {selectedReason.kind === "reason"
                    ? label("Lý do kiểm duyệt", "Moderation reason")
                    : label("Ghi chú xử lý", "Resolution note")}
                </p>
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{selectedReason.text}</p>
              </div>
            )}
            {checkingTarget && (
              <p role="status" className="mt-5 text-[13px] app-text-muted">{label("Đang kiểm tra nội dung…", "Checking related item…")}</p>
            )}
            {targetUrl && (
              <div className="mt-5 flex flex-wrap gap-2.5 border-t app-border pt-4">
                <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700" to={replyUrl ?? targetUrl}>
                  {replyUrl ? <FiCornerUpLeft className="size-4 shrink-0" aria-hidden="true" /> : <FiExternalLink className="size-4 shrink-0" aria-hidden="true" />}
                  {replyUrl ? label("Phản hồi đánh giá", "Reply to review") : targetUrl.startsWith("/blog/") && isBlogPost
                    ? label("Xem bài viết", "View blog post")
                    : label("Mở nội dung liên quan", "Open related item")}
                </Link>
                {replyUrl && (
                  <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg border app-border px-4 py-2 text-[13px] font-semibold app-text-main shadow-xs hover:app-text-brand" to={targetUrl}>
                    <FiExternalLink className="size-4 shrink-0" aria-hidden="true" />
                    {label("Xem chi tiết đánh giá", "View review")}
                  </Link>
                )}
                {role === "admin" && isBlogPost && targetUrl.startsWith("/blog/") && (
                  <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg border app-border px-4 py-2 text-[13px] font-semibold app-text-main shadow-xs hover:app-text-brand" to={PATHS.ADMIN_BLOG_POSTS}>
                    <FiLayers className="size-4 shrink-0" aria-hidden="true" />
                    {label("Quản lý Blog", "Manage Blog")}
                  </Link>
                )}
              </div>
            )}
            {activeResolution.status === "unavailable" && (
              <div
                role="status"
                data-notification-unavailable=""
                className="mt-6 flex items-start gap-2.5 rounded-xl border app-border bg-slate-100/80 px-4 py-3 text-[13px] app-text-muted dark:bg-zinc-800/70"
              >
                <FiAlertCircle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span>{activeResolution.reason}</span>
              </div>
            )}
          </>
        ) : selectedId && !loading ? (
          <div className="space-y-3">
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold app-text-brand hover:bg-slate-100 dark:hover:bg-slate-800/60 lg:hidden"
              onClick={clearSelection}
            >
              <FiArrowLeft className="size-4" aria-hidden="true" />
              <span>{label("Quay lại danh sách", "Back to list")}</span>
            </button>
            <p className="text-[13px] app-text-muted">{label("Thông báo này không còn khả dụng.", "This notification is no longer available.")}</p>
          </div>
        ) : (
          <div className="hidden h-full min-h-48 flex-col items-center justify-center gap-2 text-center app-text-muted lg:flex">
            <FiInbox className="size-8" aria-hidden="true" />
            <p className="text-[13px]">{label("Chọn một thông báo để xem chi tiết.", "Select a notification to view its details.")}</p>
          </div>
        )}
      </article>
    </section>
  );
}

export default NotificationInbox;
