import axios from "axios";
import type { ReportReason } from "@/types/interaction";

export function isInteractionNotFoundError(err: unknown): boolean {
  if (axios.isAxiosError(err)) return err.response?.status === 404;
  if (err && typeof err === "object") {
    const rec = err as { response?: { status?: number }; status?: number };
    return (rec.response?.status ?? rec.status) === 404;
  }
  return false;
}

export const STAR_LABELS: Record<number, string> = {
  1: "Rất không hài lòng",
  2: "Không hài lòng",
  3: "Bình thường",
  4: "Hài lòng",
  5: "Rất hài lòng",
};

export const REPORT_REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: "SPAM", label: "Spam hoặc quảng cáo" },
  { value: "ABUSIVE_LANGUAGE", label: "Ngôn từ xúc phạm, công kích" },
  { value: "INAPPROPRIATE_CONTENT", label: "Nội dung không phù hợp" },
  { value: "PERSONAL_INFORMATION", label: "Lộ thông tin cá nhân" },
  { value: "FAKE_REVIEW", label: "Đánh giá sai sự thật / giả mạo" },
  { value: "IRRELEVANT", label: "Không liên quan đến sự kiện / bài viết" },
  { value: "OTHER", label: "Lý do khác" },
];

export function formatInteractionDate(value?: string | null, language?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(language === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}
