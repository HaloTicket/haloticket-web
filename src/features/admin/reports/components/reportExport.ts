import { writeAdminExcel } from "@/utils/adminExcel";
import { formatHcmInstant, formatReportPeriod } from "@/utils/reportUtils";
import type { ReportTabKey } from "@/services/adminReportsApi";

export type ExportCell = string | number;

/**
 * Xuất báo cáo tổng hợp của tab (khi bấm nút "Xuất báo cáo" ở thanh tab):
 * bao gồm thông tin kỳ báo cáo, bộ lọc, bảng tổng hợp KPI và toàn bộ dòng dữ liệu theo bộ lọc.
 */
export async function exportSummaryReportExcel(options: {
  tab: ReportTabKey;
  title: string;
  from: string;
  to: string;
  filterSummary: string;
  summaryPairs: Array<[string, ExportCell]>;
  headers: string[];
  rows: ExportCell[][];
}) {
  const metadata: ExportCell[][] = [
    [options.title.toUpperCase()],
    ["Kỳ báo cáo:", formatReportPeriod(options.from, options.to)],
    ["Múi giờ:", "Asia/Ho_Chi_Minh (UTC+7)"],
    ["Thời gian xuất:", formatHcmInstant(new Date().toISOString())],
    ["Bộ lọc áp dụng:", options.filterSummary || "Mặc định"],
    [],
    ["CHỈ SỐ TỔNG HỢP"],
    ...options.summaryPairs.map(([label, val]) => [label, val]),
    [],
    options.headers,
  ];
  const filename = `bao-cao-${options.tab}_${options.from}_${options.to}.xlsx`;
  await writeAdminExcel([...metadata, ...options.rows], "BaoCaoTongHop", filename);
}

/**
 * Xuất toàn bộ dữ liệu bảng theo bộ lọc hiện tại (khi bấm nút "Xuất Excel" tại header bảng).
 */
export async function exportDataTableExcel(options: {
  tab: ReportTabKey;
  from: string;
  to: string;
  headers: string[];
  rows: ExportCell[][];
}) {
  const filename = `du-lieu-${options.tab}_${options.from}_${options.to}.xlsx`;
  await writeAdminExcel([options.headers, ...options.rows], "DuLieuChiTiet", filename);
}
