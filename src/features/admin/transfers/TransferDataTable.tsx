import { useState } from "react";
import { toast } from "sonner";
import { ReportDataTable, type ReportDataTableProps } from "../reports/components/ReportDataTable";
import { writeAdminExcel } from "@/utils/adminExcel";
import type { PageData } from "@/types/eventTransfer";
import type { Translate } from "./transferPresentation";

type Cell = string | number;
interface TransferTableProps<Row> extends Omit<ReportDataTableProps<Row>, "rows" | "totalElements" | "exportingExcel" | "onExportExcel"> {
  data?: PageData<Row>;
  fetchPage: (page: number, size: number) => Promise<PageData<Row>>;
  exportColumns: string[];
  exportRow: (row: Row) => Cell[];
  file: string;
  t: Translate;
}

export function TransferDataTable<Row>({ data, fetchPage, exportColumns, exportRow, file, t, ...props }: TransferTableProps<Row>) {
  const [exporting, setExporting] = useState(false);
  async function exportAll() {
    if (exporting || !data?.totalElements) return;
    setExporting(true);
    try {
      const size = 100;
      const rows: Cell[][] = [exportColumns];
      const first = await fetchPage(0, size);
      rows.push(...first.content.map(exportRow));
      for (let page = 1; page < first.totalPages; page += 1) {
        const next = await fetchPage(page, size);
        rows.push(...next.content.map(exportRow));
      }
      await writeAdminExcel(rows, "HaloTicket", file + ".xlsx");
    } catch {
      toast.error(t("Không thể xuất dữ liệu chuyển nhượng.", "Could not export transfer data."));
    } finally {
      setExporting(false);
    }
  }
  return <ReportDataTable {...props} rows={data?.content ?? []} totalElements={data?.totalElements ?? 0}
    exportingExcel={exporting} onExportExcel={() => void exportAll()} />;
}
