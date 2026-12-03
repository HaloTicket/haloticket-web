import type { FilterSemanticColor } from "@/components/common/FilterChip";
import type { TransferAction, TransferFilters, TransferIssue, TransferList, TransferPolicyDraft, TransferRows } from "@/services/adminTransferApi";

export const transferChangedEvent = "admin-transfer-updated";
export type Translate = (vi: string, en: string) => string;
export type NumberField = "minResalePercent" | "maxResalePercent" | "maxServiceFeePercent" | "maxGiftCount";
export type DraftForm = Omit<TransferPolicyDraft, NumberField> & Record<NumberField, string>;
type Status = [vi: string, en: string, tone: "primary" | "secondary" | "success" | "warning" | "danger" | "purple", dot: FilterSemanticColor];

export const transferStatuses: Record<string, Status> = {
  PENDING_APPROVAL: ["Chờ duyệt", "Pending approval", "warning", "pending"],
  ACTIVE: ["Đang bán", "On sale", "success", "success"],
  RESERVED: ["Đang giữ", "Reserved", "purple", "update"],
  SOLD: ["Đã bán", "Sold", "primary", "processing"],
  PAUSED_BY_EVENT: ["Tạm dừng", "Paused", "warning", "pending"],
  PAUSED_BY_ADMIN: ["Tạm khóa", "Paused by admin", "warning", "pending"],
  CANCELLED: ["Đã hủy", "Cancelled", "secondary", "inactive"],
  REMOVED: ["Đã gỡ", "Removed", "secondary", "inactive"],
  EXPIRED: ["Hết hạn", "Expired", "secondary", "inactive"],
  PENDING: ["Chờ xác nhận", "Pending confirmation", "warning", "pending"],
  COMPLETED: ["Thành công", "Completed", "success", "success"],
  FAILED: ["Thất bại", "Failed", "danger", "failure"],
  SUCCESS: ["Thành công", "Succeeded", "success", "success"],
  REFUND_PENDING: ["Chờ hoàn tiền", "Refund pending", "warning", "pending"],
  REFUNDED: ["Đã hoàn tiền", "Refunded", "secondary", "inactive"],
  PENDING_PAYMENT: ["Chờ thanh toán", "Awaiting payment", "warning", "pending"],
  PAYMENT_PROCESSING: ["Đang thanh toán", "Payment processing", "primary", "processing"],
  TRANSFERRING: ["Đang chuyển quyền", "Ownership transfer in progress", "primary", "processing"],
  OPEN: ["Chờ xử lý", "Open", "warning", "pending"],
  IN_PROGRESS: ["Đang xử lý", "In progress", "primary", "processing"],
  RESOLVED: ["Đã xử lý", "Resolved", "success", "success"],
  CRITICAL: ["Khẩn cấp", "Critical", "danger", "failure"],
  HIGH: ["Cao", "High", "warning", "pending"],
  MEDIUM: ["Trung bình", "Medium", "warning", "pending"],
  LOW: ["Thấp", "Low", "secondary", "inactive"],
};

export const listStatuses: Record<TransferList, string[]> = {
  listings: ["PENDING_APPROVAL", "ACTIVE", "RESERVED", "SOLD", "CANCELLED", "EXPIRED", "PAUSED_BY_EVENT"],
  gifts: ["PENDING", "COMPLETED", "EXPIRED", "CANCELLED", "FAILED"],
  issues: ["OPEN", "IN_PROGRESS", "RESOLVED"],
};

export function statusInfo(status: string, kind?: TransferList): Status {
  if (status === "CANCELLED" && kind === "listings") return transferStatuses.REMOVED;
  return transferStatuses[status] ?? [status, status, "secondary", "inactive"];
}

