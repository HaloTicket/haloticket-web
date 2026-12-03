import type {
  AdminEventReport,
  EventReportFilters,
  EventReportRow,
  ReportTabKey,
  ReportTimelinePoint,
  SortDirection,
} from "@/services/adminReportsApi";
import axios from "axios";

/**
 * Ngày hôm nay theo múi giờ Asia/Ho_Chi_Minh, dạng `yyyy-MM-dd`.
 */
export function hcmToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (name: string) => parts.find((part) => part.type === name)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

/**
 * Dịch một ngày `yyyy-MM-dd` đi một số ngày (âm là lùi).
 */
export function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

/** Kiểm tra khoảng báo cáo hợp lệ: cả hai ngày đúng định dạng và có thật, `from` không sau `to`, và dưới 366 ngày. */
export function isValidReportPeriod(from: string, to: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return false;
  const parse = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.toISOString().slice(0, 10) === value ? date : null;
  };
  const start = parse(from);
  const end = parse(to);
  return Boolean(start && end && (end.getTime() - start.getTime()) / 86_400_000 < 366);
}

/**
 * Đọc bộ lọc báo cáo từ query của URL; mặc định là 30 ngày gần nhất, sắp xếp theo doanh thu, trang 1, kích thước trang 10.
 */
export function filtersFromSearch(search: string, today = hcmToday()): EventReportFilters {
  const params = new URLSearchParams(search);
  const to = params.get("to") || today;
  const from = params.get("from") || shiftDate(to, -29);
  const sort = params.get("sort");
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  return {
    from,
    to,
    q: params.get("q") || undefined,
    categoryId: params.get("categoryId") || undefined,
    organizerId: params.get("organizerId") || undefined,
    status: params.get("status") || undefined,
    sort: sort === "orders" || sort === "tickets" || sort === "title" ? sort : "revenue",
    page,
    size: [10, 20, 50].includes(Number(params.get("size"))) ? Number(params.get("size")) : 10,
  };
}

/** Tạo chuỗi query từ bộ lọc (v1), bỏ các giá trị rỗng. */
export function reportQuery(filters: EventReportFilters): string {
  const params = new URLSearchParams();
  (Object.entries(filters) as [keyof EventReportFilters, EventReportFilters[keyof EventReportFilters]][]).forEach(
    ([key, value]) => {
      if (value != null && value !== "") params.set(key, String(value));
    },
  );
  return params.toString();
}

