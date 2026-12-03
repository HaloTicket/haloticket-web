import type { PayoutResponse } from "@/types";

export const payoutChartProcessingStatuses = ["APPROVED", "PROCESSING", "NEEDS_VERIFICATION"];
export const payoutChartClosedStatuses = ["FAILED", "REJECTED", "CANCELLED", "DISPUTE"];

/** Chia các yêu cầu rút tiền thành 4 nhóm trạng thái (đang xử lý, đã chi trả, chờ duyệt, từ chối hoặc tạm giữ) để vẽ biểu đồ tròn. */
export function payoutSlices(payouts: PayoutResponse[]) {
  return [
    { name: "Đang xử lý", value: payouts.filter(p => payoutChartProcessingStatuses.includes(p.status)).length },
    { name: "Đã chi trả", value: payouts.filter(p => p.status === "COMPLETED").length },
    { name: "Chờ duyệt", value: payouts.filter(p => p.status === "PENDING").length },
    { name: "Từ chối / Tạm giữ", value: payouts.filter(p => payoutChartClosedStatuses.includes(p.status)).length },
  ];
}
