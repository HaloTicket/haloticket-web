import type { AnalyticsChart, AnalyticsLanguage } from '@/services/adminAnalyticsApi';

export type Translate = (vi: string, en: string) => string;
export type Rows = Record<string, unknown>[];
export const secondary = 'blog-management-control blog-management-button';
export const primary = secondary + ' blog-management-create';

const MONEY = /(?:^|_)(?:revenue|amount|price|gmv|fee|payout|gross|net)(?:_|$)/i;
const PERCENT = /(?:^|_)(?:pct|percentage|percent)(?:_|$)/i;
const ID = /(?:^|_)(?:id|code|uuid)(?:_|$)/i;
const DATE = /^\d{4}-\d{2}(?:-\d{2}(?:[T ].*)?)?$/;

const knownColumns: Record<string, [string, string]> = {
  event: ['Sự kiện', 'Event'], event_name: ['Tên sự kiện', 'Event name'], event_title: ['Tên sự kiện', 'Event name'],
  category: ['Thể loại', 'Category'], category_name: ['Thể loại', 'Category'], venue: ['Địa điểm', 'Venue'],
  revenue: ['Doanh thu', 'Revenue'], total_revenue: ['Tổng doanh thu', 'Total revenue'],
  tickets_sold: ['Vé đã bán', 'Tickets sold'], total_tickets: ['Tổng số vé', 'Total tickets'],
  ticket_count: ['Số vé', 'Tickets'], total_orders: ['Số đơn hàng', 'Orders'], order_count: ['Số đơn hàng', 'Orders'],
  event_count: ['Số sự kiện', 'Events'], user_count: ['Số người dùng', 'Users'], count: ['Số lượng', 'Count'],
  month: ['Tháng', 'Month'], day: ['Ngày', 'Date'], status: ['Trạng thái', 'Status'],
};

export function columnLabel(key: string, t: Translate) {
  return Object.hasOwn(knownColumns, key) ? t(...knownColumns[key]) : key.replaceAll('_', ' ');
}

export function allColumns(rows: Rows, preferred: string[] = []) {
  return [...new Set([...preferred, ...rows.flatMap(Object.keys)])];
}

export function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value))) return;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export function formatCell(value: unknown, column: string, lang: AnalyticsLanguage): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return lang === 'vi' ? (value ? 'Có' : 'Không') : String(value);
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const number = numeric(value);
  if (number !== undefined && !ID.test(column)) {
    if (MONEY.test(column)) return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(number);
    const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(number);
    return PERCENT.test(column) ? `${formatted}%` : formatted;
  }
  if (typeof value === 'string' && DATE.test(value)) {
    const date = new Date(value.replace(' ', 'T'));
    if (!Number.isNaN(date.valueOf())) return new Intl.DateTimeFormat(locale, value.length === 7
      ? { year: 'numeric', month: 'short', timeZone: 'UTC' }
      : value.length > 10 ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'short', timeZone: 'UTC' }).format(date);
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function timeLabel(value: string | null | undefined, lang: AnalyticsLanguage, mode: 'time' | 'date' | 'both' = 'both') {
  const date = new Date(value ?? '');
  if (!Number.isFinite(date.valueOf())) return '—';
  return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: mode === 'time' ? undefined : 'short', timeStyle: mode === 'date' ? undefined : 'short',
  }).format(date);
}

export function chartModel(rows: Rows, columns?: string[], selectedMeasure?: string) {
  if (rows.length < 2) return null;
  const cols = allColumns(rows, columns).filter(key => !ID.test(key));
  const unique = (key: string) => new Set(rows.map(row => String(row[key]))).size === rows.length;
  const period = /^(year|month|day|quarter|period|week)$/i;
  const timeKey = cols.find(key => unique(key) && rows.every(row => DATE.test(String(row[key])))) ??
    cols.find(key => period.test(key) && unique(key) && rows.every(row => numeric(row[key]) !== undefined));
  const label = timeKey ?? cols.find(key => unique(key) && rows.every(row => typeof row[key] === 'string' && row[key]) &&
    rows.some(row => numeric(row[key]) === undefined));
  const measures = cols.filter(key => key !== label && !period.test(key) && rows.some(row => numeric(row[key]) !== undefined) &&
    rows.every(row => row[key] == null || numeric(row[key]) !== undefined));
  const measure = selectedMeasure && measures.includes(selectedMeasure) ? selectedMeasure : measures[0];
  if (!measure || !label) return null;
  const points = rows.map(row => ({ label: String(row[label]), value: numeric(row[measure]) ?? null }));
  if (timeKey) points.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const compatible: AnalyticsChart[] = ['bar', 'horizontal'];
  if (timeKey) compatible.unshift('line');
  if (!timeKey && points.length <= 12 && !PERCENT.test(measure) && !/rate|average|ratio/i.test(measure) &&
      points.every(point => point.value !== null && point.value >= 0) && points.some(point => Number(point.value) > 0)) compatible.push('pie');
  return { label, measure, measures, points, compatible, preferred: timeKey ? 'line' as const : points.length > 7 ? 'horizontal' as const : 'bar' as const };
}

export function exportRows(rows: Rows, preferred?: string[]) {
  const columns = allColumns(rows, preferred);
  const escape = (value: unknown) => {
    const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    const safe = typeof value === 'string' && (/^\s*[=+@-]/.test(text) && numeric(text.trim()) === undefined || /^[\t\r\n]/.test(text)) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const csv = [columns.map(escape).join(','), ...rows.map(row => columns.map(column => escape(row[column])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'haloticket-analytics.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
