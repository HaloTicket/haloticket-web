import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/common/Badge";
import { FilterChipGroup } from "@/components/common/FilterChip";
import {
  BlogColGroup, BlogExport, BlogFilterPanel, BlogFilterSearch, BlogFilterSelect, BlogPagination, BlogRefresh, BlogResizeHandle,
  BlogSortHeader, BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { payoutApi } from "@/services/payoutApi";
import type { AdminFinanceSummary, AdminPayoutRow } from "@/types";
import { writeAdminExcel } from "@/utils/adminExcel";
import { FinanceOverview } from "./finance/FinanceOverview";
import { PayoutDetailPanel } from "./finance/PayoutDetailPanel";
import {
  dateTime, matchesPayoutFilter, money, normalizeSearch, payoutGroups, payoutSearchText, payoutStatus,
  payoutStatuses, requestTypeLabel, type PayoutFilter,
} from "./finance/adminPayoutPresentation";
import "@/components/blog/management/blogManagement.css";
import "./finance/adminFinance.css";

const columns = [
  { key: "index", label: "STT" },
  { key: "id", label: "Mã yêu cầu", sort: true },
  { key: "event", label: "Sự kiện & BTC", sort: true },
  { key: "amount", label: "Số tiền", sort: true },
  { key: "created", label: "Ngày gửi", sort: true },
  { key: "status", label: "Trạng thái" },
  { key: "action", label: "Thao tác", fixed: true },
] as const;
const minimumWidths = [54, 112, 135, 106, 140, 130, 78];
const defaultSort = { key: "created", direction: "desc" } as const;
type Sort = { key: Extract<typeof columns[number], { sort: true }>["key"]; direction: "asc" | "desc" };
const detailParams = ["payoutId", "withdrawalId", "requestId", "id"] as const;
const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

function readFilters(params: URLSearchParams) {
  const status = params.get("status")?.toUpperCase() ?? "";
  const group = payoutGroups.find(option => option.value === status);
  return {
    filter: group?.value ?? (status === "HELD" ? "HELD" as const : "ALL" as const),
    query: params.get("q") ?? "",
    detailStatus: params.get("detailStatus") ?? (!group && Object.hasOwn(payoutStatuses, status) ? status : ""),
    advanced: {
      min: params.get("min") ?? "",
      max: params.get("max") ?? "",
      from: params.get("from") ?? "",
      to: params.get("to") ?? "",
    },
  };
}
type Filters = ReturnType<typeof readFilters>;
const defaultFilters = readFilters(new URLSearchParams());

function comparePayouts(first: AdminPayoutRow, second: AdminPayoutRow, key: Sort["key"]) {
  switch (key) {
    case "amount": return Number(first.netAmount) - Number(second.netAmount);
    case "created": return (Date.parse(first.createdAt) || 0) - (Date.parse(second.createdAt) || 0);
    case "event": return collator.compare(first.eventName ?? "", second.eventName ?? "")
        || collator.compare(first.organizerName ?? "", second.organizerName ?? "");
    case "id": return collator.compare(first.id, second.id);
  }
}

export function PaymentMonitoring() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const updateListParams = useRef(setSearchParams);
  useEffect(() => { updateListParams.current = setSearchParams; }, [setSearchParams]);
  const [initialFilters] = useState(() => readFilters(searchParams));
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const [formVersion, setFormVersion] = useState(0);
  const [payouts, setPayouts] = useState<AdminPayoutRow[] | null>(null);
  const [summary, setSummary] = useState<AdminFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState(false);
  const [summaryError, setSummaryError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [sort, setSort] = useState<Sort>(defaultSort);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(columns.length, minimumWidths);

  const selectedId = detailParams.map(key => searchParams.get(key)?.trim()).find(Boolean);
  const setDetail = (id?: string) => setSearchParams(current => {
    const params = new URLSearchParams(current);
    params.delete("tab");
    for (const key of detailParams) params.delete(key);
    if (id) params.set("payoutId", id);
    return params;
  }, { replace: !id });

  const refresh = () => {
    setLoading(true);
    setRefreshVersion(current => current + 1);
    window.dispatchEvent(new Event("payout-queue-changed"));
  };

  useEffect(() => {
    let timer: number;
    const update = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRefreshVersion(current => current + 1), 150);
    };
    window.addEventListener("payouts-updated", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("payouts-updated", update);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([payoutApi.getAdminPayoutQueue(), payoutApi.getAdminFinanceSummary()]).then(([queue, metrics]) => {
      if (!active) return;
      if (queue.status === "fulfilled") setPayouts(queue.value);
      if (metrics.status === "fulfilled") setSummary(metrics.value);
      setQueueError(queue.status === "rejected");
      setSummaryError(metrics.status === "rejected");
      setLoading(false);
    });
    return () => { active = false; };
  }, [refreshVersion]);

  const setListFilters = (changes: Partial<Filters>) => {
    setPage(0);
    updateListParams.current(current => {
      const params = new URLSearchParams(current);
      params.delete("tab");
      const next = { ...readFilters(params), ...changes };
      if (next.detailStatus && !matchesPayoutFilter(next.detailStatus, next.filter)) {
        if (changes.filter !== undefined) next.detailStatus = "";
        else next.filter = "ALL";
      }
      const query = { q: next.query, status: next.filter === "ALL" ? "" : next.filter, detailStatus: next.detailStatus, ...next.advanced };
      for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      return params;
    }, { replace: true });
  };

  const filtered = useMemo(() => {
    const query = normalizeSearch(filters.query);
    const { min, max, from, to } = filters.advanced;
    const { detailStatus } = filters;
    const start = Date.parse(`${from}T00:00:00`);
    const end = Date.parse(`${to}T23:59:59.999`);
    const minimum = min ? Number(min) : NaN;
    const maximum = max ? Number(max) : NaN;
    return (payouts ?? []).filter(payout => {
      if (!matchesPayoutFilter(payout.status, filters.filter) || (detailStatus && detailStatus !== payout.status)) return false;
      if (query && !normalizeSearch(payoutSearchText(payout)).includes(query)) return false;
      const created = Date.parse(payout.createdAt);
      if (Number.isFinite(start) && !(created >= start)) return false;
      if (Number.isFinite(end) && !(created <= end)) return false;
      const amount = Number(payout.netAmount ?? NaN);
      if (Number.isFinite(minimum) && !(amount >= minimum)) return false;
      if (Number.isFinite(maximum) && !(amount <= maximum)) return false;
      return true;
    }).sort((a, b) => (sort.direction === "asc" ? 1 : -1) * comparePayouts(a, b, sort.key)
      || collator.compare(a.id, b.id));
  }, [filters, payouts, sort]);
  const chips = useMemo(() => payoutGroups.map(group => ({
    ...group,
    label: t(group.label),
    count: payouts && !queueError ? payouts.filter(row => matchesPayoutFilter(row.status, group.value)).length : undefined,
  })), [payouts, queueError, t]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const firstRow = currentPage * pageSize;
  const selected = payouts?.find(row => row.id === selectedId);

  const exportRequests = async () => {
    if (exporting || queueError || loading || !filtered.length) return;
    setExporting(true);
    try {
      await writeAdminExcel([
        ["STT", "Mã yêu cầu", "Sự kiện", "Ban tổ chức", "Số tiền", "Ngày gửi", "Trạng thái"].map(label => t(label)),
        ...filtered.map((row, index) => [index + 1, row.id, row.eventName ?? "", row.organizerName ?? "",
          Number.isFinite(row.netAmount) ? row.netAmount : "", dateTime(row.createdAt), t(payoutStatus(row.status).label)]),
      ], t("Yêu cầu rút tiền"), "HaloTicket-Yeu-cau-rut-tien.xlsx");
    } catch {
      toast.error(t("Không thể xuất danh sách yêu cầu rút tiền."));
    } finally {
      setExporting(false);
    }
  };

  const initial = formVersion ? defaultFilters : initialFilters;
  const filterField = (name: "min" | "max" | "from" | "to", label: string, type: "number" | "date") => (
    <label className="blog-filter-date">
      <span>{t(label)}</span>
      <input type={type} name={name} min={name === "to" ? initial.advanced.from : name === "max" ? initial.advanced.min || 0 : type === "number" ? 0 : undefined}
        defaultValue={initial.advanced[name]} className="blog-management-control w-full"
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const next = event.target.form?.elements.namedItem(name === "from" ? "to" : "max");
          if ((name === "min" || name === "from") && next instanceof HTMLInputElement) {
            next.min = event.target.value || (name === "min" ? "0" : "");
          }
        }} />
    </label>
  );

  return (
    <div className="blog-management-workspace admin-finance-workspace space-y-3">
      <header className="space-y-1">
        <nav aria-label={t("Đường dẫn")} className="flex flex-wrap items-center gap-2 text-sm font-semibold app-text-muted">
          <span className="app-text-brand">{t("Tài chính & Rút tiền")}</span><span aria-hidden="true">/</span>
          {selectedId ? <>
            <button type="button" className="app-text-brand hover:underline" onClick={() => setDetail()}>{t("Quản lý tài chính")}</button>
            <span aria-hidden="true">/</span><span aria-current="page">{t("Chi tiết yêu cầu rút tiền")}</span>
          </> : <span aria-current="page" className="app-text-main">{t("Quản lý tài chính")}</span>}
        </nav>
        <h1 className="blog-management-page-title">{t(selectedId ? "Chi tiết yêu cầu rút tiền" : "Quản lý tài chính")}</h1>
        {!selectedId && <p className="text-sm app-text-muted">{t("Theo dõi giải ngân và xử lý yêu cầu rút tiền của Ban tổ chức.")}</p>}
      </header>

      {selectedId && <PayoutDetailPanel key={selectedId} id={selectedId} row={selected} onBack={() => setDetail()} onRefresh={refresh} />}

      <div className="space-y-3" hidden={!!selectedId}>
        <FinanceOverview summary={summary} payouts={payouts} filter={filters.filter} summaryError={summaryError}
          loading={loading} onSelect={filter => setListFilters({ filter })} onRefresh={refresh} />

        <BlogFilterPanel key={formVersion} advancedLabel={t("Bộ lọc nâng cao")} initialAdvanced={initial.advanced}
          advancedFilters={{
            min: filterField("min", "Từ số tiền", "number"),
            max: filterField("max", "Đến số tiền", "number"),
            from: filterField("from", "Ngày gửi từ ngày", "date"),
            to: filterField("to", "Ngày gửi đến ngày", "date"),
          }}
          onApply={form => setListFilters({
            query: String(form.get("keyword") ?? "").trim(),
            detailStatus: String(form.get("detailStatus") ?? ""),
            advanced: {
              min: String(form.get("min") ?? ""),
              max: String(form.get("max") ?? ""),
              from: String(form.get("from") ?? ""),
              to: String(form.get("to") ?? ""),
            },
          })}
          onClear={() => { setListFilters(defaultFilters); setSort(defaultSort); setFormVersion(version => version + 1); }}
          chips={<FilterChipGroup<PayoutFilter> label={t("Lọc theo trạng thái")} options={chips} value={filters.filter}
            onChange={filter => setListFilters({ filter })} />}
        >
          <BlogFilterSearch label={t("Tìm theo mã yêu cầu, tên sự kiện, BTC…")} defaultValue={initial.query} />
          <BlogFilterSelect label={t("Trạng thái xử lý")} name="detailStatus" value={filters.detailStatus}>
            <option value="">{t("Tất cả")}</option>
            {Object.entries(payoutStatuses).map(([status, { label }]) => <option key={status} value={status}>{t(label)}</option>)}
          </BlogFilterSelect>
        </BlogFilterPanel>

        <section className="blog-management-panel space-y-2.5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
              {t("Danh sách yêu cầu rút tiền")}{payouts && !queueError ? ` (${filtered.length.toLocaleString("vi-VN")})` : ""}
            </h2>
            <div className="flex flex-wrap gap-2">
              <BlogRefresh loading={loading} onRefresh={refresh} />
              <BlogExport loading={exporting} disabled={loading || queueError || !filtered.length} onExport={() => void exportRequests()} />
            </div>
          </div>

          <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách yêu cầu rút tiền")} tabIndex={0}>
            <table ref={tableRef} style={tableStyle} className={`blog-management-table admin-finance-table ${tableClassName}`} aria-busy={loading}>
              {widths ? <BlogColGroup widths={widths} /> : (
                <colgroup>{columns.map(({ key }) => <col key={key} className={`finance-col-${key}`} />)}</colgroup>
              )}
              <thead><tr>{columns.map((column, index) => {
                const label = t(column.label);
                const resize = "fixed" in column ? undefined : <BlogResizeHandle {...resizeHandleProps(index, label)} />;
                const className = `finance-col-${column.key}`;
                if ("sort" in column) {
                  const direction = sort.key === column.key ? sort.direction : undefined;
                  return <BlogSortHeader key={column.key} direction={direction} className={className} resizeHandle={resize}
                    onSort={() => { setSort({ key: column.key, direction: direction === "asc" ? "desc" : "asc" }); setPage(0); }}>{label}</BlogSortHeader>;
                }
                return <th key={column.key} scope="col" className={className}>{label}{resize}</th>;
              })}</tr></thead>
              <tbody>
                {loading || queueError || filtered.length === 0 ? (
                  <BlogTableState columns={columns.length} loading={loading}
                    error={queueError ? t("Không thể tải yêu cầu tài chính. Vui lòng thử lại.") : undefined}
                    title={t(payouts?.length ? "Không có yêu cầu phù hợp." : "Chưa có yêu cầu rút tiền.")}>
                    {queueError && <button type="button" className="blog-management-control blog-management-button" onClick={refresh}>{t("Thử lại")}</button>}
                  </BlogTableState>
                ) : filtered.slice(firstRow, firstRow + pageSize).map((row, index) => {
                  const event = row.eventName?.trim() || t("Chưa có tên sự kiện");
                  const organizer = row.organizerName?.trim() || t("Chưa có tên ban tổ chức");
                  const status = payoutStatus(row.status);
                  return (
                    <tr key={row.id}>
                      <td className="text-center tabular-nums">{firstRow + index + 1}</td>
                      <td><span className="block truncate font-semibold" title={row.id}>{row.id}</span>
                        <span className="block truncate text-xs app-text-muted">{t(requestTypeLabel(row.requestType))}</span></td>
                      <td><span className="block truncate font-semibold" title={event}>{event}</span>
                        <span className="block truncate text-xs app-text-muted" title={organizer}>{organizer}</span></td>
                      <td className="text-right tabular-nums"><span className="block truncate whitespace-nowrap font-semibold" title={money(row.netAmount)}>{money(row.netAmount)}</span></td>
                      <td><span className="block truncate tabular-nums app-text-muted" title={dateTime(row.createdAt)}>{dateTime(row.createdAt)}</span></td>
                      <td><Badge variant={status.tone} title={t(status.label)} className={`max-w-full ${status.accent ?? ""}`}><span className="truncate">{t(status.label)}</span></Badge></td>
                      <td className="text-center"><button type="button" className="blog-management-control blog-management-button app-text-brand"
                        aria-label={`${t("Xem")} ${row.id}`} onClick={() => setDetail(row.id)}>{t("Xem")}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <BlogPagination compact page={currentPage} size={pageSize} total={queueError ? 0 : filtered.length}
            itemsLabel={t("yêu cầu")} onPage={setPage} onSize={size => { setPageSize(size); setPage(0); }} />
        </section>
      </div>
    </div>
  );
}

export default PaymentMonitoring;
