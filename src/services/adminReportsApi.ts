import axiosClient from "@/services/axiosClient";

/** Tiêu chí sắp xếp báo cáo sự kiện: doanh thu, số đơn, số vé hoặc tên sự kiện. */
export type ReportSort = "revenue" | "orders" | "tickets" | "title";
/** Bộ lọc báo cáo sự kiện cũ (giữ tương thích chi tiết sự kiện & API v1). */
export interface EventReportFilters {
  from: string; to: string; q?: string; categoryId?: string; organizerId?: string;
  status?: string; sort: ReportSort; page: number; size: number; eventId?: string;
}
/** Số liệu tổng hợp của một kỳ: doanh thu, số đơn, số vé và số sự kiện có bán được vé. */
export interface ReportSummary { revenue: number; orders: number; tickets: number; eventsWithSales: number }
/** Một điểm trên biểu đồ theo thời gian (doanh thu, đơn, vé trong một ngày). */
export interface ReportTimelinePoint { date: string; revenue: number; orders: number; tickets: number }
/** Một dòng báo cáo cho từng sự kiện kèm doanh thu, số đơn và số vé. */
export interface EventReportRow {
  eventId: string; title: string; organizer: string; category: string; status: string;
  revenue: number; orders: number; tickets: number;
}
/** Một lựa chọn trong bộ lọc (mã và tên hiển thị). */
export interface ReportOption { id: string; name: string }
/** Kết quả báo cáo sự kiện của quản trị (v1). */
export interface AdminEventReport {
  from: string; to: string; timezone: "Asia/Ho_Chi_Minh"; generatedAt: string;
  completeness: "COMPLETE" | "PARTIAL"; warnings: string[];
  summary: ReportSummary; previous: ReportSummary; timeline: ReportTimelinePoint[];
  rows: EventReportRow[]; page: number; size: number; totalElements: number; totalPages: number;
  options: { categories: ReportOption[]; organizers: ReportOption[]; statuses: string[] };
}

const endpoint = "/events/admin/reports";
/** Lấy một trang báo cáo sự kiện theo bộ lọc (API v1). */
export async function getAdminEventReports(filters: EventReportFilters, signal?: AbortSignal): Promise<AdminEventReport> {
  const response = await axiosClient.get<AdminEventReport>(endpoint, { params: filters, signal });
  return response as unknown as AdminEventReport;
}

/** Lấy toàn bộ các dòng báo cáo để xuất file (API v1). */
export async function getAllAdminEventReportRows(filters: EventReportFilters, signal?: AbortSignal): Promise<AdminEventReport> {
  const scope: Partial<EventReportFilters> = { ...filters };
  delete scope.page;
  delete scope.size;
  const response = await axiosClient.get<AdminEventReport>(`${endpoint}/export`, {
    params: scope, signal,
  });
  return response as unknown as AdminEventReport;
}

// ============================================================================
// API 6 TAB MỚI (/overview, /revenue, /tickets, /orders, /events, /checkin)
// ============================================================================

export type ReportTabKey = "overview" | "revenue" | "tickets" | "orders" | "events" | "checkin";
export type SortDirection = "asc" | "desc";

export interface DependentOption { id: string; name: string; eventId: string }

export interface CommonReportOptions {
  categories: ReportOption[];
  organizers: ReportOption[];
  statuses: string[];
  events: ReportOption[];
  locations: string[];
  paymentMethods: string[];
  ticketTypes: DependentOption[];
  showtimes: DependentOption[];
  gates: string[];
}