export function reportScopeKey(filters: EventReportFilters, eventId?: string): string {
  const params = new URLSearchParams();
  for (const key of ["from", "to", "q", "categoryId", "organizerId", "status"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (eventId) params.set("eventId", eventId);
  return params.toString();
}

export type ReportPreset = "7d" | "30d" | "90d" | "custom";
export type TimelineGranularity = "day" | "week" | "month";

export interface SharedReportUrlState {
  tab: ReportTabKey;
  from: string;
  to: string;
  preset: ReportPreset;
  q: string;
  organizerId: string;
  categoryId: string;
  eventId: string;
  status: string;
  location: string;
  paymentMethod: string;
  ticketTypeId: string;
  showtimeId: string;
  gate: string;
  minAmount: string;
  maxAmount: string;
  includeUpcoming: boolean;
  sort: string;
  dir: SortDirection;
  page: number;
  size: number;
}

const VALID_TABS: ReadonlySet<string> = new Set<ReportTabKey>([
  "overview",
  "revenue",
  "tickets",
  "orders",
  "events",
  "checkin",
]);

export function defaultSortForTab(tab: ReportTabKey): { sort: string; dir: SortDirection } {
  switch (tab) {
    case "revenue":
      return { sort: "grossRevenue", dir: "desc" };
    case "tickets":
      return { sort: "soldQuantity", dir: "desc" };
    case "orders":
      return { sort: "createdAt", dir: "desc" };
    case "checkin":
      return { sort: "checkinRate", dir: "desc" };
    case "events":
    case "overview":
    default:
      return { sort: "revenue", dir: "desc" };
  }
}

export function parseReportTab(value: string | null): ReportTabKey {
  return value && VALID_TABS.has(value) ? (value as ReportTabKey) : "overview";
}

export function detectPeriodPreset(from: string, to: string, today = hcmToday()): ReportPreset {
  if (to !== today) return "custom";
  if (from === shiftDate(today, -6)) return "7d";
  if (from === shiftDate(today, -29)) return "30d";
  if (from === shiftDate(today, -89)) return "90d";
  return "custom";
}

export function parseReportStateFromSearch(search: string, today = hcmToday()): SharedReportUrlState {
  const params = new URLSearchParams(search);
  const tab = parseReportTab(params.get("tab"));
  const to = params.get("to") || today;
  const from = params.get("from") || shiftDate(to, -29);
  const rawPreset = params.get("preset");
  const preset: ReportPreset =
    rawPreset === "7d" || rawPreset === "30d" || rawPreset === "90d" || rawPreset === "custom"
      ? rawPreset
      : detectPeriodPreset(from, to, today);
  const fallbackSort = defaultSortForTab(tab);
  const requestedPage = Number(params.get("page"));
  const requestedSize = Number(params.get("size"));
  return {
    tab,
    from,
    to,
    preset,
    q: params.get("q") || "",
    organizerId: params.get("organizerId") || "",
    categoryId: params.get("categoryId") || "",
    eventId: params.get("eventId") || "",
    status: params.get("status") || "",
    location: params.get("location") || "",
    paymentMethod: params.get("paymentMethod") || "",
    ticketTypeId: params.get("ticketTypeId") || "",
    showtimeId: params.get("showtimeId") || "",
    gate: params.get("gate") || "",
    minAmount: params.get("minAmount") || "",
    maxAmount: params.get("maxAmount") || "",
    includeUpcoming: params.get("includeUpcoming") === "true",
    sort: params.get("sort") || fallbackSort.sort,
    dir: params.get("dir") === "asc" ? "asc" : params.get("dir") === "desc" ? "desc" : fallbackSort.dir,
    page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    size: [5, 10, 20, 50].includes(requestedSize) ? requestedSize : 10,
  };
}

export function buildReportSearchQuery(state: SharedReportUrlState): string {
  const params = new URLSearchParams();
  params.set("tab", state.tab);
  params.set("from", state.from);
  params.set("to", state.to);
  if (state.preset !== "30d") params.set("preset", state.preset);
  const optionalKeys = [
    "q",
    "organizerId",
    "categoryId",
    "eventId",
    "status",
    "location",
    "paymentMethod",
    "ticketTypeId",
    "showtimeId",
    "gate",
    "minAmount",
    "maxAmount",
  ] as const;
  for (const key of optionalKeys) {
    if (state[key]) params.set(key, state[key]);
  }
  if (state.includeUpcoming) params.set("includeUpcoming", "true");
  const def = defaultSortForTab(state.tab);
  if (state.sort && state.sort !== def.sort) params.set("sort", state.sort);
  if (state.dir !== def.dir) params.set("dir", state.dir);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.size !== 10) params.set("size", String(state.size));
  return params.toString();
}

export function summarizeTimeline(
  points: ReportTimelinePoint[],
  metric: "revenue" | "orders" | "tickets",
  grouping: "day" | "week" | "month",
): Array<{ date: string; value: number }> {
  return groupTimelineSeries(points, grouping, (point) => ({ value: point[metric] })).map((p) => ({
    date: p.bucket,
    value: p.value,
  }));
}

/**
 * Gom nhóm chuỗi thời gian theo Ngày, Tuần (thứ 2 đầu tuần) hoặc Tháng (yyyy-MM) bằng cộng tổng chính xác các cột số.
 */
export function groupTimelineSeries<T extends { date: string }, K extends string>(
  points: T[],
  granularity: TimelineGranularity,
  extract: (point: T) => Record<K, number>,
): Array<Record<K, number> & { bucket: string }> {
  if (granularity === "day") {
    return points.map((p) => ({ bucket: p.date, ...extract(p) }));
  }
  const buckets = new Map<string, Record<string, number>>();
  for (const point of points) {
    const [year, month, day] = point.date.split("-").map(Number);
    let key: string;
    if (granularity === "month") {
      key = `${year}-${String(month).padStart(2, "0")}`;
    } else {
      const date = new Date(Date.UTC(year, month - 1, day));
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      key = date.toISOString().slice(0, 10);
    }
    const existing = buckets.get(key) ?? {};
    const values = extract(point);
    for (const [k, v] of Object.entries(values)) {
      existing[k] = (existing[k] ?? 0) + Number(v || 0);
    }
    buckets.set(key, existing);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, values]) => ({ bucket, ...values }) as Record<K, number> & { bucket: string });
}

export function formatReportDate(value: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : "—";
}

export function formatReportPeriod(from: string, to: string): string {
  return `${formatReportDate(from)} — ${formatReportDate(to)}`;
}

