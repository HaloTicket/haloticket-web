import { useTranslation } from "react-i18next";
import type { StockDiscrepancyItem } from "@/services/adminReconciliationApi";
import { DASH, stockIssueOf } from "@/features/admin/reconciliationFilters";

/** Tông màu của huy hiệu trạng thái đồng bộ light & dark mode. */
export type Tone = "amber" | "rose" | "emerald" | "indigo" | "blue" | "slate";

export const EXCEPTION_STATUSES = ["OPEN", "RESOLVED", "REFUNDED_MANUALLY"] as const;

export const EXCEPTION_KINDS = [
  "LATE_PAYMENT_NO_STOCK",
  "LATE_PAYMENT_SEATS_UNAVAILABLE",
  "LATE_PAYMENT_UNEXPECTED_STATUS",
  "ISSUANCE_FAILED",
  "AMOUNT_MISMATCH",
] as const;

export function useReconciliationFormatters() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith("en") ? "en-US" : "vi-VN";
  const unknown = t("không rõ");

  const formatNumber = (value: number) => new Intl.NumberFormat(locale).format(value);

  const money = (value?: number | null) =>
    typeof value === "number"
      ? new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value)
      : DASH;

  const time = (value?: string | null) => {
    if (!value) return DASH;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? DASH : d.toLocaleString(locale);
  };

  const kindLabel = (kind: string) => ({
    LATE_PAYMENT_NO_STOCK: t("Thanh toán muộn, hết vé"),
    LATE_PAYMENT_SEATS_UNAVAILABLE: t("Thanh toán muộn, ghế không còn"),
    LATE_PAYMENT_UNEXPECTED_STATUS: t("Thanh toán muộn, đơn ở trạng thái lạ"),
    ISSUANCE_FAILED: t("Phát hành vé thất bại"),
    AMOUNT_MISMATCH: t("Số tiền thanh toán lệch số tiền của đơn"),
  } as Record<string, string>)[kind] ?? t("Khác");

  const kindDescription = (kind: string) => ({
    LATE_PAYMENT_NO_STOCK: t("Khách hàng thanh toán sau khi hết thời gian giữ chỗ và hạng vé đã hết tồn kho."),
    LATE_PAYMENT_SEATS_UNAVAILABLE: t("Khách hàng thanh toán muộn và ghế đã chọn không còn trống."),
    LATE_PAYMENT_UNEXPECTED_STATUS: t("Đơn hàng nhận thanh toán muộn khi trạng thái đơn không còn hợp lệ để xác nhận."),
    ISSUANCE_FAILED: t("Hệ thống đã ghi nhận thanh toán nhưng không thể phát hành đủ vé sau các lần thử lại."),
    AMOUNT_MISMATCH: t("Số tiền thanh toán từ cổng không khớp với tổng tiền của đơn hàng."),
  } as Record<string, string>)[kind] ?? t("Thanh toán phát sinh ngoại lệ cần quản trị viên kiểm tra và xử lý.");

  const statusLabel = (status: string) => ({
    OPEN: t("Cần xử lý"),
    RESOLVED: t("Đã xử lý"),
    REFUNDED_MANUALLY: t("Đã hoàn tiền thủ công"),
  } as Record<string, string>)[status] ?? t("Khác");

  const statusTone = (status: string): Tone =>
    status === "OPEN" ? "amber" : status === "REFUNDED_MANUALLY" ? "indigo" : "emerald";

  const noteLabel = (code: string) => ({
    INITIAL_QUANTITY_NULL: t("Chưa ghi số phát hành (dữ liệu cũ), không tính được số vé đã bán"),
    REMAINING_NEGATIVE: t("Số còn lại đang âm"),
    HELD_EXCEEDS_REMAINING: t("Số đang giữ lớn hơn số còn lại"),
    REMAINING_EXCEEDS_INITIAL: t("Số còn lại lớn hơn số phát hành"),
  } as Record<string, string>)[code] ?? t("Có điểm bất thường khác, hãy kiểm tra hạng vé này");

  const minutesText = (minutes: number) => {
    if (minutes >= 1440) {
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor((minutes % 1440) / 60);
      const mins = minutes % 60;
      return t("{{days}} ngày {{hours}} giờ {{minutes}} phút", { days, hours, minutes: mins });
    }
    if (minutes >= 60) {
      return t("{{hours}} giờ {{minutes}} phút", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
    }
    return t("{{count}} phút", { count: minutes });
  };

  const stockNotes = (item: StockDiscrepancyItem) =>
    item.note ? item.note.split(";").map((c) => c.trim()).filter(Boolean) : [];

  const stockDifferences = (item: StockDiscrepancyItem) => {
    const list: { tone: Tone; text: string }[] = [];
    const stockGap = item.diffStockVsIssued;
    if (typeof stockGap === "number" && stockGap < 0) {
      list.push({
        tone: stockIssueOf(item) === "unrecorded" ? "slate" : "rose",
        text: t("Kho chưa trừ {{count}} vé đã phát hành", { count: -stockGap }),
      });
    }
    if (typeof stockGap === "number" && stockGap > 0) {
      list.push({
        tone: "amber",
        text: t("Kho đã trừ nhiều hơn vé phát hành {{count}} vé", { count: stockGap }),
      });
    }
    const heldGap = item.diffHeldVsReservations;
    if (typeof heldGap === "number" && heldGap > 0) {
      list.push({ tone: "amber", text: t("Đang giữ nhiều hơn phiếu giữ {{count}} vé", { count: heldGap }) });
    }
    if (typeof heldGap === "number" && heldGap < 0) {
      list.push({ tone: "amber", text: t("Phiếu giữ nhiều hơn số đang giữ {{count}} vé", { count: -heldGap }) });
    }
    return list;
  };

  return {
    locale,
    unknown,
    formatNumber,
    money,
    time,
    kindLabel,
    kindDescription,
    statusLabel,
    statusTone,
    noteLabel,
    minutesText,
    stockNotes,
    stockDifferences,
  };
}
