import type { SystemVenue, VenueApiData } from "@/types";

export type AdminVenue = SystemVenue & {
  type?: VenueApiData["type"];
  eventsHostedKnown: boolean;
  capacityKnown: boolean;
  isPublic?: boolean;
  organizerId?: string;
  seatmapTemplate?: string;
};

export const VENUE_PUBLIC = "Địa điểm công cộng";
export const VENUE_PRIVATE = "Địa điểm riêng (BTC)";

export function venueFormatLabel(type?: string | null) {
  const normalized = type?.trim().toLowerCase();
  if (normalized === "indoor") return "Trong nhà";
  if (normalized === "outdoor") return "Ngoài trời";
  if (normalized === "hybrid") return "Phức hợp";
  return null;
}

export function venueFormatBadgeClass(type?: string | null) {
  const normalized = type?.trim().toLowerCase();
  if (normalized === "indoor") {
    return "border-yellow-200 bg-yellow-50 text-yellow-700 dark:border-yellow-700/60 dark:bg-yellow-950/50 dark:text-yellow-300";
  }
  if (normalized === "outdoor") {
    return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300";
  }
  if (normalized === "hybrid") {
    return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-300";
  }
  return "border-slate-200 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

export function venueScopeBadgeClass(isPublic?: boolean) {
  if (isPublic === false) {
    return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/60 dark:bg-orange-950/50 dark:text-orange-300";
  }
  return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300";
}

export function venueVerificationBadgeClass(venue: AdminVenue) {
  if (venue.isPublic === false) {
    return "border-slate-200 bg-slate-100 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  }
  if (venue.verified) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300";
}

export function venueVerificationLabel(venue: AdminVenue) {
  if (venue.isPublic === false) return "Không áp dụng";
  return venue.verified ? "Đã xác minh" : "Chưa xác minh";
}

export type VenueSortKey = "name" | "address" | "capacity" | "events" | "format" | "type" | "verified";
export type VenueSort = { key: VenueSortKey; direction: "asc" | "desc" };

const venueSortValues: Record<VenueSortKey, (venue: AdminVenue) => string | number | null> = {
  name: venue => venue.name,
  address: venue => venue.address || [venue.ward, venue.city].filter(Boolean).join(", ") || null,
  capacity: venue => venue.capacityKnown ? venue.capacity : null,
  events: venue => venue.eventsHostedKnown ? venue.eventsHosted : null,
  format: venue => venueFormatLabel(venue.type),
  type: venue => Number(venue.isPublic === false),
  verified: venue => venue.isPublic === false ? null : Number(!venue.verified),
};

export function compareVenues(a: AdminVenue, b: AdminVenue, sort: VenueSort, collator: Intl.Collator) {
  const value = venueSortValues[sort.key];
  const left = value(a);
  const right = value(b);
  if (left === null) return right === null ? 0 : 1;
  if (right === null) return -1;
  const order = typeof left === "number" && typeof right === "number"
    ? left - right
    : collator.compare(String(left), String(right));
  return sort.direction === "asc" ? order : -order;
}
