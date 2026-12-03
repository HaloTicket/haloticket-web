import { useCallback, useMemo, useState } from "react";
import { ArrowRight, CircleAlert, Gift, List, Repeat2, Ticket } from "lucide-react";
import { CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FilterChipGroup } from "@/components/common/FilterChip";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { adminTransferApi, type TransferEventRow, type TransferFilters } from "@/services/adminTransferApi";
import { hcmToday, shiftDate } from "@/utils/reportUtils";
import { ReportChartCard } from "../reports/components/ReportChartCard";
import { REPORT_CHART_COLORS, REPORT_TOOLTIP_STYLE } from "../reports/components/reportChartTheme";
import type { ReportTableColumn } from "../reports/components/ReportDataTable";
import { TransferDataTable } from "./TransferDataTable";
import { TransferFilterField, TransferFiltersPanel } from "./TransferFiltersPanel";
import { standardDate, validFilters, type Translate } from "./transferPresentation";
import { useTransferRequest } from "./useTransferRequest";

const presets = ["7", "30", "90", "custom"] as const;
type Preset = typeof presets[number];
const colors = [REPORT_CHART_COLORS.blue, REPORT_CHART_COLORS.purple];

function defaults(): TransferFilters {
  const to = hcmToday();
  return { from: shiftDate(to, -6), to, page: 0, size: 10, sort: "total", direction: "desc" };
}

