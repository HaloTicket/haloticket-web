import { PATHS } from "@/routes/paths";

export const organizerDetailPath = (id: string) => `${PATHS.ADMIN_ORGANIZERS}/${encodeURIComponent(id)}`;

export function formatOrganizerDate(value: string | null | undefined, locale: string, time = false) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}) }).format(date)
    : "—";
}
