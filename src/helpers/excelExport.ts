import type ExcelJS from "exceljs";
import type { ExcelExportOptions } from "@/types/excelExport";

/**
 * Rounds a numerical value to at most 4 decimal places,
 * eliminating floating point inaccuracies and tiny epsilon residues (< 0.00005).
 */
export function roundToMax4Decimals(val: number | null | undefined): number {
  if (val === null || val === undefined || !Number.isFinite(val)) return 0;
  if (Math.abs(val) < 0.00005) return 0;
  return Math.round(val * 10000) / 10000;
}

/**
 * Triggers a native browser file download for a generated spreadsheet buffer.
 */
function triggerBrowserDownload(buffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

/**
 * Generates an Excel spreadsheet using ExcelJS and initiates download in the browser.
 * - Auto-fits column widths based on maximum header and data content length.
 * - Formats all numerical values to maximum 4 decimal places.
 * - Applies clean professional grid lines, styling, and alignment.
 */
export async function exportJsonToExcel<
  T extends Record<string, unknown> = Record<string, unknown>,
>(options: ExcelExportOptions<T>): Promise<void> {
  const { sheetName, columns, data, fileName } = options;

  const { default: ExcelJS } = await import("exceljs");
  const WorkbookClass = ExcelJS.Workbook;
  const workbook = new WorkbookClass();
  workbook.creator = "Portfolio Analytics";
  workbook.lastModifiedBy = "Portfolio Analytics";
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
  });

  // 1. Sanitize and round all numerical data to max 4 decimal places
  const cleanedData = data.map((row) => {
    const cleanedRow: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(row)) {
      if (typeof val === "number") {
        cleanedRow[key] = roundToMax4Decimals(val);
      } else {
        cleanedRow[key] = val;
      }
    }
    return cleanedRow;
  });

  // 2. Calculate dynamic column widths based on longest content + header
  worksheet.columns = columns.map((col) => {
    let maxContentLen = col.header.length;
    for (const row of cleanedData) {
      const val = row[col.key];
      if (val !== null && val !== undefined) {
        const len = String(val).length;
        if (len > maxContentLen) {
          maxContentLen = len;
        }
      }
    }
    const autoWidth = Math.min(
      Math.max(col.header.length + 4, maxContentLen + 3, col.width || 12),
      65
    );
    return {
      header: col.header,
      key: col.key,
      width: autoWidth,
    };
  });

  // 3. Add sanitized rows
  worksheet.addRows(cleanedData);

  // 4. Clean professional cell styling & alignment
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFE2E8F0" } },
    left: { style: "thin", color: { argb: "FFE2E8F0" } },
    bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
    right: { style: "thin", color: { argb: "FFE2E8F0" } },
  };

  const headerBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "medium", color: { argb: "FF94A3B8" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.height = 26;
      row.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FF0F172A" }, size: 10.5 };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        cell.border = headerBorder;
        cell.alignment = { vertical: "middle", horizontal: "center" };
      });
    } else {
      row.height = 20;
      row.eachCell((cell) => {
        cell.border = thinBorder;
        if (typeof cell.value === "number") {
          cell.alignment = { vertical: "middle", horizontal: "right" };
          cell.numFmt = "#,##0.00##";
        } else {
          cell.alignment = { vertical: "middle", horizontal: "left" };
        }
      });
    }
  });

  // Write workbook to buffer and trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  triggerBrowserDownload(buffer, fileName);
}