export interface BaseReportMeta {
  from: string;
  to: string;
  timezone: "Asia/Ho_Chi_Minh" | string;
  generatedAt: string;
  completeness: "COMPLETE" | "PARTIAL";
  warnings: string[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  options: CommonReportOptions;
}

export interface OverviewEventRow {
  eventId: string;
  title: string;
  thumbnailUrl?: string | null;
  organizer: string;
  category: string;
  locationName?: string | null;
  city?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status: string;
  orders: number;
  tickets: number;
  revenue: number;
}

export interface OverviewReportResponse extends BaseReportMeta {
  summary: ReportSummary;
  previous: ReportSummary;
  timeline: ReportTimelinePoint[];
  topEvents: Array<{ eventId: string; title: string; revenue: number; orders: number; tickets: number }>;
  rows: OverviewEventRow[];
}

export interface RevenueSummary {
  grossRevenue: number;
  refundAmount: number;
  netRevenue: number;
  platformFee: number | null;
  reconciledEventCount: number;
  totalScopedEvents: number;
}

export interface RevenueTimelinePoint {
  date: string;
  grossRevenue: number;
  refundAmount: number;
  netRevenue: number;
}

export interface CategoryRevenueShare {
  categoryId: string;
  categoryName: string;
  grossRevenue: number;
  netRevenue: number;
  sharePercent: number;
}

export interface RevenueEventRow {
  eventId: string;
  title: string;
  thumbnailUrl?: string | null;
  category: string;
  organizer: string;
  status: string;
  grossRevenue: number;
  refundAmount: number;
  netRevenue: number;
  platformFee: number | null;
  organizerPayable: number | null;
  reconciliationStatus: "RECONCILED" | "UNRECONCILED";
}

export interface RevenueReportResponse extends BaseReportMeta {
  summary: RevenueSummary;
  previous: RevenueSummary;
  timeline: RevenueTimelinePoint[];
  byCategory: CategoryRevenueShare[];
  rows: RevenueEventRow[];
}

export interface TicketsSummary {
  openedTickets: number;
  soldTickets: number;
  periodSoldTickets: number;
  previousPeriodSoldTickets: number;
  heldTickets: number;
  availableTickets: number;
  issuedTickets: number;
  revokedTickets: number;
  salesRate: number | null;
}

export interface TicketTimelinePoint {
  date: string;
  ticketsSold: number;
  byTicketType: Record<string, number>;
}

export interface TicketTypeLegendItem {
  ticketTypeId: string;
  name: string;
  eventId: string;
  eventTitle: string;
}

export interface EventTicketPerformance {
  eventId: string;
  title: string;
  openedTickets: number;
  soldTickets: number;
  availableTickets: number;
  salesRate: number | null;
}

export interface TicketSalesRow {
  ticketTypeId: string;
  eventId: string;
  showtimeId?: string | null;
  eventTitle: string;
  eventThumbnail?: string | null;
  category: string;
  organizer: string;
  tierName: string;
  price: number;
  openedQuantity: number;
  soldQuantity: number;
  periodSoldQuantity: number;
  heldQuantity: number;
  availableQuantity: number;
  revokedQuantity: number;
  salesRate: number | null;
  initialQuantityKnown: boolean;
  hasStockDiscrepancy: boolean;
}

export interface TicketsReportResponse extends BaseReportMeta {
  snapshotAt: string;
  summary: TicketsSummary;
  timeline: TicketTimelinePoint[];
  ticketTypeLegend: TicketTypeLegendItem[];
  byEvent: EventTicketPerformance[];
  rows: TicketSalesRow[];
}

export interface OrdersSummary {
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  cancelledOrRefundedOrders: number;
  cancelledOrders: number;
  expiredOrders: number;
  refundedOrders: number;
}

export interface OrdersTimelinePoint {
  date: string;
  paid: number;
  pending: number;
  cancelled: number;
  expired: number;
  refunded: number;
}

export interface OrderReportRow {
  bookingId: string;
  bookingCode: string;
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizer: string;
  showtimeId?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  tickets: number;
  totalAmount: number;
  paymentMethod?: string | null;
  status: string;
  createdAt: string;
  updatedAt?: string | null;
  items: Array<{ ticketTypeId: string; quantity: number; unitPrice: number }>;
}

export interface OrdersReportResponse extends BaseReportMeta {
  summary: OrdersSummary;
  previous: OrdersSummary;
  timeline: OrdersTimelinePoint[];
  byStatus: Array<{ status: string; count: number; sharePercent: number }>;
  byPaymentMethod: Array<{ method: string; count: number; amount: number; sharePercent: number }>;
  rows: OrderReportRow[];
}

export interface EventsSummary {
  totalEvents: number;
  onSaleEvents: number;
  completedEvents: number;
  eventsWithSales: number;
  previousEventsWithSales: number;
}

export interface EventRankingItem {
  eventId: string;
  title: string;
  revenue: number;
  tickets: number;
  orders: number;
  salesRate: number | null;
}

export interface EventComparisonRow {
  eventId: string;
  title: string;
  thumbnailUrl?: string | null;
  organizer: string;
  category: string;
  startTime?: string | null;
  endTime?: string | null;
  locationName?: string | null;
  city?: string | null;
  status: string;
  orders: number;
  tickets: number;
  revenue: number;
  openedTickets: number;
  soldTicketsTotal: number;
  salesRate: number | null;
}

export interface EventsReportResponse extends BaseReportMeta {
  summary: EventsSummary;
  ranking: EventRankingItem[];
  byCategory: Array<{ categoryId: string; categoryName: string; eventCount: number }>;
  rows: EventComparisonRow[];
}

export interface CheckinBreakdownItem {
  id: string;
  name: string;
  eligibleTickets: number;
  checkedInTickets: number;
  checkinRate: number | null;
}

export interface CheckinEventRow {
  eventId: string;
  title: string;
  thumbnailUrl?: string | null;
  organizer: string;
  category: string;
  status: string;
  startTime?: string | null;
  endTime?: string | null;
  eligibleTickets: number;
  checkedInTickets: number;
  notCheckedInTickets: number;
  checkinRate: number | null;
  failedScans: number;
  byShowtime: CheckinBreakdownItem[];
  byTicketType: CheckinBreakdownItem[];
  failedReasons: Array<{ result: string; count: number }>;
}

export interface CheckinReportResponse extends BaseReportMeta {
  snapshotAt: string;
  hasFailedScanLogs: boolean;
  hasGateData: boolean;
  includeUpcoming: boolean;
  timelineGranularity: "hour" | "day";
  summary: {
    eligibleTickets: number;
    checkedInTickets: number;
    notCheckedInTickets: number;
    checkinRate: number | null;
    failedScans: number;
    excludedUpcomingEvents: number;
  };
  previous: { checkedInTickets: number };
  timeline: Array<{ bucket: string; label: string; checkedIn: number; failedScans: number }>;
  byEvent: CheckinEventRow[];
  rows: CheckinEventRow[];
}

export interface AnalyticsTabQuery {
  from: string;
  to: string;
  q?: string;
  categoryId?: string;
  organizerId?: string;
  status?: string;
  location?: string;
  eventId?: string;
  paymentMethod?: string;
  ticketTypeId?: string;
  showtimeId?: string;
  gate?: string;
  minAmount?: number;
  maxAmount?: number;
  includeUpcoming?: boolean;
  sort?: string;
  dir?: SortDirection;
  page?: number;
  size?: number;
}

function cleanParams(params: AnalyticsTabQuery, forExport = false): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  (Object.entries(params) as [keyof AnalyticsTabQuery, AnalyticsTabQuery[keyof AnalyticsTabQuery]][]).forEach(
    ([key, value]) => {
      if (forExport && (key === "page" || key === "size")) return;
      if (value !== undefined && value !== null && value !== "") {
        out[key] = value;
      }
    },
  );
  return out;
}

