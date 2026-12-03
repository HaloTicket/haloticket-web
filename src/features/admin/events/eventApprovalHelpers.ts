import { getLocale } from "@/i18n";
import type { EventModerationHistoryEntry, SeatLayoutApiResponse } from "@/types";
import type { AiRiskScoreResponse } from "@/types/ai";
import type { Seat } from "@/types/seating";
import type { ApprovalEventRecord, ApprovalShowtime } from "@/utils/approvalModel";
import { getInitialQuantity, getRemainingQuantity, isTicketInStock } from "@/utils/ticketQuantities";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_EVENT_REASON_CHARS = 2000;
export const MAX_EVENT_SERIALIZED_NOTES_CHARS = 10000;

/** Kiểm tra chuỗi có phải UUID hay không. */
export function isUuidString(value?: string | null): boolean {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

/** Định dạng ngày giờ ngắn theo ngôn ngữ giao diện hiện tại; không hợp lệ thì trả về `undefined`. */
export function formatEventDate(value?: string | null): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(getLocale(), { dateStyle: "short", timeStyle: "short" })
    : undefined;
}

/** Kiểm tra chuỗi thời gian có thể chuyển thành mốc hợp lệ hay không. */
function parseValidTimestamp(value?: string | null): number | null {
  if (!value || typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Lấy mốc thời gian tạo sự kiện trung thực: `EventResponse` hiện gán `submittedAt` từ `Event.createdAt`
 * và không phát `createdAt`, nên chỉ dùng để hiển thị thời điểm tạo sự kiện (không khẳng định là thời điểm gửi cập nhật).
 */
export function resolveEventCreatedTimestamp(event: ApprovalEventRecord): string | undefined {
  if (parseValidTimestamp(event.createdAt) !== null) return event.createdAt;
  if (parseValidTimestamp(event.submittedAt) !== null) return event.submittedAt;
  return undefined;
}

/** Trả về tên người gửi thực sự nếu backend có trường tên người gửi hợp lệ (không lấy tên Ban tổ chức và không lấy UUID). */
export function resolveHumanSubmitter(event: ApprovalEventRecord): string | null {
  const rawObj = event as unknown as Record<string, unknown>;
  const candidates = [
    typeof rawObj.submittedByName === "string" ? rawObj.submittedByName : undefined,
    typeof rawObj.createdByName === "string" ? rawObj.createdByName : undefined,
  ];
  for (const candidate of candidates) {
    const clean = typeof candidate === "string" ? candidate.trim() : "";
    if (clean && !isUuidString(clean)) return clean;
  }
  return null;
}

const DECISION_ACTIONS = new Set(["APPROVED", "REJECTED", "CHANGES_REQUESTED", "APPROVAL_REVERTED"]);

/**
 * Xác định loại yêu cầu ("new" hay "update") cho cả hồ sơ đang chờ và hồ sơ đã xử lý.
 * Với hồ sơ đã xử lý (`APPROVED` / `REJECTED`), dựa vào `fromStatus` của quyết định kiểm duyệt gần nhất.
 */
export function resolveRequestType(event: ApprovalEventRecord): "new" | "update" {
  const status = String(event.eventApprovalStatus || "").toUpperCase();
  if (status === "UPDATE_PENDING") return "update";
  if (status === "PENDING") return "new";

  const decisions = (event.moderationHistory ?? [])
    .filter((entry) => DECISION_ACTIONS.has(entry.action) && Boolean(entry.fromStatus))
    .sort((left, right) => {
      const leftMs = parseValidTimestamp(left.decidedAt) ?? 0;
      const rightMs = parseValidTimestamp(right.decidedAt) ?? 0;
      return rightMs - leftMs;
    });

  if (decisions[0]?.fromStatus === "UPDATE_PENDING") {
    return "update";
  }
  return "new";
}

export type VenueCollisionResult =
  | {
      status: "insufficient";
      reason: "missing_location" | "missing_time" | "incomplete_candidate_schedule";
      venueLabel?: string;
      incompleteEvents?: string[];
    }
  | { status: "clear"; venueLabel: string }
  | { status: "conflict"; venueLabel: string; conflicts: Array<{ eventId: string; title: string; timeSlot: string }> };

function extractEventIntervals(event: ApprovalEventRecord): Array<{ startMs: number; endMs: number }> {
  const intervals: Array<{ startMs: number; endMs: number }> = [];
  for (const st of event.showtimes ?? []) {
    const startMs = parseValidTimestamp(st.startTime);
    const endMs = parseValidTimestamp(st.endTime);
    if (startMs !== null && endMs !== null && endMs > startMs) {
      intervals.push({ startMs, endMs });
    }
  }
  if (intervals.length > 0) return intervals;

  const topStart = parseValidTimestamp(event.startTime);
  const topEnd = parseValidTimestamp(event.endTime);
  if (topStart !== null && topEnd !== null && topEnd > topStart) {
    return [{ startMs: topStart, endMs: topEnd }];
  }
  return [];
}

function normalizeVenueText(value?: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Đối chiếu cùng địa điểm chặt chẽ:
 * - Nếu cả hai sự kiện đều có `address`: chỉ khớp khi `address` bằng nhau (tránh trùng sai khi tên địa điểm giống nhau ở hai địa chỉ khác).
 * - Nếu thiếu `address` ở ít nhất một bên nhưng cả hai có `locationName`: khớp theo `locationName` chính xác.
 * - Cuối cùng mới so khớp chính xác chuỗi fallback `(locationName || address)`; không dùng `.includes()` để tránh dương tính giả.
 */
function venuesMatchStrict(current: ApprovalEventRecord, candidate: ApprovalEventRecord): boolean {
  const curAddr = normalizeVenueText(current.address);
  const candAddr = normalizeVenueText(candidate.address);
  if (curAddr && candAddr) {
    return curAddr === candAddr;
  }

  const curLoc = normalizeVenueText(current.locationName);
  const candLoc = normalizeVenueText(candidate.locationName);
  if (curLoc && candLoc) {
    return curLoc === candLoc;
  }

  const curFallback = curLoc || curAddr;
  const candFallback = candLoc || candAddr;
  return Boolean(curFallback && candFallback && curFallback === candFallback);
}

/**
 * Kiểm tra trùng lịch địa điểm dựa trên địa điểm và khoảng thời gian `[startTime, endTime]` thật.
 * Không tự suy diễn thời lượng, không dùng `includes()`, và không xác nhận "không trùng" khi có sự kiện cùng địa điểm thiếu lịch hợp lệ.
 */
export function evaluateVenueCollision(
  currentEvent: ApprovalEventRecord,
  allEvents: ApprovalEventRecord[],
): VenueCollisionResult {
  const venueLabel = (currentEvent.locationName || currentEvent.address || "").trim();
  const normalizedVenue = normalizeVenueText(venueLabel);
  if (!normalizedVenue) {
    return { status: "insufficient", reason: "missing_location" };
  }

  const currentIntervals = extractEventIntervals(currentEvent);
  if (currentIntervals.length === 0) {
    return { status: "insufficient", reason: "missing_time", venueLabel };
  }

  const conflicts: Array<{ eventId: string; title: string; timeSlot: string }> = [];
  const incompleteEvents: string[] = [];

  for (const candidate of allEvents) {
    if (candidate.id === currentEvent.id) continue;
    const status = String(candidate.eventApprovalStatus || candidate.eventStatus || "").toUpperCase();
    if (status === "REJECTED" || status === "DRAFT" || status === "CANCELLED") continue;
    if (!venuesMatchStrict(currentEvent, candidate)) continue;

    const candidateIntervals = extractEventIntervals(candidate);
    if (candidateIntervals.length === 0) {
      incompleteEvents.push(candidate.title);
      continue;
    }

    const overlapping = candidateIntervals.find((cand) =>
      currentIntervals.some((cur) => cur.startMs < cand.endMs && cur.endMs > cand.startMs),
    );
    if (overlapping) {
      const startText = formatEventDate(new Date(overlapping.startMs).toISOString());
      const endText = formatEventDate(new Date(overlapping.endMs).toISOString());
      conflicts.push({
        eventId: candidate.id,
        title: candidate.title,
        timeSlot: [startText, endText].filter(Boolean).join(" – "),
      });
    }
  }

  if (conflicts.length > 0) {
    return { status: "conflict", venueLabel, conflicts };
  }
  if (incompleteEvents.length > 0) {
    return {
      status: "insufficient",
      reason: "incomplete_candidate_schedule",
      venueLabel,
      incompleteEvents,
    };
  }
  return { status: "clear", venueLabel };
}

export interface AssociatedTickets {
  byShowtimeIndex: Record<number, Record<string, unknown>[]>;
  eventWideTickets: Record<string, unknown>[];
}

/**
 * Gắn hạng vé đúng vào suất diễn theo `showtimeId`.
 * Vé không có `showtimeId` chỉ gắn vào suất duy nhất nếu sự kiện có 1 suất;
 * khi có nhiều suất (hoặc không có suất), hiển thị một lần ở nhóm vé chung thay vì nhân bản sang mọi suất.
 */
export function associateTicketsForShowtimes(
  showtimes: ApprovalShowtime[],
  tickets: Record<string, unknown>[],
): AssociatedTickets {
  const byShowtimeIndex: Record<number, Record<string, unknown>[]> = {};
  showtimes.forEach((_, idx) => {
    byShowtimeIndex[idx] = [];
  });

  const indexById = new Map<string, number>();
  showtimes.forEach((st, idx) => {
    if (typeof st.id === "string" && st.id.trim()) {
      indexById.set(st.id.trim(), idx);
    }
  });

  const eventWideTickets: Record<string, unknown>[] = [];
  for (const ticket of tickets) {
    const rawShowtimeId = typeof ticket.showtimeId === "string" ? ticket.showtimeId.trim() : "";
    if (rawShowtimeId) {
      const targetIndex = indexById.get(rawShowtimeId);
      if (targetIndex !== undefined) {
        byShowtimeIndex[targetIndex].push(ticket);
      }
    } else if (showtimes.length === 1) {
      byShowtimeIndex[0].push(ticket);
    } else {
      eventWideTickets.push(ticket);
    }
  }

  return { byShowtimeIndex, eventWideTickets };
}

const TICKET_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Đang hoạt động",
  SOLD_OUT: "Hết vé",
  HIDDEN: "Đã ẩn",
  INACTIVE: "Tạm ngừng",
  UPCOMING: "Sắp mở bán",
  ENDED: "Ngừng bán online",
};

/** Chuyển mã trạng thái hạng vé từ backend sang khóa hiển thị thân thiện. */
export function resolveTicketStatusLabel(rawStatus: string): string {
  const normalized = rawStatus.trim().toUpperCase();
  return TICKET_STATUS_LABELS[normalized] ?? rawStatus.trim();
}

export type ShowtimeSaleState = "sold_out" | "ended" | "upcoming" | "on_sale" | "unknown";

export interface ShowtimeSummary {
  saleState: ShowtimeSaleState;
  tierCount: number;
  totalQuantity: number | null;
}

/** Tính trạng thái mở bán và tổng số vé thật của một suất diễn từ dữ liệu suất + hạng vé. */
export function computeShowtimeSummary(
  showtime: ApprovalShowtime,
  tickets: Record<string, unknown>[],
  now: Date = new Date(),
): ShowtimeSummary {
  const saleStartMs = parseValidTimestamp(showtime.saleStartTime);
  const saleEndMs = parseValidTimestamp(showtime.saleEndTime);
  const nowMs = now.getTime();

  let hasAvailableTickets = tickets.length === 0;
  let totalQuantity = 0;
  let hasNumericQuantity = false;

  for (const ticket of tickets) {
    if (isTicketInStock(ticket)) {
      hasAvailableTickets = true;
    }
    const qty = getInitialQuantity(ticket) ?? getRemainingQuantity(ticket);
    if (typeof qty === "number" && Number.isFinite(qty)) {
      totalQuantity += qty;
      hasNumericQuantity = true;
    }
  }

  let saleState: ShowtimeSaleState;
  if (tickets.length > 0 && !hasAvailableTickets) {
    saleState = "sold_out";
  } else if (saleEndMs !== null && nowMs > saleEndMs) {
    saleState = "ended";
  } else if (saleStartMs !== null && nowMs < saleStartMs) {
    saleState = "upcoming";
  } else if (tickets.length > 0 || saleStartMs !== null || saleEndMs !== null) {
    saleState = "on_sale";
  } else {
    saleState = "unknown";
  }

  return {
    saleState,
    tierCount: tickets.length,
    totalQuantity: hasNumericQuantity ? totalQuantity : null,
  };
}

export type SeatMapSummary =
  | { mode: "free" }
  | { mode: "seats"; total: number; free: number; reserved: number; zoneCount: number }
  | { mode: "zones"; zoneCount: number; capacity: number };

/** Tóm tắt số ghế trống / đã giữ (hoặc số khu vực) cho tiêu đề thẻ SeatMap mặc định đóng. */
export function summarizeSeatLayout(
  seatLayout: SeatLayoutApiResponse | null,
  parsedSeats: Seat[],
): SeatMapSummary {
  if (!seatLayout || (!seatLayout.draftJson && !(seatLayout.zones && seatLayout.zones.length > 0))) {
    return { mode: "free" };
  }
  const zoneCount = seatLayout.zones?.length ?? 0;
  if (parsedSeats.length > 0) {
    let free = 0;
    let reserved = 0;
    for (const seat of parsedSeats) {
      if (seat.status === "available" || seat.status === "accessible") {
        free += 1;
      } else {
        reserved += 1;
      }
    }
    return { mode: "seats", total: parsedSeats.length, free, reserved, zoneCount };
  }
  const capacity = (seatLayout.zones ?? []).reduce((sum, zone) => sum + (zone.capacity || 0), 0);
  return { mode: "zones", zoneCount, capacity };
}

export interface EventTimelineEntry {
  id: string;
  action: string;
  actor: string | null;
  decidedAt: string;
  reason?: string | null;
  notes?: string | null;
  fromStatus?: string | null;
  riskScore?: number;
  riskLevel?: string;
  rulesetVersion?: string | null;
  riskAttempt?: number;
  errorCode?: string;
}

const TECHNICAL_EVENT_ACTIONS = new Set(["RISK_QUEUED", "RISK_STARTED", "RISK_RECHECKED", "RISK_FAILED"]);

/**
 * Gộp lịch sử duyệt thật từ backend (`moderationHistory`) và kết quả SesiScan mới nhất (nếu hợp lệ),
 * sắp xếp mới nhất trước và tách riêng nhật ký kỹ thuật nếu có.
 */
export function buildEventModerationTimeline(
  moderationHistory: EventModerationHistoryEntry[] | undefined,
  riskScore: AiRiskScoreResponse | null,
): { milestones: EventTimelineEntry[]; technical: EventTimelineEntry[] } {
  const milestones: EventTimelineEntry[] = [];
  const technical: EventTimelineEntry[] = [];

  (moderationHistory ?? []).forEach((item, index) => {
    const decidedAt = item.decidedAt ?? "";
    const entry: EventTimelineEntry = {
      id: `history-${index}-${item.action}-${decidedAt}`,
      action: item.action,
      actor: item.actor ?? null,
      decidedAt,
      reason: item.reason ?? null,
      notes: item.notes ?? null,
      fromStatus: item.fromStatus ?? null,
    };
    if (TECHNICAL_EVENT_ACTIONS.has(item.action)) {
      technical.push(entry);
    } else {
      milestones.push(entry);
    }
  });

  if (
    riskScore
    && riskScore.coverage?.rules !== false
    && typeof riskScore.risk_score === "number"
    && Number.isFinite(riskScore.risk_score)
    && riskScore.assessed_at
    && parseValidTimestamp(riskScore.assessed_at) !== null
  ) {
    milestones.push({
      id: `sesiscan-${riskScore.assessment_id ?? riskScore.assessed_at}`,
      action: "RISK_COMPLETED",
      actor: "system:sesiscan",
      decidedAt: riskScore.assessed_at,
      riskScore: riskScore.risk_score,
      riskLevel: String(riskScore.risk_level),
      rulesetVersion: riskScore.ruleset_version ?? null,
    });
  }

  const byNewest = (left: EventTimelineEntry, right: EventTimelineEntry) => {
    const leftMs = parseValidTimestamp(left.decidedAt) ?? 0;
    const rightMs = parseValidTimestamp(right.decidedAt) ?? 0;
    return rightMs - leftMs;
  };

  milestones.sort(byNewest);
  technical.sort(byNewest);
  return { milestones, technical };
}
