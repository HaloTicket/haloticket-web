import type { NavigateFunction } from "react-router-dom";
import { toast } from "sonner";
import type { Label } from "@/components/notifications/useLabel";
import { PATHS } from "@/routes/paths";
import type { NotificationItem } from "@/types";
import { adminNotificationTarget } from "./adminNotificationTarget";
import { isSafeInternalPath, notificationTarget, type NotificationRole } from "./notificationTarget";
import { isPassthroughNotificationType, resolveNotificationTarget } from "./notificationTargetResolver";

const ROLE_INBOX_PATHS: Record<NotificationRole, string> = {
  customer: PATHS.NOTIFICATIONS,
  organizer: PATHS.ORGANIZER_NOTIFICATIONS,
  admin: PATHS.ADMIN_NOTIFICATIONS,
};

const defaultLabel: Label = (vi) => vi;

/**
 * Điều hướng khi người dùng bấm vào thông báo từ chuông hoặc toast ở thanh đầu trang:
 * - Nhóm thông báo tài chính/vé/đơn hàng/duyệt sự kiện đi thẳng ngay lập tức.
 * - Nhóm Blog/Tương tác/Kiểm duyệt/Nhắc đánh giá kiểm tra khả dụng trước, nếu không khả dụng
 *   thì hiển thị toast thông tin và mở hộp thư vai trò tương ứng.
 */
export async function openNotificationFromChrome(
  item: NotificationItem,
  role: NotificationRole,
  navigate: NavigateFunction | ((to: string) => void),
  label: Label = defaultLabel,
): Promise<void> {
  if (isPassthroughNotificationType(item.type)) {
    const directTarget = role === "admin" ? adminNotificationTarget(item) : notificationTarget(item, role);
    if (directTarget && isSafeInternalPath(directTarget)) {
      navigate(directTarget);
    }
    return;
  }

  const inboxUrl = `${ROLE_INBOX_PATHS[role]}?notificationId=${encodeURIComponent(item.id)}`;
  try {
    const res = await resolveNotificationTarget(item, role, label);
    if (res.status === "ok") {
      navigate(res.url);
      return;
    }
    if (res.status === "unavailable") {
      toast.info(res.reason);
      navigate(inboxUrl);
      return;
    }
    navigate(inboxUrl);
  } catch {
    navigate(inboxUrl);
  }
}
