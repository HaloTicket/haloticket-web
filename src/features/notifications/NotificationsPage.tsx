import { useEffect, useState } from "react";
import { FiMail } from "react-icons/fi";
import { useOutletContext } from "react-router-dom";
import { NotificationInbox } from "@/components/notifications/NotificationInbox";
import { NotificationPageHeading } from "@/components/notifications/NotificationPageHeading";
import { isImportant } from "@/components/notifications/notificationMeta";
import { useLabel } from "@/components/notifications/useLabel";
import { useNotificationSocket } from "@/hooks/useNotificationSocket";
import { useServerNotificationPage } from "@/hooks/useServerNotificationPage";
import { getKeycloakSession } from "@/services/keycloakSession";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { getCachedUserProfile, parseJwt, userApi } from "@/services/userApi";
import type { UserProfile } from "@/types";
import { notificationTarget, type NotificationRole } from "@/utils/notificationTarget";
import { resolveNotificationTarget } from "@/utils/notificationTargetResolver";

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
  userId?: string;
  title: string;
  subtitle: string;
  state: NotificationSocketState;
  containerClassName: string;
  organizers?: Array<{ id: string; name: string }>;
}

/**
 * Giao diện trang xem toàn bộ thông báo dạng hộp thư mở rộng (danh sách + khung chi tiết),
 * đồng bộ trực quan với hộp thông báo ở thanh chuông nhưng kích thước rộng rãi hơn cho khách hàng và BTC.
 */
function NotificationsPageShell({
  role,
  userId,
  title,
  subtitle,
  state,
  containerClassName,
  organizers,
}: NotificationsShellProps) {
  const { label } = useLabel();
  const paged = useServerNotificationPage({
    userId,
    channel: role === "organizer" ? "ALL" : "PUBLIC",
    socketState: state,
    pageSize: 6,
  });

  return (
    <div className={containerClassName}>
      <div className="space-y-4">
        <NotificationPageHeading title={title} subtitle={subtitle} />
        {role === "organizer" && (
          <div className="border-b app-border">
            <h2 className="inline-flex min-h-11 items-center gap-2 border-b-2 border-brand-primary px-4 text-sm font-semibold app-text-brand">
              <FiMail className="size-4" aria-hidden="true" />{label("Hộp thư", "Inbox")}
            </h2>
          </div>
        )}

        <NotificationInbox
          notifications={paged.notifications}
          loading={paged.loading}
          error={paged.error}
          onRetry={() => void paged.reload()}
          onNotificationClick={() => {}}
          onMarkAsRead={paged.markAsRead}
          onMarkAsUnread={paged.markAsUnread}
          onMarkAllAsRead={paged.markAllAsRead}
          onDelete={paged.removeNotification}
          pendingIds={paged.pendingIds}
          markingAll={paged.markingAll}
          organizers={organizers}
          serverPagination={paged.serverPagination}
          role={role}
          importantCount={state.notifications.filter(isImportant).length}
          getTarget={(item) => notificationTarget(item, role)}
          resolveTarget={(item) => resolveNotificationTarget(item, role, label)}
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
      userId={userIds[0]}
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
  const userIds = useCurrentNotificationUserIds();
  const fallbackState = useNotificationSocket(outletContext ? [] : userIds, { channel: "ALL" });
  const state = outletContext ?? fallbackState;
  const [organizers, setOrganizers] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    let active = true;
    if (typeof organizerProfileApi?.getMyOrganizations !== "function") return;
    organizerProfileApi
      .getMyOrganizations()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setOrganizers(
          list
            .filter((org) => org?.id && org?.name)
            .map((org) => ({ id: org.id, name: org.name })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <NotificationsPageShell
      role="organizer"
      userId={userIds[0] ?? state.notifications[0]?.userId}
      title={label("Thông báo Ban tổ chức", "Organizer notifications")}
      subtitle={label(
        "Quản lý thông báo duyệt sự kiện, bài viết Blog, đối soát và thông báo nội bộ.",
        "Manage event approvals, Blog updates, payouts, and internal team notifications.",
      )}
      state={state}
      organizers={organizers}
      containerClassName="mx-auto w-full max-w-[1340px] px-4 py-5 md:px-8 md:py-6"
    />
  );
}

export default CustomerNotificationsPage;
