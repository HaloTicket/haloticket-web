interface SaleSchedule {
  organizerSalesPaused?: boolean;
  ticketSaleStartDate?: unknown;
  ticketSaleEndDate?: unknown;
  showtimes?: Array<{ id: string; saleStartTime?: unknown; saleEndTime?: unknown }>;
}

/** LocalDateTime on ticket-service and event-service is Vietnam wall time. */
export function saleTime(value: unknown): number | null {
  if (Array.isArray(value)) {
    const [year, month, day, hour = 0, minute = 0, second = 0] = value;
    return Date.UTC(year, month - 1, day, hour - 7, minute, second);
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value !== "string" || !value) return null;
  const time = Date.parse(/T\d\d:\d\d/.test(value) && !/(Z|[+-]\d\d:?\d\d)$/i.test(value) ? value + "+07:00" : value);
  return Number.isFinite(time) ? time : null;
}

export function tierOnSale(event: SaleSchedule | null, showId: string | null | undefined,
  tier: { showtimeId?: string; startSaleDate?: unknown; endSaleDate?: unknown }, now: number) {
  if (!event || event.organizerSalesPaused || (tier.showtimeId && tier.showtimeId !== showId)) return false;
  const show = event.showtimes?.find(item => item.id === showId);
  const from = saleTime(show?.saleStartTime) ?? saleTime(event.ticketSaleStartDate);
  const until = saleTime(show?.saleEndTime) ?? saleTime(event.ticketSaleEndDate);
  return now >= Math.max(from ?? -Infinity, saleTime(tier.startSaleDate) ?? -Infinity)
    && now < Math.min(until ?? Infinity, saleTime(tier.endSaleDate) ?? Infinity);
}
