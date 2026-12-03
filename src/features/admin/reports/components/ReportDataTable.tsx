import { useMemo, type ReactNode } from "react";
import { Download, Loader2 } from "lucide-react";
import {
  BlogColGroup,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import type { SortDirection } from "@/services/adminReportsApi";
import { number } from "@/utils/reportUtils";
import { useReportTranslation } from "./useReportTranslation";

export interface ReportTableColumn<T> {
  key: string;
  label: string;
  minWidth: number;
  maxWidth?: number;
  align?: "left" | "center" | "right";
  sortKey?: string;
  cellClassName?: string;
  render: (row: T, rowIndex: number) => ReactNode;
}

export interface ReportDataTableProps<T> {
  title: string;
  icon: ReactNode;
  itemLabel: string;
  rows: T[];
  rowKey: (row: T) => string;
  columns: ReportTableColumn<T>[];
  page: number;
  size: number;
  totalElements: number;
  loading: boolean;
  refreshing: boolean;
  exportingExcel: boolean;
  error?: string | null;
  emptyTitle?: string;
  sortKey?: string;
  sortDir?: SortDirection;
  onSort?: (key: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onRefresh: () => void;
  onExportExcel: () => void;
  onRetry?: () => void;
  extraEmptyAction?: ReactNode;
  headerRightExtra?: ReactNode;
}

export function ReportDataTable<T>(props: ReportDataTableProps<T>) {
  const columnStructureKey = props.columns.map((c) => c.key).join("|");
  return <ReportDataTableInner key={columnStructureKey} {...props} />;
}

function ReportDataTableInner<T>({
  title,
  icon,
  itemLabel,
  rows,
  rowKey,
  columns,
  page,
  size,
  totalElements,
  loading,
  refreshing,
  exportingExcel,
  error = null,
  emptyTitle,
  sortKey,
  sortDir,
  onSort,
  onPageChange,
  onPageSizeChange,
  onRefresh,
  onExportExcel,
  onRetry,
  extraEmptyAction,
  headerRightExtra,
}: ReportDataTableProps<T>) {
  const { t, locale } = useReportTranslation();

  // Thêm cột STT ở đầu bảng
  const minWidths = useMemo(
    () => [44, ...columns.map((col) => col.minWidth)],
    [columns],
  );
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } =
    useResizableColumns(columns.length + 1, minWidths);

  const totalColCount = columns.length + 1;
  const zeroBasedPage = Math.max(0, page - 1);

  return (
    <section className="blog-management-panel p-4 space-y-3 min-w-0">
      {/* Header bảng chuẩn: Trái (Icon + Tiêu đề + Tổng bản ghi), Phải (Làm mới + Xuất Excel) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-brand-primary shrink-0" aria-hidden="true">
            {icon}
          </span>
          <h2 className="text-sm font-bold app-text-main truncate">
            {title}{" "}
            <span className="font-bold tabular-nums app-text-muted">
              ({number(totalElements, locale)})
            </span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerRightExtra}
          <BlogRefresh loading={loading || refreshing} onRefresh={onRefresh} />
          <button
            type="button"
            onClick={onExportExcel}
            disabled={loading || exportingExcel || totalElements === 0}
            className="blog-management-control blog-management-button report-table-export-btn transition-colors"
          >
            {exportingExcel ? (
              <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            <span>{exportingExcel ? t("Đang xuất…") : t("Xuất Excel")}</span>
          </button>
        </div>
      </div>

      {/* Bảng dữ liệu co giãn cột */}
      <div className="blog-management-table-scroll report-table-scroll" tabIndex={0} role="region" aria-label={title}>
        <table
          ref={tableRef}
          style={tableStyle}
          className={`blog-management-table report-data-table ${tableClassName}`}
        >
          <BlogColGroup widths={widths ?? minWidths} />
          <thead>
            <tr>
              <th
                scope="col"
                className="report-cell-center"
                style={{ minWidth: minWidths[0] }}
              >
                <span>{t("STT")}</span>
                <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
              </th>
              {columns.map((col, idx) => {
                const colIdx = idx + 1;
                const alignClass = `report-cell-${col.align ?? "left"}`;
                const handle = idx < columns.length - 1 ? (
                  <BlogResizeHandle {...resizeHandleProps(colIdx, col.label)} />
                ) : undefined;
                if (col.sortKey && onSort) {
                  return (
                    <BlogSortHeader
                      key={col.key}
                      direction={sortKey === col.sortKey ? sortDir : undefined}
                      onSort={() => onSort(col.sortKey!)}
                      className={alignClass}
                      resizeHandle={handle}
                    >
                      {col.label}
                    </BlogSortHeader>
                  );
                }
                return (
                  <th
                    key={col.key}
                    scope="col"
                    style={{
                      minWidth: `${col.minWidth}px`,
                      ...(col.maxWidth ? { maxWidth: `${col.maxWidth}px` } : {}),
                    }}
                    className={alignClass}
                  >
                    <span>{col.label}</span>
                    {handle}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <BlogTableState columns={totalColCount} loading />
            ) : error && rows.length === 0 ? (
              <BlogTableState columns={totalColCount} error={error}>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="blog-management-control blog-management-button text-xs"
                  >
                    {t("Thử lại")}
                  </button>
                )}
              </BlogTableState>
            ) : rows.length === 0 ? (
              <BlogTableState
                columns={totalColCount}
                title={emptyTitle || t("Chưa có dữ liệu")}
              >
                {extraEmptyAction}
              </BlogTableState>
            ) : (
              rows.map((row, idx) => {
                const stt = zeroBasedPage * size + idx + 1;
                return (
                  <tr
                    key={rowKey(row)}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="report-cell-center tabular-nums font-semibold app-text-muted">
                      {stt}
                    </td>
                    {columns.map((col) => {
                      const alignClass = `report-cell-${col.align ?? "left"}`;
                      return (
                        <td
                          key={col.key}
                          style={{
                            minWidth: `${col.minWidth}px`,
                            ...(col.maxWidth ? { maxWidth: `${col.maxWidth}px` } : {}),
                          }}
                          className={`${alignClass} ${col.cellClassName ?? ""}`}
                        >
                          <div className="report-cell-content">{col.render(row, idx)}</div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer phân trang rút gọn chuẩn HaloTicket Admin */}
      <BlogPagination
        page={zeroBasedPage}
        size={size}
        total={totalElements}
        itemsLabel={itemLabel}
        compact
        onPage={(nextZeroBased) => onPageChange(nextZeroBased + 1)}
        onSize={(nextSize) => onPageSizeChange(nextSize)}
      />
    </section>
  );
}
