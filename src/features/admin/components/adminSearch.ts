import { PATHS } from "@/routes/paths";
import { adminOrganizerApi } from "@/services/adminOrganizerApi";
import { getOrdersReport } from "@/services/adminReportsApi";
import { adminUserApi } from "@/services/adminUserApi";
import { blogManagementApi } from "@/services/blogManagementApi";
import { eventApi } from "@/services/eventApi";
import { venueApi } from "@/services/venueApi";
import { hcmToday, shiftDate } from "@/utils/reportUtils";

export type SearchGroup = "pages" | "events" | "users" | "organizers" | "orders" | "venues" | "posts";
export interface AdminSearchResult { group: SearchGroup; title: string; detail?: string; path: string }

const normalize = (text: string) => text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
export function matchesAdminSearch(query: string, ...fields: unknown[]) {
  const text = fields.filter((value): value is string => typeof value === "string").map(normalize).join(" ");
  return normalize(query).split(/\s+/).every((word) => text.includes(word));
}

export async function searchAdminRecords(query: string, signal: AbortSignal) {
  const P = PATHS;
  const size = 5;
  const to = hcmToday();
  const from = shiftDate(to, -89);
  const select = <T,>(group: SearchGroup, rows: T[], map: (row: T) => Omit<AdminSearchResult, "group">) =>
    rows.slice(0, size).map((row) => ({ group, ...map(row) }));
  const results = await Promise.allSettled([
    eventApi.getApprovalEvents("ALL", signal).then((rows) => select("events",
      rows.filter((row) => row.id != null && matchesAdminSearch(query, String(row.id), row.title, row.locationName)),
      (row) => ({ title: String(row.title || row.id), path: P.ADMIN_EVENT_APPROVAL_DETAIL(String(row.id)) }))),
    adminUserApi.getUsers({ query, page: 0, size }, signal).then((page) => select("users", page.content,
      (row) => ({ title: row.fullName || row.email, detail: row.email, path: `${P.ADMIN_USER_MANAGEMENT}/${encodeURIComponent(row.id)}` }))),
    adminOrganizerApi.list(signal).then((rows) => select("organizers",
      rows.filter((row) => matchesAdminSearch(query, row.id, row.name, row.email, row.owner?.name)),
      (row) => ({ title: row.name || row.id, detail: row.email ?? undefined, path: `${P.ADMIN_ORGANIZERS}/${encodeURIComponent(row.id)}` }))),
    getOrdersReport({ q: query, from, to, page: 1, size: 10 }, signal).then((report) => select("orders", report.rows,
      (row) => ({ title: row.bookingCode || row.bookingId, detail: row.eventTitle,
        path: `${P.ADMIN_EVENT_REPORTS}?${new URLSearchParams({ tab: "orders", q: row.bookingId, from, to })}` }))),
    venueApi.getAdminVenues(signal).then((rows) => select("venues",
      rows.filter((row) => matchesAdminSearch(query, String(row.id), row.name, row.address, row.ward, row.city)),
      (row) => ({ title: row.name, detail: row.address, path: `${P.ADMIN_VENUES_MANAGEMENT}?${new URLSearchParams({ venue: String(row.id) })}` }))),
    blogManagementApi.adminListPosts({ q: query, page: 0, size }, signal).then((page) => select("posts", page.content,
      (row) => ({ title: row.latestRevision?.title || row.publishedRevision?.title || row.slug || row.id, path: P.ADMIN_BLOG_POST_EDIT(row.id) }))),
  ]);
  return {
    results: results.flatMap((source) => source.status === "fulfilled" ? source.value : []),
    incomplete: results.some((source) => source.status === "rejected"),
  };
}
