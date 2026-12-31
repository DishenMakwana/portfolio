import ExcelJS from "exceljs";

export interface SpreadsheetReadOptions {
  defval?: unknown;
  raw?: boolean;
}

export interface LoadedWorkbook {
  sheetNames: string[];
  sheets: Map<string, ExcelJS.Worksheet>;
}

function formatDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function unwrapCellValue(
  value: ExcelJS.CellValue,
  options?: SpreadsheetReadOptions
): unknown {
  const fallback = options && "defval" in options ? options.defval : undefined;
  if (value === null || value === undefined) return fallback;

  if (value instanceof Date) {
    return options?.raw === false ? formatDateIso(value) : value;
  }

  if (typeof value === "object") {
    if ("result" in value) {
      return unwrapCellValue(value.result as ExcelJS.CellValue, options);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      const joined = value.richText.map((part) => part.text ?? "").join("");
      return joined === "" && fallback !== undefined ? fallback : joined;
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }
    if ("error" in value) {
      return fallback ?? null;
    }
    return fallback ?? "";
  }

  if (options?.raw === false && typeof value === "number") {
    return String(value);
  }
  return value;
}

/**
 * Loads an `.xlsx` buffer into an ExcelJS workbook. Legacy `.xls` is not supported.
 */
export async function loadXlsxWorkbook(
  buffer: Buffer | ArrayBuffer
): Promise<LoadedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  const input = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  await workbook.xlsx.load(input as unknown as ExcelJS.Buffer);

  const sheetNames: string[] = [];
  const sheets = new Map<string, ExcelJS.Worksheet>();
  for (const worksheet of workbook.worksheets) {
    sheetNames.push(worksheet.name);
    sheets.set(worksheet.name, worksheet);
  }
  return { sheetNames, sheets };
}

/**
 * Converts an ExcelJS worksheet into a 2D array matching `sheet_to_json({ header: 1 })`.
 */
export function worksheetToRows(
  worksheet: ExcelJS.Worksheet,
  options?: SpreadsheetReadOptions
): unknown[][] {
  const rows: unknown[][] = [];
  const hasDefval = Boolean(options && "defval" in options);
  const maxRow = worksheet.rowCount;
  if (maxRow === 0) return rows;

  const colCount = worksheet.columnCount;
  for (let r = 1; r <= maxRow; r++) {
    const row = worksheet.getRow(r);
    const values: unknown[] = [];
    let hasValue = false;
    const endCol = hasDefval ? colCount : row.cellCount;

    for (let c = 1; c <= endCol; c++) {
      const cellVal = unwrapCellValue(row.getCell(c).value, options);
      if (cellVal !== undefined && cellVal !== null && cellVal !== "") {
        hasValue = true;
      }
      values.push(cellVal);
    }

    if (hasValue) {
      rows.push(values);
    }
  }
  return rows;
}

/**
 * Parses UTF-8 CSV text into an array of header-keyed string records (RFC-4180).
 */
export function parseCsvRecords(
  content: string | Buffer
): Record<string, string>[] {
  const text = (
    typeof content === "string" ? content : content.toString("utf8")
  ).replace(/^\uFEFF/, "");

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const values = rows[r];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      record[key] = values[c] ?? "";
    }
    records.push(record);
  }
  return records;
}