export function formatTimelineBucket(bucket: string, granularity: TimelineGranularity): string {
  if (!bucket) return "";
  if (granularity === "month" && /^\d{4}-\d{2}$/.test(bucket)) {
    const [y, m] = bucket.split("-");
    return `${m}/${y}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) {
    return formatReportDate(bucket);
  }
  return bucket;
}

/** Phần trăm thay đổi so với kỳ trước; `null` khi kỳ trước bằng 0 vì không có cơ sở so sánh. */
export function percentageChange(current: number, previous: number): number | null {
  return previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100;
}

/** Định dạng số tiền VND, không có phần thập phân, theo ngôn ngữ cho trước. */
export function money(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

/** Định dạng một số theo ngôn ngữ cho trước. */
export function number(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** Định dạng tỷ lệ phần trăm an toàn (`—` khi `null` hoặc `NaN`). */
export function formatPercent(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;
}

/** Định dạng khoảng ngày diễn ra sự kiện (LocalDateTime ISO từ backend). */
export function formatEventSchedule(startTime?: string | null, endTime?: string | null): string {
  if (!startTime) return "—";
  const fmt = (raw: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatReportDate(raw);
    const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(raw) ? raw : `${raw}+07:00`);
    return Number.isFinite(date.getTime()) ? formatReportDate(hcmToday(date)) : "—";
  };
  const startStr = fmt(startTime);
  if (!endTime) return startStr;
  const endStr = fmt(endTime);
  return startStr === endStr || endStr === "—" ? startStr : `${startStr} — ${endStr}`;
}

export function safeCsvCell(value: unknown): string {
  let text = String(value ?? "");
  let first = 0;
  while (first < text.length && (text.charCodeAt(first) <= 0x20 || /\s/u.test(text[first]))) first += 1;
  if (typeof value === "string" && /[-=+@]/.test(text[first] ?? "")) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export const REPORT_COLUMNS: Array<{ key: keyof EventReportRow; label: string }> = [
  { key: "eventId", label: "Event ID" }, { key: "title", label: "Event" }, { key: "organizer", label: "Organizer" },
  { key: "category", label: "Category" }, { key: "status", label: "Status" }, { key: "orders", label: "Paid orders" },
  { key: "tickets", label: "Tickets sold" }, { key: "revenue", label: "Ticket revenue (VND)" },
];

export function buildExportMetadata(
  report: Pick<AdminEventReport, "from" | "to" | "timezone" | "completeness" | "warnings" | "generatedAt">,
  filters: EventReportFilters,
): unknown[][] {
  return [
    ["Period", `${report.from} – ${report.to}`],
    ["Timezone", report.timezone],
    ["Generated at", report.generatedAt],
    ["Data completeness", report.completeness],
    ["Warnings", report.warnings.join("; ")],
    ["Revenue definition", "Gross original ticket payments before refunds; excludes platform fees and resale transactions"],
    ["Event scope", "APPROVED, LIVE, COMPLETED"],
    ["Search", filters.q ?? ""],
    ["Category ID", filters.categoryId ?? ""],
    ["Organizer ID", filters.organizerId ?? ""],
    ["Status", filters.status ?? ""],
    ["Sort", filters.sort],
    [],
  ];
}

export const REPORT_COLUMNS_VI = [
  { key: "index", label: "STT" },
  { key: "eventId", label: "Mã sự kiện" },
  { key: "title", label: "Tên sự kiện" },
  { key: "organizer", label: "Nhà tổ chức" },
  { key: "category", label: "Thể loại" },
  { key: "status", label: "Trạng thái" },
  { key: "orders", label: "Đơn đã thanh toán" },
  { key: "tickets", label: "Vé đã bán" },
  { key: "revenue", label: "Doanh thu vé (VNĐ)" },
];

export function buildVietnameseReportExport(
  report: Pick<AdminEventReport, "from" | "to" | "summary" | "generatedAt">,
  filters: EventReportFilters,
  rows: EventReportRow[],
  filterNames?: {
    categoryName?: string;
    organizerName?: string;
  },
): unknown[][] {
  const sortLabels: Record<string, string> = {
    revenue: "Doanh thu",
    orders: "Đơn hàng",
    tickets: "Vé đã bán",
    title: "Tên sự kiện",
  };
  const statusMap: Record<string, string> = {
    APPROVED: "Đã duyệt",
    LIVE: "Đang diễn ra",
    COMPLETED: "Đã kết thúc",
    CANCELLED: "Đã hủy",
    REJECTED: "Từ chối",
    DRAFT: "Bản nháp",
  };
  const activeFilters = [
    filters.q ? `Tìm kiếm: "${filters.q}"` : "",
    filterNames?.categoryName ? `Thể loại: ${filterNames.categoryName}` : filters.categoryId ? `Mã thể loại: ${filters.categoryId}` : "Thể loại: Tất cả",
    filterNames?.organizerName ? `Nhà tổ chức: ${filterNames.organizerName}` : filters.organizerId ? `Mã nhà tổ chức: ${filters.organizerId}` : "Nhà tổ chức: Tất cả",
    filters.status ? `Trạng thái: ${statusMap[filters.status] || filters.status}` : "Trạng thái: Tất cả",
    filters.sort ? `Sắp xếp: ${sortLabels[filters.sort] || filters.sort}` : "",
  ].filter(Boolean).join(" | ");

  const metadata: unknown[][] = [
    ["BÁO CÁO THỐNG KÊ VÀ DOANH THU SỰ KIỆN - HALOTICKET"],
    ["Kỳ báo cáo:", formatReportPeriod(report.from, report.to)],
    ["Thời gian xuất:", formatHcmInstant(new Date().toISOString())],
    ["Múi giờ:", "Asia/Ho_Chi_Minh (UTC+7)"],
    ["Bộ lọc áp dụng:", activeFilters || "Mặc định"],
    [],
    ["TỔNG QUAN SỐ LIỆU TOÀN KỲ (THEO BỘ LỌC)"],
    ["Tổng doanh thu vé (VNĐ):", report.summary?.revenue ?? 0],
    ["Tổng số đơn đã thanh toán:", report.summary?.orders ?? 0],
    ["Tổng số vé đã bán:", report.summary?.tickets ?? 0],
    ["Số sự kiện phát sinh bán vé:", report.summary?.eventsWithSales ?? 0],
    [],
    ["STT", "Mã sự kiện", "Tên sự kiện", "Nhà tổ chức", "Thể loại", "Trạng thái", "Đơn đã thanh toán", "Vé đã bán", "Doanh thu vé (VNĐ)"],
  ];

  let totalOrders = 0;
  let totalTickets = 0;
  let totalRevenue = 0;
  const dataRows: unknown[][] = rows.map((row, idx) => {
    const orders = Number(row.orders) || 0;
    const tickets = Number(row.tickets) || 0;
    const revenue = Number(row.revenue) || 0;
    totalOrders += orders;
    totalTickets += tickets;
    totalRevenue += revenue;
    return [
      idx + 1,
      row.eventId,
      row.title || "Sự kiện không có tên",
      row.organizer || "N/A",
      row.category || "N/A",
      statusMap[row.status] || row.status,
      orders,
      tickets,
      revenue,
    ];
  });
  return [...metadata, ...dataRows, ["", "TỔNG CỘNG", "", "", "", "", totalOrders, totalTickets, totalRevenue]];
}

const reportDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Định dạng ngày và giờ theo múi giờ Asia/Ho_Chi_Minh. */
export function formatHcmInstant(value: string): string {
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}+07:00`);
  return Number.isFinite(date.getTime()) ? reportDateTimeFormatter.format(date) : "—";
}

