import * as XLSX from "xlsx";

/**
 * Converts an array of objects to an `.xlsx` file and triggers a browser download.
 *
 * @param data     - Array of plain objects representing table rows.
 * @param fileName - Name for the downloaded file (without extension).
 */
export function downloadAsXlsx(
  data: Record<string, string | number | null | undefined>[],
  fileName: string,
): void {
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}
