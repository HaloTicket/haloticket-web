import type { AdminPayoutRow } from "@/types";
import type { ComponentProps } from "react";
import type { Badge } from "@/components/common/Badge";
import type { FilterSemanticColor } from "@/components/common/FilterChip";
import { payoutChartClosedStatuses, payoutChartProcessingStatuses } from "@/features/organizer/finance/financeChartData";

type Tone = NonNullable<ComponentProps<typeof Badge>["variant"]>;
type StatusStyle = { label: string; tone: Tone; accent?: string };

export const payoutStatuses: Record<string, StatusStyle> = {
  PENDING: { label: "Chờ duyệt", tone: "warning", accent: "finance-status-orange" },
  APPROVED: { label: "Đã duyệt · chờ chuyển", tone: "primary" },
  PROCESSING: { label: "Đang xử lý", tone: "primary" },
  COMPLETED: { label: "Đã chi trả", tone: "success" },
  NEEDS_VERIFICATION: { label: "Cần xác minh", tone: "warning" },
  DISPUTE: { label: "Tạm giữ để kiểm tra", tone: "warning", accent: "finance-status-orange" },
  REJECTED: { label: "Từ chối", tone: "danger" },
  FAILED: { label: "Thất bại", tone: "danger" },
  CANCELLED: { label: "Đã hủy", tone: "secondary" },
};

export const payoutGroups = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ duyệt", semanticColor: "review" },
  { value: "PROCESSING", label: "Đang xử lý", semanticColor: "processing" },
  { value: "COMPLETED", label: "Đã chi trả", semanticColor: "success" },
  { value: "CLOSED", label: "Từ chối / Tạm giữ", semanticColor: "failure" },
] as const satisfies readonly { value: string; label: string; semanticColor?: FilterSemanticColor }[];

export type PayoutFilter = typeof payoutGroups[number]["value"] | "HELD";

export function matchesPayoutFilter(status: string, filter: PayoutFilter) {
  if (filter === "ALL") return true;
  if (filter === "HELD") return status === "PENDING" || status === "DISPUTE" || payoutChartProcessingStatuses.includes(status);
  if (filter === "PROCESSING") return payoutChartProcessingStatuses.includes(status);
  if (filter === "CLOSED") return payoutChartClosedStatuses.includes(status);
  return status === filter;
}

export const payoutStatus = (status: string): StatusStyle =>
  Object.hasOwn(payoutStatuses, status) ? payoutStatuses[status] : { label: status || "—", tone: "secondary" };

export const money = (value?: number | string | null) => {
  if (value == null || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount) ? `${amount.toLocaleString("vi-VN")} ₫` : "—";
};

export const dateTime = (value?: string) =>
  value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("vi-VN") : "—";

export const requestTypeLabel = (type?: string) => type === "ADVANCE" ? "Tạm ứng (cũ)" : "Rút tiền";

export const payoutSearchText = (payout: AdminPayoutRow) =>
  [payout.id, payout.eventName, payout.organizerName, payout.eventId, payout.organizerUserId].filter(Boolean).join(" ");

export const normalizeSearch = (value: string) => value.toLocaleLowerCase("vi")
  .normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
