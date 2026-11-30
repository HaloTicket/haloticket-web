import { useCallback, useEffect, useRef, useState } from "react";
import type { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { notificationApi } from "@/services/notificationApi";
import { formatNotification, type RawNotification } from "@/utils/notificationFormat";
import type {
  NotificationChannel,
  NotificationInboxCategory,
  NotificationItem,
  NotificationStatusFilter,
} from "@/types";

export type NotificationFilterStatus = "all" | "unread" | "important";

export interface NotificationInboxQuery {
  status: NotificationFilterStatus;
  category: NotificationInboxCategory | "ALL";
  organizerId: string;
  q: string;
  page: number;
}

export interface ServerNotificationPagination {
  page: number;
  totalPages: number;
  total: number;
  countsByCategory?: Partial<Record<NotificationInboxCategory, number>>;
  unreadCount?: number;
  onQueryChange: (next: NotificationInboxQuery) => void;
}

interface PageState {
  items: NotificationItem[];
  page: number;
  totalPages: number;
  total: number;
  unreadCount: number;
  countsByCategory: Partial<Record<NotificationInboxCategory, number>>;
}

const STATUS_MAP: Record<NotificationFilterStatus, NotificationStatusFilter> = {
  all: "ALL",
  unread: "UNREAD",
  important: "IMPORTANT",
};

/**
 * Tải trang thông báo từ `/page` (hỗ trợ lọc trạng thái, danh mục, BTC, tìm kiếm debounced và phân trang),
 * đồng bộ với sự kiện STOMP/đọc/xóa và tự động dự phòng về `socketState.notifications` khi endpoint `/page` chưa sẵn sàng.
 */
export function useServerNotificationPage({
  userId,
  channel = "PUBLIC",
  includeAdmin = false,
  socketState,
  pageSize = 20,
}: {
  userId?: string;
  channel?: NotificationChannel;
  includeAdmin?: boolean;
  socketState: ReturnType<typeof useNotificationSocket>;
  pageSize?: number;
}) {
  const [query, setQuery] = useState<NotificationInboxQuery>({
    status: "all",
    category: "ALL",
    organizerId: "",
    q: "",
    page: 0,
  });
  const [debouncedQ, setDebouncedQ] = useState("");
  const [pageData, setPageData] = useState<PageState | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const hasPageApiRef = useRef(false);

  useEffect(() => {
    if (!query.q) {
      const immediate = setTimeout(() => setDebouncedQ(""), 0);
      return () => clearTimeout(immediate);
    }
    const timer = setTimeout(() => setDebouncedQ(query.q), 300);
    return () => clearTimeout(timer);
  }, [query.q]);

  const handleQueryChange = useCallback((next: NotificationInboxQuery) => {
    setQuery(next);
  }, []);

  useEffect(() => {
    if (!userId || typeof notificationApi.getUserNotificationsPage !== "function") {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (hasPageApiRef.current) setPageLoading(true);
    }, 0);

    notificationApi
      .getUserNotificationsPage(
        userId,
        {
          channel,
          status: STATUS_MAP[query.status],
          category: query.category === "ALL" ? "" : query.category,
          organizerId: query.organizerId,
          q: debouncedQ,
          page: query.page,
          size: pageSize,
          ...(includeAdmin ? { includeAdmin: true } : {}),
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        hasPageApiRef.current = true;
        const formatted = res.items.map((raw) => formatNotification(raw as RawNotification, userId));
        setPageData({
          items: formatted,
          page: res.page,
          totalPages: res.totalPages,
          total: res.total,
          unreadCount: res.unreadCount,
          countsByCategory: res.countsByCategory ?? {},
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        hasPageApiRef.current = false;
        setPageData(null);
      })
      .finally(() => {
        clearTimeout(timer);
        if (!controller.signal.aborted) setPageLoading(false);
      });

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [userId, channel, includeAdmin, query.status, query.category, query.organizerId, query.page, debouncedQ, pageSize, refreshNonce]);

  useEffect(() => {
    const onItemUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; readStatus?: boolean; item?: NotificationItem; source?: string }>).detail;
      if (!detail?.id) return;
      if (hasPageApiRef.current) {
        setPageData((prev) => {
          if (!prev) return prev;
          const existing = prev.items.find((it) => it.id === detail.id);
          const nextRead = Boolean(detail.readStatus);
          let nextUnread = prev.unreadCount;
          if (existing && Boolean(existing.readStatus) !== nextRead) {
            nextUnread = Math.max(0, nextUnread + (nextRead ? -1 : 1));
          } else if (!existing && detail.source === "stomp" && !nextRead) {
            nextUnread += 1;
          }
          const nextItems = existing
            ? prev.items.map((it) => (it.id === detail.id ? { ...it, ...(detail.item ?? {}), readStatus: nextRead } : it))
            : prev.items;
          return { ...prev, items: nextItems, unreadCount: nextUnread };
        });
        setRefreshNonce((n) => n + 1);
      }
    };

    const onItemDeleted = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id || !hasPageApiRef.current) return;
      setPageData((prev) => {
        if (!prev) return prev;
        const removed = prev.items.find((it) => it.id === id);
        return {
          ...prev,
          items: prev.items.filter((it) => it.id !== id),
          total: Math.max(0, prev.total - (removed ? 1 : 0)),
          unreadCount: removed && !removed.readStatus ? Math.max(0, prev.unreadCount - 1) : prev.unreadCount,
        };
      });
      setRefreshNonce((n) => n + 1);
    };

    const onReadAll = () => {
      if (!hasPageApiRef.current) return;
      setPageData((prev) => (prev ? {
        ...prev,
        items: prev.items.map((it) => ({ ...it, readStatus: true })),
        unreadCount: 0,
      } : prev));
      setRefreshNonce((n) => n + 1);
    };

    window.addEventListener("notification-inbox-item-updated", onItemUpdated);
    window.addEventListener("notification-inbox-item-deleted", onItemDeleted);
    window.addEventListener("notification-inbox-read-all", onReadAll);
    return () => {
      window.removeEventListener("notification-inbox-item-updated", onItemUpdated);
      window.removeEventListener("notification-inbox-item-deleted", onItemDeleted);
      window.removeEventListener("notification-inbox-read-all", onReadAll);
    };
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    if (socketState.notifications.some((n) => n.id === id)) {
      return await socketState.markAsRead(id);
    }
    await notificationApi.markNotificationAsRead(id);
    window.dispatchEvent(new CustomEvent("notification-inbox-item-updated", { detail: { id, readStatus: true, source: "action" } }));
    return true;
  }, [socketState]);

  const markAsUnread = useCallback(async (id: string) => {
    if (socketState.notifications.some((n) => n.id === id)) {
      return await socketState.markAsUnread(id);
    }
    await notificationApi.markNotificationAsUnread(id);
    window.dispatchEvent(new CustomEvent("notification-inbox-item-updated", { detail: { id, readStatus: false, source: "action" } }));
    return true;
  }, [socketState]);

  const removeNotification = useCallback(async (id: string) => {
    if (socketState.notifications.some((n) => n.id === id)) {
      return await socketState.removeNotification(id);
    }
    await notificationApi.deleteNotification(id);
    window.dispatchEvent(new CustomEvent("notification-inbox-item-deleted", { detail: id }));
    return true;
  }, [socketState]);

  const markAllAsRead = useCallback(async () => {
    if (socketState.notifications.some((n) => !n.readStatus)) {
      await socketState.markAllAsRead();
      return;
    }
    if (userId && pageData && pageData.unreadCount > 0) {
      const targets = includeAdmin && userId !== "ADMIN" ? ["ADMIN", userId] : [userId];
      const results = await Promise.allSettled(
        targets.map((id) =>
          notificationApi.markAllNotificationsAsRead(id, id === "ADMIN" ? undefined : channel),
        ),
      );
      const ids = results.flatMap((result) =>
        result.status === "fulfilled"
          ? result.value.map((it) => it.id).filter((id): id is string => typeof id === "string")
          : [],
      );
      window.dispatchEvent(new CustomEvent("notification-inbox-read-all", {
        detail: { ids, userIds: targets },
      }));
    }
  }, [socketState, userId, pageData, channel, includeAdmin]);

  const reload = useCallback(async () => {
    await socketState.reload();
    if (hasPageApiRef.current) setRefreshNonce((n) => n + 1);
  }, [socketState]);

  const serverPagination: ServerNotificationPagination | undefined = pageData
    ? {
        page: pageData.page,
        totalPages: pageData.totalPages,
        total: pageData.total,
        countsByCategory: pageData.countsByCategory,
        unreadCount: pageData.unreadCount,
        onQueryChange: handleQueryChange,
      }
    : undefined;

  return {
    notifications: pageData ? pageData.items : socketState.notifications,
    unreadCount: pageData ? pageData.unreadCount : socketState.unreadCount,
    loading: pageData ? pageLoading : socketState.loading,
    error: pageData ? null : socketState.error,
    pendingIds: socketState.pendingIds,
    markingAll: socketState.markingAll,
    serverPagination,
    markAsRead,
    markAsUnread,
    markAllAsRead,
    removeNotification,
    reload,
  };
}