export function reportRequestError(error: unknown, exporting = false): string {
  if (axios.isAxiosError(error) && error.response?.status === 422) {
    const data: unknown = error.response.data;
    if (typeof data === "string" && data.trim()) return data;
    if (data && typeof data === "object") {
      const payload = data as Record<string, unknown>;
      for (const key of ["message", "detail"]) if (typeof payload[key] === "string") return payload[key] as string;
    }
    return exporting
      ? "Báo cáo vượt quá giới hạn 10.000 dòng. Vui lòng thu hẹp bộ lọc trước khi xuất."
      : "Dữ liệu trong kỳ vượt giới hạn tổng hợp. Vui lòng thu hẹp khoảng thời gian.";
  }
  if (axios.isAxiosError(error) && error.response?.data && typeof error.response.data === "object") {
    const payload = error.response.data as Record<string, unknown>;
    for (const key of ["message", "detail"]) if (typeof payload[key] === "string") return payload[key] as string;
  }
  if (error instanceof Error && /10000 row limit|10,000 events/i.test(error.message)) {
    return "Báo cáo vượt quá giới hạn 10.000 dòng. Vui lòng thu hẹp bộ lọc trước khi xuất.";
  }
  return "Không thể tải báo cáo sự kiện. Vui lòng thử lại.";
}
