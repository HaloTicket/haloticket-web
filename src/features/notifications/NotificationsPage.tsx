import { useEffect, useState } from "react";
import { FiBell } from "react-icons/fi";
import { useOutletContext } from "react-router-dom";
import { NotificationInbox } from "@/components/notifications/NotificationInbox";
import { useLabel } from "@/components/notifications/useLabel";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { getKeycloakSession } from "@/services/keycloakSession";
import { getCachedUserProfile, parseJwt, userApi } from "@/services/userApi";
import type { UserProfile } from "@/types";
import { notificationTarget, type NotificationRole } from "@/utils/notificationTarget";

type NotificationSocketState = ReturnType<typeof useNotificationSocket>;

/** Lấy danh sách định danh người dùng hiện tại (`keycloakId`, `id`, `sub`) để tải và đồng bộ thông báo. */
function useCurrentNotificationUserIds(): string[] {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => getCachedUserProfile());

  useEffect(() => {
    const syncProfile = () => {
      if (!getKeycloakSession().isAuthenticated()) {
        setUserProfile(null);
        return;
      }
      setUserProfile(getCachedUserProfile());
      userApi
        .getProfile()
        .then((data) => {
          if (data) setUserProfile(data);
        })
        .catch(() => {});
    };

    const handleProfileUpdate = () => setUserProfile(getCachedUserProfile());

    syncProfile();
    window.addEventListener("storage", syncProfile);
    window.addEventListener("auth-changed", syncProfile);
    window.addEventListener("user-updated", handleProfileUpdate);
    return () => {
      window.removeEventListener("storage", syncProfile);
      window.removeEventListener("auth-changed", syncProfile);
      window.removeEventListener("user-updated", handleProfileUpdate);
    };
  }, []);

  const token = getKeycloakSession().getCurrentToken();
  const subject = token ? parseJwt(token)?.sub : undefined;
  return Array.from(
    new Set([userProfile?.keycloakId, userProfile?.id, subject].filter((id): id is string => Boolean(id))),
  );
}

interface NotificationsShellProps {
  role: Extract<NotificationRole, "customer" | "organizer">;
  title: string;
  subtitle: string;
  state: NotificationSocketState;
  containerClassName: string;
}

/**
 * Giao diện trang xem toàn bộ thông báo dạng hộp thư mở rộng (danh sách + khung chi tiết),
 * đồng bộ trực quan với hộp thông báo ở thanh chuông nhưng kích thước rộng rãi hơn cho khách hàng và BTC.
 */
function NotificationsPageShell({
  role,
  title,
  subtitle,
  state,
  containerClassName,
}: NotificationsShellProps) {
  const { label } = useLabel();

  return (
    <div className={containerClassName}>
      <div className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border app-border app-bg-card px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <FiBell className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-extrabold tracking-tight app-text-main sm:text-xl">
                  {title}
                </h1>
                <span
                  className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  aria-live="polite"
                >
                  {state.unreadCount} {label("chưa đọc", "unread")}
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-sm app-text-muted">{subtitle}</p>
            </div>
          </div>
        </header>

        <NotificationInbox
          notifications={state.notifications}
          loading={state.loading}
          error={state.error}
          onRetry={() => void state.reload()}
          onNotificationClick={() => {}}
          onMarkAsRead={state.markAsRead}
          onMarkAsUnread={state.markAsUnread}
          onMarkAllAsRead={state.markAllAsRead}
          onDelete={state.removeNotification}
          pendingIds={state.pendingIds}
          markingAll={state.markingAll}
          getTarget={(item) => notificationTarget(item, role)}
        />
      </div>
    </div>
  );
}

/** Trang xem tất cả thông báo dành cho Khách hàng (`/notifications`). */
export function CustomerNotificationsPage() {
  const { label } = useLabel();
  const userIds = useCurrentNotificationUserIds();
  const state = useNotificationSocket(userIds);

  return (
    <NotificationsPageShell
      role="customer"
      title={label("Thông báo", "Notifications")}
      subtitle={label(
        "Theo dõi cập nhật vé, đơn hàng và thông báo từ sự kiện bạn quan tâm.",
        "Track ticket updates, orders, and announcements from events you follow.",
      )}
      state={state}
      containerClassName="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 md:py-8 lg:px-10"
    />
  );
}

/** Trang xem tất cả thông báo dành cho Ban tổ chức (`/organizer/notifications`). */
export function OrganizerNotificationsPage() {
  const { label } = useLabel();
  const outletContext = useOutletContext<NotificationSocketState | undefined>();
  const fallbackUserIds = useCurrentNotificationUserIds();
  const fallbackState = useNotificationSocket(outletContext ? [] : fallbackUserIds, { channel: "ALL" });
  const state = outletContext ?? fallbackState;

  return (
    <NotificationsPageShell
      role="organizer"
      title={label("Thông báo Ban tổ chức", "Organizer notifications")}
      subtitle={label(
        "Quản lý thông báo duyệt sự kiện, bài viết Blog, đối soát và thông báo nội bộ.",
        "Manage event approvals, Blog updates, payouts, and internal team notifications.",
      )}
      state={state}
      containerClassName="mx-auto w-full max-w-[1340px] px-4 py-5 md:px-8 md:py-6"
    />
  );
}

export default CustomerNotificationsPage;