export async function getOverviewReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<OverviewReportResponse> {
  return (await axiosClient.get(`${endpoint}/overview`, { params: cleanParams(params), signal })) as unknown as OverviewReportResponse;
}
export async function exportOverviewReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<OverviewReportResponse> {
  return (await axiosClient.get(`${endpoint}/overview/export`, { params: cleanParams(params, true), signal })) as unknown as OverviewReportResponse;
}

export async function getRevenueReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<RevenueReportResponse> {
  return (await axiosClient.get(`${endpoint}/revenue`, { params: cleanParams(params), signal })) as unknown as RevenueReportResponse;
}
export async function exportRevenueReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<RevenueReportResponse> {
  return (await axiosClient.get(`${endpoint}/revenue/export`, { params: cleanParams(params, true), signal })) as unknown as RevenueReportResponse;
}

export async function getTicketsReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<TicketsReportResponse> {
  return (await axiosClient.get(`${endpoint}/tickets`, { params: cleanParams(params), signal })) as unknown as TicketsReportResponse;
}
export async function exportTicketsReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<TicketsReportResponse> {
  return (await axiosClient.get(`${endpoint}/tickets/export`, { params: cleanParams(params, true), signal })) as unknown as TicketsReportResponse;
}

export async function getOrdersReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<OrdersReportResponse> {
  return (await axiosClient.get(`${endpoint}/orders`, { params: cleanParams(params), signal })) as unknown as OrdersReportResponse;
}
export async function exportOrdersReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<OrdersReportResponse> {
  return (await axiosClient.get(`${endpoint}/orders/export`, { params: cleanParams(params, true), signal })) as unknown as OrdersReportResponse;
}

export async function getEventsReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<EventsReportResponse> {
  return (await axiosClient.get(`${endpoint}/events`, { params: cleanParams(params), signal })) as unknown as EventsReportResponse;
}
export async function exportEventsReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<EventsReportResponse> {
  return (await axiosClient.get(`${endpoint}/events/export`, { params: cleanParams(params, true), signal })) as unknown as EventsReportResponse;
}

export async function getCheckinReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<CheckinReportResponse> {
  return (await axiosClient.get(`${endpoint}/checkin`, { params: cleanParams(params), signal })) as unknown as CheckinReportResponse;
}
export async function exportCheckinReport(params: AnalyticsTabQuery, signal?: AbortSignal): Promise<CheckinReportResponse> {
  return (await axiosClient.get(`${endpoint}/checkin/export`, { params: cleanParams(params, true), signal })) as unknown as CheckinReportResponse;
}
