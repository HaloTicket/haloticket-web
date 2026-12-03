import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Eye, List } from "lucide-react";
import { BlogRowMenu } from "@/components/blog/management/BlogManagementTable";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { adminTransferApi, type TransferAction, type TransferFilters, type TransferList, type TransferRows } from "@/services/adminTransferApi";
import type { ReportTableColumn } from "../reports/components/ReportDataTable";
import { TransferDataTable } from "./TransferDataTable";
import { TransferDetails, TransferStatus } from "./TransferDetails";
import { TransferFilterField, TransferFilterSelect, TransferFiltersPanel } from "./TransferFiltersPanel";
import { actionNames, allowedActions, amount, issueDescription, issueLabel, issueTypes, listStatuses, standardDate, statusInfo, validFilters, type Translate } from "./transferPresentation";
import { useTransferRequest } from "./useTransferRequest";

type Row = TransferRows[TransferList];
type Detail = { id: string; action?: TransferAction; kind: TransferList };
type RowColumn = ReportTableColumn<Row> & { exportValue?: (row: Row) => string | number };
const dash = "—";

function CellText({ value, sub }: { value?: string | null; sub?: string | null }) {
  return <div className="min-w-0"><span className="transfer-ellipsis font-semibold app-text-main" title={value ?? undefined}>{value || dash}</span>
    {sub && <span className="transfer-ellipsis mt-0.5 text-xs app-text-muted" title={sub}>{sub}</span>}</div>;
}

