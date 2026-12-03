import type { TFunction } from "i18next";
import type { AiRiskScoreResponse } from "@/types/ai";
import { normalizeApprovalEvents, type ApprovalEventRecord } from "@/utils/approvalModel";
import { resolveEventCreatedTimestamp } from "@/features/admin/events/eventApprovalHelpers";

export type ApprovalListStatus = "ALL" | "PENDING" | "UPDATE_PENDING" | "APPROVED" | "REJECTED";
export type ApprovalSortColumn = "title" | "eventDate" | "minPrice" | "risk" | "createdAt";
export type ApprovalSortDirection = "asc" | "desc";
export type ApprovalSortState =
  | { mode: "auto" }
  | { mode: "manual"; column: ApprovalSortColumn; direction: ApprovalSortDirection };

export type ApprovalRiskFilter = "" | "HIGH" | "MEDIUM" | "LOW" | "incomplete" | "unscored";

export interface ApprovalListFilters {
  status: ApprovalListStatus;
  query: string;
  category: string;
  location: string;
  risk: ApprovalRiskFilter;
  fromDate: string;
  toDate: string;
}

export type ApprovalListRecord = ApprovalEventRecord & {
  hasRealTitle: boolean;
};

export interface ApprovalStatusCounts {
  ALL: number;
  PENDING: number;
  UPDATE_PENDING: number;
  APPROVED: number;
  REJECTED: number;
}


