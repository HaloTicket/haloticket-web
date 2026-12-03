import type { ComponentProps, ReactNode } from "react";
import { List } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  BlogColGroup,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import "@/components/blog/management/blogManagement.css";

export type InteractionSortColumn = "createdAt" | "rating" | "riskScore" | "assessedAt";

interface InteractionTableProps<SortColumn extends InteractionSortColumn> {
  label: string;
  columns: string[];
  loading: boolean;
  error: string | null;
  empty: string;
  hasRows: boolean;
  onRefresh: () => void;
  pagination: ComponentProps<typeof BlogPagination>;
  sort: {
    columns: Partial<Record<string, SortColumn>>;
    active: SortColumn;
    direction: "ASC" | "DESC";
    onSort: (column: SortColumn) => void;
  };
  children: ReactNode;
}

export function InteractionTable<SortColumn extends InteractionSortColumn>({
  label, columns, loading, error, empty, hasRows, onRefresh, pagination, sort, children,
}: InteractionTableProps<SortColumn>) {
  const { t, i18n } = useTranslation();
  const total = new Intl.NumberFormat(i18n.language).format(pagination.total);
  const headers = ["STT", ...columns];
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(headers.length);

  return (
    <section className="blog-management-workspace min-w-0">
      <div className="blog-management-panel space-y-3 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <List className="size-5 text-brand-primary" aria-hidden="true" />
            {t(label)} ({total})
          </h2>
          <BlogRefresh loading={loading} onRefresh={onRefresh} />
        </div>
        <div className="blog-management-table-scroll" role="region" aria-label={label} tabIndex={0}>
          <table ref={tableRef} className={`blog-management-table ${tableClassName}`} style={tableStyle} aria-label={label} aria-busy={loading}>
            <BlogColGroup widths={widths} />
            <thead>
              <tr>
                {headers.map((column, index) => {
                  const title = t(column);
                  const sortColumn = sort.columns[column];
                  const resizeHandle = <BlogResizeHandle {...resizeHandleProps(index, title)} />;
                  if (sortColumn) {
                    return (
                      <BlogSortHeader
                        key={column}
                        direction={sort.active === sortColumn ? (sort.direction === "ASC" ? "asc" : "desc") : undefined}
                        onSort={() => sort.onSort(sortColumn)}
                        resizeHandle={resizeHandle}
                      >
                        {title}
                      </BlogSortHeader>
                    );
                  }
                  return (
                    <th key={column} scope="col" className={index === 0 ? "w-16" : undefined}>
                      {title}
                      {resizeHandle}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {loading || error || !hasRows ? (
                <BlogTableState columns={headers.length} loading={loading} error={error} title={t(empty)}>
                  {error && !loading && (
                    <button type="button" className="blog-management-control blog-management-button" onClick={onRefresh}>
                      {t("Thử lại")}
                    </button>
                  )}
                </BlogTableState>
              ) : children}
            </tbody>
          </table>
        </div>
        {!error && <BlogPagination {...pagination} />}
      </div>
    </section>
  );
}