export function TransferOverviewTab({ t, onEvent }: { t: Translate; onEvent: (eventId: string) => void }) {
  const [filters, setFilters] = useState(defaults);
  const [preset, setPreset] = useState<Preset>("7");
  const [search, setSearch] = useState(filters.q ?? "");
  const debouncedSearch = useDebouncedValue(search.trim());
  const query = useMemo(() => ({ ...filters, q: debouncedSearch }), [filters, debouncedSearch]);
  const request = useCallback((signal: AbortSignal) => adminTransferApi.overview(query, signal), [query]);
  const rangeTooLong = !!(filters.from && filters.to && filters.to > shiftDate(filters.from, 365));
  const rangeValid = Boolean(filters.from && filters.to && validFilters(filters) && !rangeTooLong);
  const { data, previousData, loading, failed, refresh } = useTransferRequest(request, rangeValid);
  const error = failed ? t("Không tải được tổng quan chuyển nhượng.", "Could not load the transfer overview.") : null;

  function patch(next: Partial<TransferFilters>) {
    setFilters((previous) => ({ ...previous, ...next, page: next.page ?? 0 }));
  }
  function patchFilter(next: Partial<TransferFilters>) {
    if (next.q === undefined) return patch(next);
    setSearch(next.q);
    if (filters.page > 0) patch({ page: 0 });
  }
  function selectPreset(value: Preset) {
    setPreset(value);
    if (value !== "custom") {
      const to = hcmToday();
      patch({ from: shiftDate(to, 1 - Number(value)), to });
    }
  }
  const fmt = (value: number) => new Intl.NumberFormat(t("vi-VN", "en-US")).format(value);
  const breakdown = data ? [
    { name: t("Bán lại vé", "Resales"), value: data.current.resales },
    { name: t("Tặng vé", "Gifts"), value: data.current.gifts },
  ] : [];
  const total = breakdown.reduce((sum, item) => sum + item.value, 0);
  const title = t("Danh sách sự kiện có hoạt động chuyển nhượng", "Events with transfer activity");
  const columns: ReportTableColumn<TransferEventRow>[] = [
    { key: "event", label: t("Sự kiện", "Event"), minWidth: 210, render: (row) => <span className="transfer-ellipsis font-semibold" title={row.title}>{row.title}</span> },
    { key: "organizer", label: t("Ban tổ chức", "Organizer"), minWidth: 150, render: (row) => <span className="transfer-ellipsis" title={row.organizerName ?? undefined}>{row.organizerName || "—"}</span> },
    { key: "resales", label: t("Bán lại thành công", "Completed resales"), minWidth: 135, align: "right", render: (row) => fmt(row.resales) },
    { key: "gifts", label: t("Tặng vé thành công", "Completed gifts"), minWidth: 135, align: "right", render: (row) => fmt(row.gifts) },
    { key: "total", label: t("Tổng lượt chuyển nhượng", "Total transfers"), minWidth: 160, align: "right", sortKey: "total", render: (row) => fmt(row.resales + row.gifts) },
    { key: "issues", label: t("Vấn đề cần xử lý", "Open issues"), minWidth: 126, align: "right", render: (row) => fmt(row.openIssues) },
    { key: "action", label: t("Thao tác", "Actions"), minWidth: 108, align: "center", render: (row) =>
      <button className="blog-management-control blog-management-button transfer-link-button" type="button" onClick={() => onEvent(row.eventId)}>{t("Xem", "View")}<ArrowRight className="size-3.5" aria-hidden="true" /></button> },
  ];
  const stats = [
    { title: t("Tin đăng bán lại", "Resale listings"), value: data?.current.listings, previous: data?.previous.listings, icon: Repeat2, tone: "blue" },
    { title: t("Giao dịch bán lại thành công", "Tickets successfully resold"), value: data?.current.resales, previous: data?.previous.resales, icon: Ticket, tone: "green" },
    { title: t("Vé đã tặng thành công", "Tickets successfully gifted"), value: data?.current.gifts, previous: data?.previous.gifts, icon: Gift, tone: "purple" },
    { title: t("Vấn đề cần xử lý", "Open issues"), value: data?.openIssues, icon: CircleAlert, tone: "red" },
  ];
  return <>
      <TransferFiltersPanel t={t} filters={{ ...filters, q: search }} patch={patchFilter}
        reset={() => { setFilters(defaults()); setSearch(""); setPreset("7"); }}
        placeholder={t("Tìm tên hoặc mã sự kiện...", "Search by event name or code...")}
        options={[
          { field: "organizerId", label: t("Ban tổ chức", "Organizer"), options: previousData?.organizers ?? [] },
          { field: "eventId", label: t("Sự kiện", "Event"), options: previousData?.eventOptions ?? [] },
        ]}
        extra={<>
          <span className="text-xs font-semibold app-text-muted">{t("Kỳ báo cáo", "Reporting period")}</span>
          <FilterChipGroup label={t("Kỳ báo cáo", "Reporting period")} value={preset} onChange={selectPreset}
            options={presets.map((value) => ({ value, label: value === "custom" ? t("Tùy chỉnh", "Custom") : t(value + " ngày", value + " days"), showDot: false }))} />
          {preset === "custom" && <>
            <TransferFilterField name="from" type="date" label={t("Từ ngày", "From")} filters={filters} patch={patch} />
            <TransferFilterField name="to" type="date" label={t("Đến ngày", "To")} filters={filters} patch={patch} />
          </>}
        </>}
      />
    {rangeTooLong && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">
      {t("Kỳ báo cáo tối đa 366 ngày.", "The maximum reporting period is 366 days.")}
    </p>}
    <div className="transfer-stats">
      {stats.map(({ title: name, value, previous, icon: Icon, tone }) => {
        const percent = value !== undefined && previous ? ((value - previous) / previous) * 100 : null;
        return <section key={name} className="blog-management-panel transfer-stat">
          <h2><span className="transfer-stat-icon" data-tone={tone}><Icon className="size-4" aria-hidden="true" /></span>{name}</h2>
          <strong data-tone={tone}>{value === undefined ? "—" : fmt(value)}</strong>
          <p>{tone === "red" ? t("Tồn đọng hiện tại", "Current backlog") : percent === null
            ? t("Không có cơ sở so sánh kỳ trước", "No prior-period baseline")
            : (percent > 0 ? "+" : "") + percent.toLocaleString(t("vi-VN", "en-US"), { maximumFractionDigits: 1 }) + "% " + t("so với kỳ trước", "vs. prior period")}</p>
        </section>;
      })}
    </div>
    <div className="transfer-charts">
      <ReportChartCard title={t("Xu hướng chuyển nhượng vé", "Ticket transfer trend")} loading={loading}
        error={error} onRetry={refresh} empty={!total}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data?.timeline ?? []} margin={{ top: 8, right: 14, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-color)" />
            <XAxis dataKey="date" tickFormatter={(value: string) => standardDate(value, false).slice(0, 5)} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis allowDecimals={false} width={38} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <Tooltip labelFormatter={(value) => standardDate(String(value), false)} contentStyle={REPORT_TOOLTIP_STYLE} />
            <Legend />
            <Line type="linear" dataKey="resales" name={t("Bán lại thành công", "Completed resales")} stroke={colors[0]} strokeWidth={2} />
            <Line type="linear" dataKey="gifts" name={t("Tặng vé thành công", "Completed gifts")} stroke={colors[1]} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </ReportChartCard>
      <ReportChartCard title={t("Cơ cấu chuyển nhượng thành công", "Completed transfers by type")} loading={loading}
        error={error} onRetry={refresh} empty={!total}>
        <div className="transfer-donut">
          <div className="transfer-donut-plot">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart><Pie data={breakdown} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="87%">
                {breakdown.map(({ name }, index) => <Cell key={name} fill={colors[index]} />)}
              </Pie><Tooltip contentStyle={REPORT_TOOLTIP_STYLE} /></PieChart>
            </ResponsiveContainer>
            <div className="transfer-donut-total"><strong>{fmt(total)}</strong><span>{t("Vé", "Tickets")}</span></div>
          </div>
          <dl className="transfer-donut-legend">
            {breakdown.map(({ name, value }, index) => <div key={name}><dt><i style={{ backgroundColor: colors[index] }} />{name}</dt>
              <dd>{fmt(value)} <span>({(value / total).toLocaleString(t("vi-VN", "en-US"), { style: "percent", maximumFractionDigits: 1 })})</span></dd></div>)}
          </dl>
        </div>
      </ReportChartCard>
    </div>
    <TransferDataTable title={title} icon={<List className="size-4" />} itemLabel={t("sự kiện", "events")}
      data={data?.events} rowKey={(row) => row.eventId} columns={columns} page={filters.page + 1} size={filters.size}
      loading={loading} refreshing={loading && !!data} error={error} onRetry={refresh} onRefresh={refresh} t={t}
      sortKey={filters.sort} sortDir={filters.direction} onSort={() => patch({ direction: filters.direction === "desc" ? "asc" : "desc" })}
      onPageChange={(page) => patch({ page: page - 1 })} onPageSizeChange={(size) => patch({ size })}
      fetchPage={async (page, size) => (await adminTransferApi.overview({ ...query, page, size })).events}
      exportColumns={columns.filter(({ key }) => key !== "action").map(({ label }) => label)}
      exportRow={(row) => [row.title, row.organizerName ?? "", row.resales, row.gifts, row.resales + row.gifts, row.openIssues]} file="ticket-transfer-events" />
  </>;
}
