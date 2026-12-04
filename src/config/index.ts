/** Chuẩn hóa URL cho trình duyệt. Chỉ chấp nhận URL HTTP hoặc HTTPS hợp lệ. */
export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const CONFIG = {
  API_BASE_URL: import.meta.env.VITE_API_URL || "http://localhost:8888/api",
  GRAFANA_URL: sanitizeHttpUrl(import.meta.env.VITE_GRAFANA_URL),
  TIMEOUT: 60000,
};
