import ExcelJS from "exceljs";

/**
 * Builds an in-memory `.xlsx` Buffer using ExcelJS for parser & integration tests.
 */
export async function buildXlsxBuffer(
  sheets: Record<string, unknown[][]>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name);
    for (const row of rows) {
      ws.addRow(row as ExcelJS.CellValue[]);
    }
  }
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