export function TransferListTab({ kind, eventId, t }: { kind: TransferList; eventId: string; t: Translate }) {
  const [filters, setFilters] = useState<TransferFilters>({ page: 0, size: 10, eventId });
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const debouncedSearch = useDebouncedValue(search.trim());
  const query = useMemo(() => ({ ...filters, q: debouncedSearch }), [filters, debouncedSearch]);
  const request = useCallback((signal: AbortSignal) => adminTransferApi.list(kind, query, signal), [kind, query]);
  const { data, previousData, loading, failed, refresh } = useTransferRequest(request, validFilters(filters));
  const error = failed ? t("Không tải được danh sách chuyển nhượng.", "Could not load transfer records.") : null;
  const pageCount = data?.page.totalPages;

  if (typeof pageCount === "number" && filters.page >= pageCount && filters.page > 0) {
    setFilters({ ...filters, page: Math.max(0, pageCount - 1) });
  }

  function patch(next: Partial<TransferFilters>) {
    setFilters((previous) => ({ ...previous, ...next, page: next.page ?? 0 }));
  }
  function changeSearch(value: string) {
    setSearch(value);
    if (filters.page > 0) patch({ page: 0 });
  }

  const title = kind === "listings" ? t("Danh sách tin đăng bán lại", "Resale listings") :
    kind === "gifts" ? t("Lịch sử tặng vé", "Gift transfers") : t("Vấn đề chuyển nhượng", "Transfer issues");
  const placeholder = kind === "listings" ? t("Tìm mã tin đăng, mã vé, người bán...", "Find listing codes, ticket codes or sellers...") :
    kind === "gifts" ? t("Tìm mã giao dịch, mã vé, người tặng hoặc nhận...", "Find transfer codes, ticket codes, senders or recipients...") :
      t("Tìm mã tin đăng, mã giao dịch hoặc sự kiện...", "Find listing codes, transfer codes or events...");
  const rowStatuses = [...new Set([...listStatuses[kind], ...Object.keys(data?.counts ?? {}).filter((key) => key !== "ALL")])];
  const chipOptions = [{ label: t("Tất cả", "All"), value: "", count: data?.counts.ALL }, ...rowStatuses.map((status) => {
    const [vi, en, , semanticColor] = statusInfo(status, kind);
    return { label: t(vi, en), value: status, count: data ? (data.counts[status] ?? 0) : undefined, semanticColor };
  })];
  const eventFilters = [
    { field: "organizerId" as const, label: t("Ban tổ chức", "Organizer"), options: previousData?.organizers ?? [] },
    { field: "eventId" as const, label: t("Sự kiện", "Event"), options: previousData?.eventOptions ?? [] },
  ];
  const issueFilters = [
    { field: "type" as const, label: t("Loại vấn đề", "Issue type"), options: Object.entries(issueTypes).map(([id, labels]) => ({ id, name: t(...labels) })) },
    { field: "severity" as const, label: t("Mức độ", "Severity"), options: ["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((id) => {
      const [vi, en] = statusInfo(id);
      return { id, name: t(vi, en) };
    }) },
  ];

  const plain = (key: string, label: string, minWidth: number, value: (row: Row) => string | null | undefined): RowColumn => ({
    key, label, minWidth, render: (row) => <CellText value={value(row)} />, exportValue: (row) => value(row) ?? "",
  });
  const price = (key: string, label: string, value: (row: Row) => number | null | undefined): RowColumn => ({
    key, label, minWidth: 100, align: "right", render: (row) => amount(value(row)), exportValue: (row) => value(row) ?? "",
  });
  const time = (label: string): RowColumn => plain("time", label, 140, (row) => standardDate("type" in row ? row.detectedAt : row.createdAt));
  const status: RowColumn = {
    key: "status", label: t("Trạng thái", "Status"), minWidth: 122,
    render: (row) => <TransferStatus status={row.status} kind={kind} t={t} />,
    exportValue: (row) => { const [vi, en] = statusInfo(row.status, kind); return t(vi, en); },
  };
  const code = plain("code", kind === "listings" ? t("Mã tin đăng", "Listing code") : t("Mã giao dịch", "Transfer code"), 120, (row) => "code" in row ? row.code : null);
  const eventColumn: RowColumn = {
    key: "event", label: t("Sự kiện / Hạng vé", "Event / Ticket tier"), minWidth: 195,
    render: (row) => <CellText value={row.eventTitle} sub={"ticketType" in row ? row.ticketType : row.organizerName} />,
    exportValue: (row) => [row.eventTitle, "ticketType" in row ? row.ticketType : row.organizerName].filter(Boolean).join(" / "),
  };
  let columns: RowColumn[];
  if (kind === "listings") {
    columns = [
      code, eventColumn, plain("seller", t("Người bán", "Seller"), 155, (row) => "seller" in row ? row.seller : null),
      price("originalPrice", t("Giá gốc", "Original price"), (row) => "originalPrice" in row ? row.originalPrice : null),
      price("price", t("Giá đăng bán", "Listing price"), (row) => "price" in row ? row.price : null),
      status, time(t("Thời gian đăng", "Listed at")),
    ];
  } else if (kind === "gifts") {
    columns = [
      code, eventColumn, plain("sender", t("Người tặng", "Sender"), 155, (row) => "sender" in row ? row.sender : null),
      plain("recipient", t("Người nhận", "Recipient"), 155, (row) => "recipient" in row ? row.recipient : null),
      status, time(t("Thời gian gửi", "Sent at")),
    ];
  } else {
    columns = [
      { key: "problem", label: t("Vấn đề", "Issue"), minWidth: 210,
        render: (row) => "type" in row && <CellText value={issueLabel(row.type, t)} sub={issueDescription(row, t)} />,
        exportValue: (row) => "type" in row ? issueLabel(row.type, t) : "" },
      plain("reference", t("Giao dịch liên quan", "Related transfer"), 140, (row) => "referenceId" in row ? row.referenceId : null),
      plain("event", t("Sự kiện", "Event"), 160, (row) => row.eventTitle),
      time(t("Thời gian phát hiện", "Detected at")),
      { key: "severity", label: t("Mức độ", "Severity"), minWidth: 110,
        render: (row) => "type" in row && <TransferStatus status={row.severity} t={t} />,
        exportValue: (row) => { const [vi, en] = statusInfo("type" in row ? row.severity : ""); return t(vi, en); } },
      status,
    ];
  }
  const exportable = columns.filter((col) => col.exportValue);
  columns.push({
    key: "actions", label: t("Thao tác", "Actions"), minWidth: 112, align: "center",
    render: (row) => {
      const actions = allowedActions(row);
      return <div className="transfer-row-actions">
        <button type="button" className="blog-management-icon transfer-link-button" aria-label={t("Xem chi tiết", "View details")}
          title={t("Xem chi tiết", "View details")} onClick={() => setDetail({ kind, id: row.id })}>
          <Eye className="size-4" aria-hidden="true" />
        </button>
        {actions.length > 0 && <BlogRowMenu label={t("Thao tác khác", "More actions")}>
          {actions.map((action) => <button key={action} type="button" role="menuitem"
            onClick={() => setDetail({ kind, id: row.id, action })}>{t(...actionNames[action])}</button>)}
        </BlogRowMenu>}
      </div>;
    },
  });

  const dateFields: ReactNode = <>
    <TransferFilterField name="from" type="date" label={t("Từ ngày", "From")} filters={filters} patch={patch} />
    <TransferFilterField name="to" type="date" label={t("Đến ngày", "To")} filters={filters} patch={patch} />
  </>;

  return <>
    <TransferFiltersPanel t={t} filters={{ ...filters, q: search }} placeholder={placeholder}
      options={kind === "issues" ? issueFilters : eventFilters}
      patch={(next) => next.q === undefined ? patch(next) : changeSearch(next.q)}
      reset={() => { setSearch(""); setFilters({ page: 0, size: 10 }); }}
      chips={{ label: t("Trạng thái chuyển nhượng", "Transfer status"), value: filters.status ?? "", options: chipOptions, onChange: (status) => patch({ status }) }}
      advanced={<>
        {kind === "issues" ? eventFilters.map((filter) => <TransferFilterSelect key={filter.field} filter={filter}
          value={String(filters[filter.field] ?? "")} patch={patch} t={t} />) :
          <TransferFilterField name="ticketType" type="text" label={t("Hạng vé", "Ticket tier")} filters={filters} patch={patch} />}
        {kind === "listings" && <>
          <TransferFilterField name="minPrice" type="number" label={t("Giá từ", "Minimum price")} filters={filters} patch={patch} />
          <TransferFilterField name="maxPrice" type="number" label={t("Giá đến", "Maximum price")} filters={filters} patch={patch} />
        </>}
        {kind === "gifts" && <TransferFilterSelect t={t} value={filters.recipientVerified}
          patch={patch} filter={{ field: "recipientVerified", label: t("Xác minh người nhận", "Recipient verification"), options: [
            { id: "true", name: t("Đã xác minh", "Verified") },
            { id: "false", name: t("Chưa xác minh", "Not verified") },
          ] }} />}
        {dateFields}
      </>} />
    <TransferDataTable<Row> title={title} icon={<List className="size-4" aria-hidden="true" />} itemLabel={t("bản ghi", "records")}
      data={data?.page} rowKey={(row) => row.id} columns={columns} page={filters.page + 1} size={filters.size}
      loading={loading} refreshing={loading && !!data} error={error} onRetry={refresh} onRefresh={refresh} t={t}
      onPageChange={(page) => patch({ page: page - 1 })} onPageSizeChange={(size) => patch({ size })}
      fetchPage={async (page, size) => (await adminTransferApi.list(kind, { ...query, page, size })).page}
      exportColumns={exportable.map(({ label }) => label)}
      exportRow={(row) => exportable.map(({ exportValue }) => exportValue?.(row) ?? "")}
      file={"ticket-transfer-" + kind} />
    {detail && <TransferDetails key={detail.kind + detail.id} kind={detail.kind} id={detail.id} initialAction={detail.action} t={t}
      onClose={() => setDetail(undefined)} onChange={refresh} onRelated={(kind, id) => setDetail({ kind, id })} />}
  </>;
}