export function standardDate(input: string | null | undefined, time = true) {
  if (!input) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input.split("-").reverse().join("/");
  const date = new Date(input);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function validFilters(filters: TransferFilters) {
  const { from, to, minPrice, maxPrice } = filters;
  return !(from && to && from > to) && !(minPrice && maxPrice && Number(minPrice) > Number(maxPrice));
}

export function amount(value: number | null | undefined) {
  return value == null ? "—" : new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(value);
}

export const issueTypes: Record<string, [string, string]> = {
  PRICE_LIMIT: ["Vượt giới hạn giá", "Price outside limits"],
  OWNERSHIP_TRANSFER_FAILED: ["Lỗi chuyển quyền sở hữu vé", "Ticket ownership transfer failed"],
  GIFT_TRANSFER_FAILED: ["Chuyển quyền sở hữu vé tặng thất bại", "Gift ownership transfer failed"],
};

export function issueLabel(type: string, t: Translate) {
  const label = issueTypes[type];
  return label ? t(...label) : type;
}

export function issueDescription(issue: TransferIssue, t: Translate) {
  if (!issue.description) return null;
  const descriptions: Record<string, string> = {
    PRICE_LIMIT: "The asking price falls outside the limits recorded for the listing.",
    GIFT_TRANSFER_FAILED: "The ticket service rejected the ownership transfer. Check the lock release before marking the issue resolved.",
    OWNERSHIP_TRANSFER_FAILED: issue.transferStatus === "TRANSFERRING" || issue.transferStatus === "COMPLETED"
      ? "The ownership transfer required retries and exceeded its deadline."
      : "The ownership transfer failed. The resolution status follows the payment record.",
  };
  return t(issue.description, descriptions[issue.type] ?? issue.description);
}

export function actionLabel(action: string, t: Translate) {
  const labels: Record<string, [string, string]> = {
    CREATED: ["Tạo yêu cầu", "Created"], UPDATED: ["Cập nhật", "Updated"],
    APPROVED: ["Đã duyệt", "Approved"], REJECTED: ["Từ chối", "Rejected"],
    CANCELLED: ["Đã hủy", "Cancelled"], COMPLETED: ["Hoàn tất", "Completed"],
    RESERVED: ["Giữ vé", "Reserved"], SOLD: ["Đã bán", "Sold"],
    REMOVED: ["Gỡ tin đăng", "Listing removed"], PAUSED: ["Tạm khóa tin đăng", "Listing paused"],
    IN_PROGRESS: ["Bắt đầu xử lý", "Review started"], RESOLVED: ["Đã xử lý", "Resolved"],
    PUBLISHED: ["Đăng bán", "Published"], MODERATED: ["Kiểm duyệt", "Moderated"],
    TRANSFER_COMPLETED: ["Đã chuyển quyền sở hữu", "Ownership transferred"],
    PAUSED_BY_ADMIN: ["Admin đã tạm khóa tin đăng", "Admin paused the listing"],
    REMOVED_BY_ADMIN: ["Admin đã gỡ tin đăng", "Admin removed the listing"],
    CANCELLED_BY_ADMIN: ["Admin đã hủy yêu cầu tặng", "Admin cancelled the gift request"],
    FAILED: ["Chuyển vé thất bại", "Transfer failed"],
    EXPIRED: ["Hết hạn", "Expired"],
  };
  return labels[action] ? t(...labels[action]) : action;
}

export const actionNames: Record<TransferAction, [string, string]> = {
  remove: ["Gỡ tin đăng", "Remove listing"], pause: ["Tạm khóa tin đăng", "Pause listing"],
  cancel: ["Hủy yêu cầu tặng vé", "Cancel gift request"], start: ["Bắt đầu xử lý", "Start review"],
  resolve: ["Đánh dấu đã xử lý", "Mark resolved"],
};

export function allowedActions(row: TransferRows[TransferList]): TransferAction[] {
  if ("type" in row) {
    if (row.status === "RESOLVED") return [];
    const actions: TransferAction[] = [];
    if (row.status === "OPEN" && row.canReview === true) actions.push("start");
    if (row.canResolve === true) actions.push("resolve");
    return actions;
  }
  if ("canCancel" in row) return row.canCancel ? ["cancel"] : [];
  return [...(row.canPause ? ["pause" as const] : []), ...(row.canRemove ? ["remove" as const] : [])];
}

export function parseTransferPolicy(form: DraftForm): TransferPolicyDraft | undefined {
  const fields = [form.minResalePercent, form.maxResalePercent, form.maxServiceFeePercent, form.maxGiftCount];
  if (fields.some((field) => !/^\d+(\.\d{1,3})?$/.test(field))) return;
  const [minResalePercent, maxResalePercent, maxServiceFeePercent, maxGiftCount] = fields.map(Number);
  if (minResalePercent > maxResalePercent || maxResalePercent > 9999.999 || maxServiceFeePercent > 100 ||
    !Number.isSafeInteger(maxGiftCount) || maxGiftCount > 100) return;
  return { ...form, minResalePercent, maxResalePercent, maxServiceFeePercent, maxGiftCount };
}
