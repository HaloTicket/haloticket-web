import type { ReactNode } from "react";
import { BlogColGroup, BlogResizeHandle, BlogSortHeader } from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import "@/components/blog/management/blogManagement.css";

export interface MonitoringColumn {
  label: string;
  minWidth?: number;
  className?: string;
  onSort?: () => void;
  direction?: "asc" | "desc";
  resizable?: boolean;
}

export function MonitoringTable({ columns, label, loading, children }: {
  columns: readonly MonitoringColumn[];
  label: string;
  loading?: boolean;
  children: ReactNode;
}) {
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    columns.length,
    columns.map((column) => column.minWidth ?? 56),
  );

  return (
    <div className="blog-management-table-scroll" style={{ scrollbarWidth: "auto" }} role="region" aria-label={label} tabIndex={0}>
      <table ref={tableRef} style={tableStyle} className={`blog-management-table ${tableClassName}`} aria-busy={loading}>
        <BlogColGroup widths={widths} />
        <thead>
          <tr>
            {columns.map((column, index) => {
              const handle = column.resizable !== false && <BlogResizeHandle {...resizeHandleProps(index, column.label)} />;
              return column.onSort ? (
                <BlogSortHeader
                  key={column.label}
                  className={column.className}
                  direction={column.direction}
                  onSort={column.onSort}
                  resizeHandle={handle}
                >
                  {column.label}
                </BlogSortHeader>
              ) : (
                <th key={column.label} scope="col" className={column.className}>
                  {column.label}
                  {handle}
                </th>
              );
            })}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}