function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function parseValidMs(value?: string | null): number | null {
  if (!value || typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Chuẩn hóa danh sách sự kiện kiểm duyệt từ API, loại bỏ bản nháp (`DRAFT`),
 * giữ thông tin tiêu đề thật và tổng hợp số lượng theo trạng thái trước khi lọc.
 */
export function normalizeApprovalList(raw: Record<string, unknown>[]): {
  events: ApprovalListRecord[];
  counts: ApprovalStatusCounts;
} {
  const realTitleById = new Map<string, boolean>();
  for (const item of raw) {
    if (typeof item.id === "string" && item.id.trim()) {
      realTitleById.set(item.id, typeof item.title === "string" && item.title.trim().length > 0);
    }
  }

  const normalized = normalizeApprovalEvents(raw);
  const events: ApprovalListRecord[] = [];
  const counts: ApprovalStatusCounts = {
    ALL: 0,
    PENDING: 0,
    UPDATE_PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
  };

  for (const item of normalized) {
    const status = String(item.eventApprovalStatus || "PENDING").trim().toUpperCase();
    if (status === "DRAFT") continue;

    const record: ApprovalListRecord = {
      ...item,
      eventApprovalStatus: status,
      hasRealTitle: realTitleById.get(item.id) ?? Boolean(item.title?.trim()),
    };
    events.push(record);
    counts.ALL += 1;
    if (status === "PENDING") counts.PENDING += 1;
    else if (status === "UPDATE_PENDING") counts.UPDATE_PENDING += 1;
    else if (status === "APPROVED") counts.APPROVED += 1;
    else if (status === "REJECTED") counts.REJECTED += 1;
  }

  return { events, counts };
}

/**
 * Đọc giá vé thấp nhất hợp lệ: giữ nguyên `0` (miễn phí), trả về `null` khi thiếu hoặc không hợp lệ.
 */
export function resolveMinPrice(event: ApprovalEventRecord): number | null {
  const raw = (event as unknown as { minPrice?: unknown }).minPrice;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/** Lấy tên địa điểm hiển thị ưu tiên `locationName`, sau đó `city` hoặc `address`. */
export function getEventLocation(event: ApprovalEventRecord): string {
  return (event.locationName || event.city || event.address || "").trim();
}

/** Trích xuất khoảng thời gian bắt đầu / kết thúc hợp lệ từ các suất diễn hoặc cấp sự kiện. */
export function extractScheduleBounds(event: ApprovalEventRecord): {
  startMs: number | null;
  endMs: number | null;
} {
  let minStart: number | null = null;
  let maxEnd: number | null = null;

  for (const showtime of event.showtimes ?? []) {
    const s = parseValidMs(showtime.startTime);
    const e = parseValidMs(showtime.endTime);
    if (s !== null && (minStart === null || s < minStart)) {
      minStart = s;
    }
    if (e !== null && (maxEnd === null || e > maxEnd)) {
      maxEnd = e;
    }
  }

  if (minStart !== null) {
    return {
      startMs: minStart,
      endMs: maxEnd !== null && maxEnd > minStart ? maxEnd : null,
    };
  }

  const topStart = parseValidMs(event.startTime);
  const topEnd = parseValidMs(event.endTime);
  return {
    startMs: topStart,
    endMs: topStart !== null && topEnd !== null && topEnd > topStart ? topEnd : null,
  };
}

function formatTimeHm(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatDayMonth(date: Date, locale: string): string {
  if (locale.startsWith("en")) {
    return `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`;
  }
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}

function formatFullDate(date: Date, locale: string): string {
  return `${formatDayMonth(date, locale)}/${date.getFullYear()}`;
}

function isMidnight(date: Date): boolean {
  return date.getHours() === 0 && date.getMinutes() === 0;
}

/**
 * Định dạng thời gian diễn ra dễ đọc cho cả sự kiện trong ngày, nhiều ngày và giao thừa/khác năm.
 */
export function formatEventSchedule(event: ApprovalEventRecord, locale: string): string | null {
  const { startMs, endMs } = extractScheduleBounds(event);
  if (startMs !== null) {
    const start = new Date(startMs);
    if (endMs !== null) {
      const end = new Date(endMs);
      const sameDay =
        start.getFullYear() === end.getFullYear() &&
        start.getMonth() === end.getMonth() &&
        start.getDate() === end.getDate();

      if (sameDay) {
        return `${formatTimeHm(start)} – ${formatTimeHm(end)}, ${formatFullDate(start, locale)}`;
      }
      if (start.getFullYear() !== end.getFullYear()) {
        return `${formatTimeHm(start)} ${formatFullDate(start, locale)} – ${formatTimeHm(end)} ${formatFullDate(end, locale)}`;
      }
      if (isMidnight(start) && isMidnight(end)) {
        return `${formatDayMonth(start, locale)} – ${formatFullDate(end, locale)}`;
      }
      return `${formatTimeHm(start)} ${formatDayMonth(start, locale)} – ${formatTimeHm(end)} ${formatFullDate(end, locale)}`;
    }
    return `${formatTimeHm(start)}, ${formatFullDate(start, locale)}`;
  }

  const rawSummary = typeof event.datesSummary === "string"
    ? event.datesSummary.replace(/\s*Tháng\s*0?/gi, "/").trim()
    : "";
  return rawSummary || null;
}

/** Lấy mốc thời gian tạo hồ sơ thật (`Event.createdAt` được backend trả qua `submittedAt`). */
export function getCreatedTimestampMs(event: ApprovalEventRecord): number | null {
  const raw = resolveEventCreatedTimestamp(event);
  return parseValidMs(raw);
}

/** Lấy khóa ngày lịch địa phương `YYYY-MM-DD` phục vụ lọc khoảng ngày tạo hồ sơ. */
export function getCreatedDateKey(event: ApprovalEventRecord): string | null {
  const ms = getCreatedTimestampMs(event);
  if (ms === null) return null;
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Định dạng thời điểm tạo hồ sơ theo locale; trả về `null` nếu thiếu hoặc không hợp lệ. */
export function formatCreatedTimestamp(event: ApprovalEventRecord, locale: string): string | null {
  const ms = getCreatedTimestampMs(event);
  if (ms === null) return null;
  const date = new Date(ms);
  return `${formatTimeHm(date)} ${formatFullDate(date, locale)}`;
}

/** Xác định cột và chiều sắp xếp hiệu lực (ở trạng thái `PENDING` mặc định ưu tiên rủi ro giảm dần). */
export function resolveEffectiveSort(
  sortState: ApprovalSortState,
  activeStatus: ApprovalListStatus,
): { column: ApprovalSortColumn; direction: ApprovalSortDirection } {
  if (sortState.mode === "manual") {
    return { column: sortState.column, direction: sortState.direction };
  }
  if (activeStatus === "PENDING") {
    return { column: "risk", direction: "desc" };
  }
  return { column: "createdAt", direction: "desc" };
}

function compareNullableNumbers(
  left: number | null | undefined,
  right: number | null | undefined,
  direction: ApprovalSortDirection,
): number {
  const leftValid = typeof left === "number" && Number.isFinite(left);
  const rightValid = typeof right === "number" && Number.isFinite(right);
  if (!leftValid && !rightValid) return 0;
  if (!leftValid) return 1;
  if (!rightValid) return -1;
  return direction === "asc" ? left - right : right - left;
}

function compareNullableStrings(
  left: string | null | undefined,
  right: string | null | undefined,
  direction: ApprovalSortDirection,
): number {
  const leftText = left?.trim() ?? "";
  const rightText = right?.trim() ?? "";
  if (!leftText && !rightText) return 0;
  if (!leftText) return 1;
  if (!rightText) return -1;
  const result = leftText.localeCompare(rightText, "vi");
  return direction === "asc" ? result : -result;
}

/**
 * Lọc và sắp xếp trên toàn bộ tập dữ liệu đã tải trước khi phân trang.
 * Giá trị thiếu/không hợp lệ luôn được đẩy xuống cuối ở cả hai chiều tăng/giảm.
 */
export function filterAndSortApprovalEvents(
  events: ApprovalListRecord[],
  filters: ApprovalListFilters,
  riskMap: Record<string, AiRiskScoreResponse>,
  sortState: ApprovalSortState,
): ApprovalListRecord[] {
  const phrase = filters.query.trim().toLocaleLowerCase();
  const matching = events.filter((event) => {
    const status = String(event.eventApprovalStatus || "PENDING").toUpperCase();
    if (filters.status !== "ALL" && status !== filters.status) return false;
    if (filters.category && (event.categoryName ?? "").trim() !== filters.category) return false;
    if (filters.location && getEventLocation(event) !== filters.location) return false;

    if (phrase) {
      const haystack = `${event.hasRealTitle ? event.title : ""} ${event.organizerName ?? ""} ${getEventLocation(event)} ${event.categoryName ?? ""}`
        .toLocaleLowerCase();
      if (!haystack.includes(phrase)) return false;
    }

    if (filters.fromDate || filters.toDate) {
      const dateKey = getCreatedDateKey(event);
      if (!dateKey) return false;
      if (filters.fromDate && dateKey < filters.fromDate) return false;
      if (filters.toDate && dateKey > filters.toDate) return false;
    }

    if (filters.risk) {
      const assessment = riskMap[String(event.id)];
      if (filters.risk === "unscored") {
        if (assessment) return false;
      } else if (filters.risk === "incomplete") {
        if (!assessment || assessment.complete !== false) return false;
      } else if (assessment?.risk_level !== filters.risk) {
        return false;
      }
    }

    return true;
  });

  const { column, direction } = resolveEffectiveSort(sortState, filters.status);

  return [...matching].sort((a, b) => {
    let primary: number;
    if (column === "title") {
      primary = compareNullableStrings(
        a.hasRealTitle ? a.title : null,
        b.hasRealTitle ? b.title : null,
        direction,
      );
    } else if (column === "eventDate") {
      primary = compareNullableNumbers(
        extractScheduleBounds(a).startMs,
        extractScheduleBounds(b).startMs,
        direction,
      );
    } else if (column === "minPrice") {
      primary = compareNullableNumbers(resolveMinPrice(a), resolveMinPrice(b), direction);
    } else if (column === "risk") {
      primary = compareNullableNumbers(
        riskMap[String(a.id)]?.risk_score,
        riskMap[String(b.id)]?.risk_score,
        direction,
      );
    } else {
      primary = compareNullableNumbers(getCreatedTimestampMs(a), getCreatedTimestampMs(b), direction);
    }

    if (primary !== 0) return primary;

    const createdTie = compareNullableNumbers(getCreatedTimestampMs(a), getCreatedTimestampMs(b), "desc");
    if (createdTie !== 0) return createdTie;

    const eventDateTie = compareNullableNumbers(
      extractScheduleBounds(a).startMs,
      extractScheduleBounds(b).startMs,
      "desc",
    );
    if (eventDateTie !== 0) return eventDateTie;

    return String(a.id).localeCompare(String(b.id));
  });
}

export function getApprovalStatusText(status: string, t: TFunction): string {
  const normalized = status.toUpperCase();
  if (normalized === "PENDING") return t("Chờ duyệt mới");
  if (normalized === "UPDATE_PENDING") return t("Cần xem xét cập nhật");
  if (normalized === "APPROVED") return t("Đã duyệt");
  if (normalized === "REJECTED") return t("Bị từ chối");
  return normalized || t("Chưa cập nhật");
}

function getRiskLevelText(assessment: AiRiskScoreResponse | undefined, t: TFunction): string {
  if (!assessment) return t("ai.risk.unscored");
  const level = String(assessment.risk_level || "").toUpperCase();
  if (level === "LOW" && assessment.complete === false) return t("ai.risk.lowIncomplete");
  if (level === "HIGH" || level === "MEDIUM" || level === "LOW") {
    const label = t(`ai.risk.level.${level}`);
    return assessment.complete === false ? `${label} (${t("chưa đủ lớp")})` : label;
  }
  return t("ai.risk.unscored");
}

/**
 * Tạo bảng dữ liệu xuất Excel từ toàn bộ danh sách đã lọc và sắp xếp (không chứa ID/URL nội bộ).
 */
export function buildApprovalExportRows(
  events: ApprovalListRecord[],
  riskMap: Record<string, AiRiskScoreResponse>,
  t: TFunction,
  locale: string,
  numberFormatter: Intl.NumberFormat,
): (string | number)[][] {
  const header: (string | number)[] = [
    t("STT"),
    t("Tên sự kiện"),
    t("Ban tổ chức"),
    t("Thể loại"),
    t("Địa điểm"),
    t("Thời gian diễn ra"),
    t("Thời điểm tạo hồ sơ"),
    t("Giá vé từ"),
    t("Điểm rủi ro"),
    t("Mức rủi ro"),
    t("Trạng thái duyệt"),
  ];

  const rows = events.map((event, index): (string | number)[] => {
    const title = event.hasRealTitle ? event.title : t("Sự kiện chưa đặt tên");
    const organizer = event.organizerName?.trim() || t("Chưa cập nhật");
    const category = event.categoryName?.trim() || t("Chưa cập nhật");
    const location = getEventLocation(event) || t("Chưa cập nhật");
    const schedule = formatEventSchedule(event, locale) ?? t("Chưa cập nhật");
    const createdAt = formatCreatedTimestamp(event, locale) ?? t("Chưa rõ");
    const minPrice = resolveMinPrice(event);
    const priceLabel =
      minPrice === null
        ? t("Chưa cập nhật")
        : minPrice === 0
          ? t("Miễn phí")
          : `${numberFormatter.format(minPrice)} đ`;
    const assessment = riskMap[String(event.id)];
    const riskScore: string | number =
      assessment && typeof assessment.risk_score === "number" && Number.isFinite(assessment.risk_score)
        ? assessment.risk_score
        : t("ai.risk.unscored");
    const riskLevel = getRiskLevelText(assessment, t);
    const approvalStatus = getApprovalStatusText(String(event.eventApprovalStatus || "PENDING"), t);

    return [
      index + 1,
      title,
      organizer,
      category,
      location,
      schedule,
      createdAt,
      priceLabel,
      riskScore,
      riskLevel,
      approvalStatus,
    ];
  });

  return [header, ...rows];
}
