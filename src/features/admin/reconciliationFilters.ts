import type { PaidWithoutTicketsItem, PaymentExceptionItem, StockDiscrepancyItem } from "@/services/adminReconciliationApi";

export const ALL = "all";
export const DASH = "—";
export type SortDirection = "asc" | "desc";

/** Rút gọn mã: UUID dài chỉ giữ 8 ký tự đầu, rỗng thì trả về dấu gạch. */
export const shortId = (id?: string | null) => (!id ? "-" : id.length > 12 ? `${id.slice(0, 8)}…` : id);

/** Cắt khoảng trắng và trả về chuỗi, hoặc `null` nếu giá trị rỗng. */
export const present = (value?: string | null) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Định dạng số lượng trên badge thông báo (ẩn khi <= 0, giới hạn 99+). */
export function formatBadgeCount(count?: number | null): string | null {
  if (typeof count !== "number" || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

/** So khớp không phân biệt hoa thường theo kiểu "chứa" trên nhiều trường; truy vấn rỗng thì khớp tất cả. */
export function matchesText(query: string, ...fields: Array<string | null | undefined>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => typeof f === "string" && f.toLowerCase().includes(q));
}

function parseOptionalNumber(value?: string): number | null {
  if (!value || !value.trim()) return null;
  const parsed = Number(value.replace(/[.,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function matchesAmountRange(amount: number | null | undefined, minRaw?: string, maxRaw?: string): boolean {
  const min = parseOptionalNumber(minRaw);
  const max = parseOptionalNumber(maxRaw);
  if (min === null && max === null) return true;
  if (typeof amount !== "number") return false;
  if (min !== null && amount < min) return false;
  if (max !== null && amount > max) return false;
  return true;
}

function matchesDateRange(iso?: string | null, fromDate?: string, toDate?: string): boolean {
  const hasFrom = Boolean(fromDate?.trim());
  const hasTo = Boolean(toDate?.trim());
  if (!hasFrom && !hasTo) return true;
  if (!iso) return false;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return false;
  if (hasFrom) {
    const start = new Date(`${fromDate!.trim()}T00:00:00`).getTime();
    if (!Number.isNaN(start) && time < start) return false;
  }
  if (hasTo) {
    const end = new Date(`${toDate!.trim()}T23:59:59.999`).getTime();
    if (!Number.isNaN(end) && time > end) return false;
  }
  return true;
}

/** Bộ lọc danh sách thanh toán ngoại lệ: loại ngoại lệ, từ khóa tìm kiếm và bộ lọc nâng cao (cổng, số tiền, ngày tạo). */
export interface ExceptionFilters {
  kind: string;
  q: string;
  provider?: string;
  minAmount?: string;
  maxAmount?: string;
  fromDate?: string;
  toDate?: string;
}

/** Bộ lọc danh sách đơn đã thanh toán thiếu vé: phương thức thanh toán, nhóm thời gian chờ, từ khóa và bộ lọc nâng cao. */
export interface PaidFilters {
  method: string;
  age: string;
  q: string;
  minAmount?: string;
  maxAmount?: string;
  fromDate?: string;
  toDate?: string;
}

/** Bộ lọc danh sách hạng vé lệch kho: sự kiện, loại lệch và từ khóa. */
export interface StockFilters {
  event: string;
  issue: string;
  q: string;
}

export const EMPTY_EXCEPTION_FILTERS: ExceptionFilters = {
  kind: ALL,
  q: "",
  provider: ALL,
  minAmount: "",
  maxAmount: "",
  fromDate: "",
  toDate: "",
};

export const EMPTY_PAID_FILTERS: PaidFilters = {
  method: ALL,
  age: ALL,
  q: "",
  minAmount: "",
  maxAmount: "",
  fromDate: "",
  toDate: "",
};

export const EMPTY_STOCK_FILTERS: StockFilters = { event: ALL, issue: ALL, q: "" };

/** Cho biết có bộ lọc nào đang áp dụng (khác giá trị "tất cả" hoặc chuỗi rỗng) hay không. */
export const isFiltering = (f: Record<string, string | undefined>) =>
  Object.values(f).some((v) => v !== undefined && v !== ALL && v !== "");

/** Lọc danh sách ngoại lệ theo loại, từ khóa và bộ lọc nâng cao (cổng thanh toán, khoảng tiền, ngày tạo). */
export function filterExceptions(items: PaymentExceptionItem[], f: ExceptionFilters): PaymentExceptionItem[] {
  const provider = f.provider ?? ALL;
  return items.filter(
    (i) => (f.kind === ALL || i.kind === f.kind)
      && (provider === ALL || (i.provider ?? "") === provider)
      && matchesAmountRange(i.amount, f.minAmount, f.maxAmount)
      && matchesDateRange(i.createdAt, f.fromDate, f.toDate)
      && matchesText(f.q, i.bookingCode, i.customerName, i.customerEmail, i.customerPhone, i.eventTitle, i.paymentId, i.bookingId),
  );
}

/** Nhóm thời gian chờ: `recent` là đã thanh toán dưới 30 phút, `waiting` từ 30 phút đến 2 giờ, `stale` là trên 2 giờ. */
export function ageBucketOf(minutes: number): "recent" | "waiting" | "stale" {
  return minutes < 30 ? "recent" : minutes < 120 ? "waiting" : "stale";
}

/** Lọc danh sách đơn đã thanh toán thiếu vé theo phương thức, nhóm thời gian chờ, từ khóa và bộ lọc nâng cao. */
export function filterPaid(items: PaidWithoutTicketsItem[], f: PaidFilters): PaidWithoutTicketsItem[] {
  return items.filter(
    (i) => (f.method === ALL || (i.paymentMethod ?? "") === f.method)
      && (f.age === ALL || ageBucketOf(i.minutesSincePaid) === f.age)
      && matchesAmountRange(i.amount, f.minAmount, f.maxAmount)
      && matchesDateRange(i.paidAt, f.fromDate, f.toDate)
      && matchesText(f.q, i.bookingCode, i.customerName, i.customerEmail, i.customerPhone, i.eventTitle, i.bookingId),
  );
}

/** Phân loại lỗi của một dòng kho thành một nhóm lọc được (lấy nhóm đầu tiên phù hợp). */
export function stockIssueOf(item: StockDiscrepancyItem): "unrecorded" | "notDeducted" | "overDeducted" | "held" | "other" {
  if (typeof item.initial !== "number" || (item.note ?? "").includes("INITIAL_QUANTITY_NULL")) return "unrecorded";
  if (typeof item.diffStockVsIssued === "number" && item.diffStockVsIssued < 0) return "notDeducted";
  if (typeof item.diffStockVsIssued === "number" && item.diffStockVsIssued > 0) return "overDeducted";
  if (typeof item.diffHeldVsReservations === "number" && item.diffHeldVsReservations !== 0) return "held";
  return "other";
}

/** Lọc danh sách hạng vé lệch kho theo sự kiện, loại lệch và từ khóa. */
export function filterStock(items: StockDiscrepancyItem[], f: StockFilters): StockDiscrepancyItem[] {
  return items.filter(
    (i) => (f.event === ALL || (i.eventId ?? "") === f.event)
      && (f.issue === ALL || stockIssueOf(i) === f.issue)
      && matchesText(f.q, i.eventTitle, i.name, i.eventId, i.ticketTypeId),
  );
}

/** Các giá trị không trùng kèm nhãn, sắp theo nhãn, dùng để dựng dropdown từ các dòng đã tải. */
export function distinctOptions<T>(items: T[], pick: (item: T) => { value?: string | null; label?: string | null }): { value: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    const { value, label } = pick(item);
    if (value && !seen.has(value)) seen.set(value, label || value);
  }
  return [...seen.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

const TECHNICAL_CUT_PATTERN = /\b(at\s+[a-zA-Z0-9_$.]+\(|Caused by:|org\.[a-z]+\.|com\.[a-z]+\.|java\.[a-z]+\.|SQL\s*\[|SELECT\s+.+\s+FROM\s+|INSERT\s+INTO\s+|UPDATE\s+.+\s+SET\s+)/i;

/**
 * Tóm tắt gọn thông điệp lỗi kỹ thuật để hiển thị tối đa 2 dòng trong bảng,
 * loại bỏ stack trace / SQL dump thô; toàn bộ nội dung kỹ thuật giữ trong modal chi tiết.
 */
export function summarizeExceptionDetail(detail?: string | null): { summary: string | null; truncated: boolean } {
  const raw = present(detail);
  if (!raw) return { summary: null, truncated: false };

  const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? raw;
  const techIndex = firstLine.search(TECHNICAL_CUT_PATTERN);
  let clean = techIndex > 0 ? firstLine.slice(0, techIndex).replace(/[:;\-,\s]+$/, "").trim() : firstLine;
  if (!clean) clean = firstLine;

  const maxLen = 110;
  const shortened = clean.length > maxLen;
  const summary = shortened ? `${clean.slice(0, maxLen).trimEnd()}…` : clean;
  const truncated = shortened || clean !== raw;
  return { summary, truncated };
}

function compareText(a?: string | null, b?: string | null): number {
  return (a ?? "").localeCompare(b ?? "", undefined, { numeric: true, sensitivity: "base" });
}

function compareNumber(a?: number | null, b?: number | null): number {
  const av = typeof a === "number" ? a : Number.NEGATIVE_INFINITY;
  const bv = typeof b === "number" ? b : Number.NEGATIVE_INFINITY;
  return av - bv;
}

function compareIso(a?: string | null, b?: string | null): number {
  const at = a ? new Date(a).getTime() : 0;
  const bt = b ? new Date(b).getTime() : 0;
  return (Number.isNaN(at) ? 0 : at) - (Number.isNaN(bt) ? 0 : bt);
}

export type ExceptionSortKey = "order" | "customer" | "kind" | "amount" | "provider" | "status" | "createdAt";
export type PaidSortKey = "order" | "customer" | "amount" | "expected" | "issued" | "missing" | "age";
export type StockSortKey = "event" | "ticketType" | "initial" | "remaining" | "held" | "issued" | "reservations" | "diff";

export function sortExceptions(items: PaymentExceptionItem[], sort: { key: ExceptionSortKey; direction: SortDirection } | null): PaymentExceptionItem[] {
  if (!sort) return items;
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    let diff = 0;
    switch (sort.key) {
      case "order": diff = compareText(a.bookingCode || a.bookingId, b.bookingCode || b.bookingId); break;
      case "customer": diff = compareText(a.customerName || a.customerEmail, b.customerName || b.customerEmail); break;
      case "kind": diff = compareText(a.kind, b.kind); break;
      case "amount": diff = compareNumber(a.amount, b.amount); break;
      case "provider": diff = compareText(a.provider, b.provider); break;
      case "status": diff = compareText(a.status, b.status); break;
      case "createdAt": diff = compareIso(a.createdAt, b.createdAt); break;
    }
    return diff * factor;
  });
}

export function sortPaid(items: PaidWithoutTicketsItem[], sort: { key: PaidSortKey; direction: SortDirection } | null): PaidWithoutTicketsItem[] {
  if (!sort) return items;
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    let diff = 0;
    switch (sort.key) {
      case "order": diff = compareText(a.bookingCode || a.bookingId, b.bookingCode || b.bookingId); break;
      case "customer": diff = compareText(a.customerName || a.customerEmail, b.customerName || b.customerEmail); break;
      case "amount": diff = compareNumber(a.amount, b.amount); break;
      case "expected": diff = compareNumber(a.expectedTickets, b.expectedTickets); break;
      case "issued": diff = compareNumber(a.issuedTickets, b.issuedTickets); break;
      case "missing":
        diff = compareNumber(Math.max(0, a.expectedTickets - a.issuedTickets), Math.max(0, b.expectedTickets - b.issuedTickets));
        break;
      case "age": diff = compareNumber(a.minutesSincePaid, b.minutesSincePaid); break;
    }
    return diff * factor;
  });
}

export function sortStock(items: StockDiscrepancyItem[], sort: { key: StockSortKey; direction: SortDirection } | null): StockDiscrepancyItem[] {
  if (!sort) return items;
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    let diff = 0;
    switch (sort.key) {
      case "event": diff = compareText(a.eventTitle || a.eventId, b.eventTitle || b.eventId); break;
      case "ticketType": diff = compareText(a.name || a.ticketTypeId, b.name || b.ticketTypeId); break;
      case "initial": diff = compareNumber(a.initial, b.initial); break;
      case "remaining": diff = compareNumber(a.remaining, b.remaining); break;
      case "held": diff = compareNumber(a.held, b.held); break;
      case "issued": diff = compareNumber(a.issued, b.issued); break;
      case "reservations": diff = compareNumber(a.heldByReservations, b.heldByReservations); break;
      case "diff": {
        const magA = Math.abs(a.diffStockVsIssued ?? 0) + Math.abs(a.diffHeldVsReservations ?? 0);
        const magB = Math.abs(b.diffStockVsIssued ?? 0) + Math.abs(b.diffHeldVsReservations ?? 0);
        diff = magA - magB;
        break;
      }
    }
    return diff * factor;
  });
}
