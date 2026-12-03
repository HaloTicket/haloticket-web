const FORMULA_PREFIX_PATTERN = /^[\s\t\r]*[=+\-@]|^[\t\r]/;

function sanitizeExcelCell(value: string | number): string | number {
  return typeof value === "string" && FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value;
}

export async function writeAdminExcel(rows: (string | number)[][], sheetName: string, filename: string) {
  const xlsx = await import("xlsx");
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(rows.map(row => row.map(sanitizeExcelCell))), sheetName);
  xlsx.writeFile(book, filename);
}
