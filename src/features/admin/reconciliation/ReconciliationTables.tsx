import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  BlogColGroup,
  BlogPagination,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import type {
  PaidWithoutTicketsItem,
  PaymentExceptionItem,
  StockDiscrepancyItem,
} from "@/services/adminReconciliationApi";
import {
  DASH,
  present,
  shortId,
  summarizeExceptionDetail,
  type ExceptionSortKey,
  type PaidSortKey,
  type SortDirection,
  type StockSortKey,
} from "@/features/admin/reconciliationFilters";
import { CopyRef, CustomerCell, ReconciliationBadge } from "./reconciliationShared";
import { useReconciliationFormatters } from "./reconciliationFormatters";

const EX_COL_MIN_WIDTHS = [48, 155, 160, 125, 145, 110, 108, 125, 185, 130, 82] as const;
const PAID_COL_MIN_WIDTHS = [48, 170, 170, 130, 96, 120, 96, 145, 200] as const;
const STOCK_COL_MIN_WIDTHS = [48, 175, 125, 88, 76, 84, 118, 104, 210, 130, 82] as const;

interface SharedTableProps {
  loading: boolean;
  error: string | null;
  emptyMessage: string;
  onRetry: () => void;
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  initialWidths?: number[] | null;
  onWidthsChange?: (widths: number[] | null) => void;
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onRetry} className="blog-management-control blog-management-button">
      {t("Thử lại")}
    </button>
  );
}

export function ExceptionsTable({
  items,
  sort,
  onSort,
  onView,
  loading,
  error,
  emptyMessage,
  onRetry,
  page,
  size,
  total,
  onPage,
  onSize,
  initialWidths,
  onWidthsChange,
}: SharedTableProps & {
  items: PaymentExceptionItem[];
  sort: { key: ExceptionSortKey; direction: SortDirection } | null;
  onSort: (key: ExceptionSortKey) => void;
  onView: (item: PaymentExceptionItem) => void;
}) {
  const { t } = useTranslation();
  const fmt = useReconciliationFormatters();
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    EX_COL_MIN_WIDTHS.length,
    EX_COL_MIN_WIDTHS,
    { initialWidths, onWidthsChange },
  );

  const showRows = !loading && !error && items.length > 0;

  return (
    <>
      <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách cần xử lý")} tabIndex={0}>
        <table
          ref={tableRef}
          style={tableStyle}
          className={`blog-management-table reconciliation-table reconciliation-table-exceptions ${tableClassName}`}
          aria-busy={loading}
        >
          <BlogColGroup widths={widths} />
          <thead>
            <tr>
              <th scope="col" className="w-12 text-center">
                {t("STT")}
                <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
              </th>
              <BlogSortHeader
                direction={sort?.key === "order" ? sort.direction : undefined}
                onSort={() => onSort("order")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(1, t("Đơn hàng"))} />}
              >
                {t("Đơn hàng")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "customer" ? sort.direction : undefined}
                onSort={() => onSort("customer")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(2, t("Khách hàng"))} />}
              >
                {t("Khách hàng")}
              </BlogSortHeader>
              <th scope="col">
                {t("Thanh toán")}
                <BlogResizeHandle {...resizeHandleProps(3, t("Thanh toán"))} />
              </th>
              <BlogSortHeader
                direction={sort?.key === "kind" ? sort.direction : undefined}
                onSort={() => onSort("kind")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(4, t("Loại sự cố"))} />}
              >
                {t("Loại sự cố")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "amount" ? sort.direction : undefined}
                onSort={() => onSort("amount")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(5, t("Số tiền"))} />}
              >
                {t("Số tiền")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "provider" ? sort.direction : undefined}
                onSort={() => onSort("provider")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(6, t("Cổng thanh toán"))} />}
              >
                {t("Cổng thanh toán")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "status" ? sort.direction : undefined}
                onSort={() => onSort("status")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(7, t("Trạng thái"))} />}
              >
                {t("Trạng thái")}
              </BlogSortHeader>
              <th scope="col">
                {t("Chi tiết")}
                <BlogResizeHandle {...resizeHandleProps(8, t("Chi tiết"))} />
              </th>
              <BlogSortHeader
                direction={sort?.key === "createdAt" ? sort.direction : undefined}
                onSort={() => onSort("createdAt")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(9, t("Tạo lúc"))} />}
              >
                {t("Tạo lúc")}
              </BlogSortHeader>
              <th scope="col" className="text-right">{t("Thao tác")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && <BlogTableState columns={EX_COL_MIN_WIDTHS.length} loading />}
            {!loading && error && (
              <BlogTableState columns={EX_COL_MIN_WIDTHS.length} error={error}>
                <RetryButton onRetry={onRetry} />
              </BlogTableState>
            )}
            {!loading && !error && items.length === 0 && (
              <BlogTableState columns={EX_COL_MIN_WIDTHS.length} title={emptyMessage} />
            )}
            {showRows && items.map((item, idx) => {
              const { summary: detailSummary, truncated } = summarizeExceptionDetail(item.detail);
              return (
                <tr key={item.id}>
                  <td className="text-center font-bold tabular-nums">{page * size + idx + 1}</td>
                  <td>
                    <p className="font-bold app-text-main truncate" title={item.bookingCode || item.bookingId || undefined}>
                      {item.bookingCode || shortId(item.bookingId)}
                    </p>
                    {present(item.eventTitle) && (
                      <p className="mt-0.5 text-[11px] app-text-muted truncate" title={present(item.eventTitle) ?? undefined}>
                        {t("Sự kiện")}: {present(item.eventTitle)}
                      </p>
                    )}
                  </td>
                  <td><CustomerCell item={item} /></td>
                  <td>
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold app-text-main truncate">{present(item.paymentMethod) ?? DASH}</p>
                      {item.paymentId ? (
                        <CopyRef value={item.paymentId} />
                      ) : (
                        <p className="text-[11px] app-text-muted">{t("Chưa có mã thanh toán")}</p>
                      )}
                    </div>
                  </td>
                  <td className="font-medium app-text-main">{fmt.kindLabel(item.kind)}</td>
                  <td className="text-right whitespace-nowrap font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {fmt.money(item.amount)}
                  </td>
                  <td className="whitespace-nowrap">
                    {present(item.provider) ? (
                      <ReconciliationBadge tone="slate">{present(item.provider)}</ReconciliationBadge>
                    ) : (
                      <span className="app-text-muted">{DASH}</span>
                    )}
                  </td>
                  <td>
                    <div className="flex flex-col items-start gap-1">
                      <ReconciliationBadge tone={fmt.statusTone(item.status)}>
                        {fmt.statusLabel(item.status)}
                      </ReconciliationBadge>
                      {item.status === "RESOLVED" && item.resolvedBy === "system" && (
                        <ReconciliationBadge tone="slate">{t("Tự động đã xử lý")}</ReconciliationBadge>
                      )}
                    </div>
                  </td>
                  <td className="max-w-56 text-xs app-text-muted">
                    {detailSummary ? (
                      <div>
                        <p className="reconciliation-detail-clamp">{detailSummary}</p>
                        {truncated && (
                          <button
                            type="button"
                            onClick={() => onView(item)}
                            className="mt-0.5 text-[11px] font-semibold text-brand-primary hover:underline cursor-pointer"
                          >
                            {t("Xem thêm")}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span>{DASH}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-xs tabular-nums app-text-muted">{fmt.time(item.createdAt)}</td>
                  <td className="text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onView(item)}
                      className="blog-management-control blog-management-button text-xs"
                    >
                      {t("Xem")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!error && (
        <BlogPagination
          page={page}
          size={size}
          total={total}
          onPage={onPage}
          onSize={onSize}
          itemsLabel={t("bản ghi")}
          compact
        />
      )}
    </>
  );
}

export function PaidWithoutTicketsTable({
  items,
  pending,
  sort,
  onSort,
  onView,
  onRepublish,
  loading,
  error,
  emptyMessage,
  onRetry,
  page,
  size,
  total,
  onPage,
  onSize,
  initialWidths,
  onWidthsChange,
}: SharedTableProps & {
  items: PaidWithoutTicketsItem[];
  pending: Record<string, number>;
  sort: { key: PaidSortKey; direction: SortDirection } | null;
  onSort: (key: PaidSortKey) => void;
  onView: (item: PaidWithoutTicketsItem) => void;
  onRepublish: (item: PaidWithoutTicketsItem) => void;
}) {
  const { t } = useTranslation();
  const fmt = useReconciliationFormatters();
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    PAID_COL_MIN_WIDTHS.length,
    PAID_COL_MIN_WIDTHS,
    { initialWidths, onWidthsChange },
  );

  const showRows = !loading && !error && items.length > 0;

  return (
    <>
      <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách đơn thiếu vé")} tabIndex={0}>
        <table
          ref={tableRef}
          style={tableStyle}
          className={`blog-management-table reconciliation-table reconciliation-table-paid ${tableClassName}`}
          aria-busy={loading}
        >
          <BlogColGroup widths={widths} />
          <thead>
            <tr>
              <th scope="col" className="w-12 text-center">
                {t("STT")}
                <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
              </th>
              <BlogSortHeader
                direction={sort?.key === "order" ? sort.direction : undefined}
                onSort={() => onSort("order")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(1, t("Đơn hàng"))} />}
              >
                {t("Đơn hàng")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "customer" ? sort.direction : undefined}
                onSort={() => onSort("customer")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(2, t("Khách hàng"))} />}
              >
                {t("Khách hàng")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "amount" ? sort.direction : undefined}
                onSort={() => onSort("amount")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(3, t("Thanh toán"))} />}
              >
                {t("Thanh toán")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "expected" ? sort.direction : undefined}
                onSort={() => onSort("expected")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(4, t("Vé dự kiến"))} />}
              >
                {t("Vé dự kiến")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "issued" ? sort.direction : undefined}
                onSort={() => onSort("issued")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(5, t("Vé đã phát hành"))} />}
              >
                {t("Vé đã phát hành")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-center"
                direction={sort?.key === "missing" ? sort.direction : undefined}
                onSort={() => onSort("missing")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(6, t("Còn thiếu"))} />}
              >
                {t("Còn thiếu")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "age" ? sort.direction : undefined}
                onSort={() => onSort("age")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(7, t("Đã thanh toán cách đây"))} />}
              >
                {t("Đã thanh toán cách đây")}
              </BlogSortHeader>
              <th scope="col" className="text-right">{t("Thao tác")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && <BlogTableState columns={PAID_COL_MIN_WIDTHS.length} loading />}
            {!loading && error && (
              <BlogTableState columns={PAID_COL_MIN_WIDTHS.length} error={error}>
                <RetryButton onRetry={onRetry} />
              </BlogTableState>
            )}
            {!loading && !error && items.length === 0 && (
              <BlogTableState columns={PAID_COL_MIN_WIDTHS.length} title={emptyMessage} />
            )}
            {showRows && items.map((item, idx) => {
              const missing = Math.max(0, item.expectedTickets - item.issuedTickets);
              const isPending = Boolean(pending[item.bookingId]);
              return (
                <tr key={item.bookingId}>
                  <td className="text-center font-bold tabular-nums">{page * size + idx + 1}</td>
                  <td>
                    <p className="font-bold app-text-main truncate" title={item.bookingCode || item.bookingId}>
                      {item.bookingCode || shortId(item.bookingId)}
                    </p>
                    <p className="mt-0.5 text-[11px] app-text-muted truncate" title={present(item.eventTitle) ?? undefined}>
                      {t("Sự kiện")}: {present(item.eventTitle) ?? DASH}
                    </p>
                  </td>
                  <td><CustomerCell item={item} /></td>
                  <td>
                    <p className="font-semibold app-text-main truncate">{present(item.paymentMethod) ?? DASH}</p>
                    <p className="mt-0.5 whitespace-nowrap font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {fmt.money(item.amount)}
                    </p>
                  </td>
                  <td className="text-right font-semibold tabular-nums">{fmt.formatNumber(item.expectedTickets)}</td>
                  <td className="text-right font-semibold tabular-nums">{fmt.formatNumber(item.issuedTickets)}</td>
                  <td className="text-center whitespace-nowrap">
                    <ReconciliationBadge tone="rose">{t("Thiếu {{count}} vé", { count: missing })}</ReconciliationBadge>
                  </td>
                  <td className="whitespace-nowrap tabular-nums app-text-main">{fmt.minutesText(item.minutesSincePaid)}</td>
                  <td className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onView(item)}
                        className="blog-management-control blog-management-button text-xs"
                      >
                        {t("Xem")}
                      </button>
                      {isPending ? (
                        <span role="status" className="inline-flex items-center gap-1.5 px-2.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                          <RefreshCw aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />
                          {t("Đang phát hành lại…")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRepublish(item)}
                          className="blog-management-control blog-management-button blog-management-create text-xs"
                        >
                          {t("Phát hành lại vé")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!error && (
        <BlogPagination
          page={page}
          size={size}
          total={total}
          onPage={onPage}
          onSize={onSize}
          itemsLabel={t("đơn hàng")}
          compact
        />
      )}
    </>
  );
}

export function StockDiscrepanciesTable({
  items,
  sort,
  onSort,
  onView,
  loading,
  error,
  emptyMessage,
  onRetry,
  page,
  size,
  total,
  onPage,
  onSize,
  initialWidths,
  onWidthsChange,
}: SharedTableProps & {
  items: StockDiscrepancyItem[];
  sort: { key: StockSortKey; direction: SortDirection } | null;
  onSort: (key: StockSortKey) => void;
  onView: (item: StockDiscrepancyItem) => void;
}) {
  const { t } = useTranslation();
  const fmt = useReconciliationFormatters();
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    STOCK_COL_MIN_WIDTHS.length,
    STOCK_COL_MIN_WIDTHS,
    { initialWidths, onWidthsChange },
  );

  const n = (v?: number | null) => (typeof v === "number" ? fmt.formatNumber(v) : fmt.unknown);
  const showRows = !loading && !error && items.length > 0;

  return (
    <>
      <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách hạng vé lệch kho")} tabIndex={0}>
        <table
          ref={tableRef}
          style={tableStyle}
          className={`blog-management-table reconciliation-table reconciliation-table-stock ${tableClassName}`}
          aria-busy={loading}
        >
          <BlogColGroup widths={widths} />
          <thead>
            <tr>
              <th scope="col" className="w-12 text-center">
                {t("STT")}
                <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
              </th>
              <BlogSortHeader
                direction={sort?.key === "event" ? sort.direction : undefined}
                onSort={() => onSort("event")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(1, t("Sự kiện"))} />}
              >
                {t("Sự kiện")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "ticketType" ? sort.direction : undefined}
                onSort={() => onSort("ticketType")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(2, t("Hạng vé"))} />}
              >
                {t("Hạng vé")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "initial" ? sort.direction : undefined}
                onSort={() => onSort("initial")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(3, t("Phát hành"))} />}
              >
                {t("Phát hành")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "remaining" ? sort.direction : undefined}
                onSort={() => onSort("remaining")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(4, t("Còn lại"))} />}
              >
                {t("Còn lại")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "held" ? sort.direction : undefined}
                onSort={() => onSort("held")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(5, t("Đang giữ"))} />}
              >
                {t("Đang giữ")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "issued" ? sort.direction : undefined}
                onSort={() => onSort("issued")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(6, t("Vé đã phát hành"))} />}
              >
                {t("Vé đã phát hành")}
              </BlogSortHeader>
              <BlogSortHeader
                className="text-right"
                direction={sort?.key === "reservations" ? sort.direction : undefined}
                onSort={() => onSort("reservations")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(7, t("Phiếu giữ chỗ"))} />}
              >
                {t("Phiếu giữ chỗ")}
              </BlogSortHeader>
              <BlogSortHeader
                direction={sort?.key === "diff" ? sort.direction : undefined}
                onSort={() => onSort("diff")}
                resizeHandle={<BlogResizeHandle {...resizeHandleProps(8, t("Chênh lệch"))} />}
              >
                {t("Chênh lệch")}
              </BlogSortHeader>
              <th scope="col">
                {t("Ghi chú")}
                <BlogResizeHandle {...resizeHandleProps(9, t("Ghi chú"))} />
              </th>
              <th scope="col" className="text-right">{t("Thao tác")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && <BlogTableState columns={STOCK_COL_MIN_WIDTHS.length} loading />}
            {!loading && error && (
              <BlogTableState columns={STOCK_COL_MIN_WIDTHS.length} error={error}>
                <RetryButton onRetry={onRetry} />
              </BlogTableState>
            )}
            {!loading && !error && items.length === 0 && (
              <BlogTableState columns={STOCK_COL_MIN_WIDTHS.length} title={emptyMessage} />
            )}
            {showRows && items.map((item, idx) => {
              const diffs = fmt.stockDifferences(item);
              const noteCodes = fmt.stockNotes(item);
              return (
                <tr key={item.ticketTypeId}>
                  <td className="text-center font-bold tabular-nums">{page * size + idx + 1}</td>
                  <td>
                    {present(item.eventTitle) ? (
                      <p className="font-bold app-text-main truncate" title={present(item.eventTitle) ?? undefined}>
                        {present(item.eventTitle)}
                      </p>
                    ) : (
                      <p className="font-semibold app-text-muted">{t("không rõ tên")}</p>
                    )}
                    <p className="mt-0.5 text-[11px] font-mono app-text-muted">{shortId(item.eventId)}</p>
                  </td>
                  <td className="font-semibold app-text-main">
                    <span className="truncate block" title={item.name || item.ticketTypeId}>
                      {item.name || shortId(item.ticketTypeId)}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">
                    {typeof item.initial === "number" ? (
                      <span className="font-semibold">{n(item.initial)}</span>
                    ) : (
                      <span className="app-text-muted text-xs">{t("Chưa ghi nhận")}</span>
                    )}
                  </td>
                  <td className="text-right font-semibold tabular-nums">{n(item.remaining)}</td>
                  <td className="text-right font-semibold tabular-nums">{n(item.held)}</td>
                  <td className="text-right font-semibold tabular-nums">{n(item.issued)}</td>
                  <td className="text-right font-semibold tabular-nums">{n(item.heldByReservations)}</td>
                  <td>
                    {diffs.length === 0 ? (
                      <ReconciliationBadge tone="emerald">{t("Khớp")}</ReconciliationBadge>
                    ) : (
                      <div className="flex flex-col items-start gap-1">
                        {diffs.map((d) => (
                          <ReconciliationBadge key={d.text} tone={d.tone}>{d.text}</ReconciliationBadge>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="max-w-52 text-xs app-text-muted">
                    {noteCodes.length === 0 ? (
                      "-"
                    ) : (
                      <ul className="space-y-0.5">
                        {noteCodes.map((c) => <li key={c} className="leading-snug">{fmt.noteLabel(c)}</li>)}
                      </ul>
                    )}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onView(item)}
                      className="blog-management-control blog-management-button text-xs"
                    >
                      {t("Xem")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!error && (
        <BlogPagination
          page={page}
          size={size}
          total={total}
          onPage={onPage}
          onSize={onSize}
          itemsLabel={t("hạng vé")}
          compact
        />
      )}
    </>
  );
}
