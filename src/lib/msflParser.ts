import type { MsflColumnKey } from "@/types/msfl-parser";
import { resolveTableHeaders } from "@/helpers/spreadsheetHeaders";
import { loadXlsxWorkbook, worksheetToRows } from "@/helpers/spreadsheetReader";
import type { MsflHoldingParsed, MsflParseResult } from "@/types/msfl-parser";
import type { ColumnSpec } from "@/types/spreadsheetHeaders";

const MSFL_COLUMN_SPECS: ColumnSpec<MsflColumnKey>[] = [
  {
    key: "symbol",
    label: "Symbol",
    aliases: ["symbol", "scrip", "stock"],
    required: true,
  },
  {
    key: "quantity",
    label: "Qty",
    aliases: ["qty", "quantity"],
    required: true,
  },
  {
    key: "averagePrice",
    label: "Avg. Price",
    aliases: ["avg. price", "avg price", "average price", "average"],
    required: false,
    matchMode: "contains",
  },
  {
    key: "currentPrice",
    label: "LTP",
    aliases: ["ltp", "current price", "close price"],
    required: false,
    matchMode: "contains",
  },
  {
    key: "investedValue",
    label: "Invested Amt",
    aliases: ["invested amt", "invested value", "cost basis"],
    required: false,
    matchMode: "contains",
  },
  {
    key: "currentValue",
    label: "Current Value",
    aliases: ["current value", "valuation"],
    required: false,
    matchMode: "contains",
  },
  {
    key: "unrealizedPnl",
    label: "Overall P&L",
    aliases: ["overall pl", "overall pnl", "overall p&l", "p&l", "pnl"],
    required: false,
  },
  {
    key: "unrealizedPnlPct",
    label: "Overall P&L %",
    aliases: [
      "overall pl%",
      "overall pnl%",
      "overall p&l%",
      "overall p&l %",
      "return %",
    ],
    required: false,
  },
];

function parseNumber(val: unknown): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  if (typeof val === "string") {
    const cleaned = val.replace(/,/g, "").trim();
    if (!cleaned) return 0;
    const num = Number(cleaned);
    return isNaN(num) ? 0 : num;
  }
  return 0;
}

function hasCellValue(row: unknown[], colIdx: number): boolean {
  if (colIdx === -1 || colIdx >= row.length) return false;
  const val = row[colIdx];
  return val !== undefined && val !== null && String(val).trim() !== "";
}

function extractAsOfDate(rows: unknown[][]): string | null {
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const row = rows[i];
    if (!row) continue;
    for (const val of row) {
      if (typeof val === "string") {
        const yyyymmdd = val.match(/as on (\d{4}-\d{2}-\d{2})/i);
        if (yyyymmdd) return yyyymmdd[1];
        const ddmmyyyy = val.match(/as on (\d{2})[-/](\d{2})[-/](\d{4})/i);
        if (ddmmyyyy) {
          const [, dd, mm, yyyy] = ddmmyyyy;
          return `${yyyy}-${mm}-${dd}`;
        }
        const genericDate = val.match(/(\d{2})[-/](\d{2})[-/](\d{4})/);
        if (
          genericDate &&
          (val.toLowerCase().includes("as of") ||
            val.toLowerCase().includes("as on") ||
            val.toLowerCase().includes("date"))
        ) {
          const [, dd, mm, yyyy] = genericDate;
          return `${yyyy}-${mm}-${dd}`;
        }
      }
    }
  }
  return null;
}

export async function parseMsflHoldings(
  fileBuffer: Buffer,
  filename: string
): Promise<MsflParseResult> {
  const workbook = await loadXlsxWorkbook(fileBuffer);
  const sheetNames = workbook.sheetNames;

  if (!sheetNames.includes("Holding_Report")) {
    if (sheetNames.includes("1. Mutual Fund")) {
      throw new Error(
        "Invalid file: This appears to be a Mutual Fund Valuation sheet. Please upload an MSFL holdings sheet."
      );
    }
    if (sheetNames.includes("Equity") || sheetNames.includes("Mutual Funds")) {
      throw new Error(
        "Invalid file: This appears to be a Zerodha holdings file. Please upload an MSFL holdings sheet."
      );
    }
    if (sheetNames.some((n) => n.toLowerCase().includes("sip"))) {
      throw new Error(
        "Invalid file: This appears to be a SIP mandates file. Please upload an MSFL holdings sheet."
      );
    }
    throw new Error(
      "Invalid file: Sheet 'Holding_Report' not found. Please upload a valid MSFL holdings sheet."
    );
  }

  const holdings: MsflHoldingParsed[] = [];
  let asOfDate = "";
  const firstSheetName = "Holding_Report";
  const worksheet = workbook.sheets.get(firstSheetName);
  let schemaWarnings: string[] = [];
  let unrecognizedColumns: string[] = [];

  if (worksheet) {
    const rows = worksheetToRows(worksheet);

    const dateFromSheet = extractAsOfDate(rows);
    if (dateFromSheet) {
      asOfDate = dateFromSheet;
    } else {
      const dateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);
      if (dateMatch) {
        asOfDate = dateMatch[1];
      } else {
        const ddmmyyyy = filename.match(/(\d{2})-(\d{2})-(\d{4})/);
        if (ddmmyyyy) {
          const [, dd, mm, yyyy] = ddmmyyyy;
          asOfDate = `${yyyy}-${mm}-${dd}`;
        }
      }
    }

    const headerRes = resolveTableHeaders(rows, MSFL_COLUMN_SPECS, {
      sheetName: firstSheetName,
      maxScanRows: 25,
      requiredAnchorCount: 2,
    });
    const colsMap = headerRes.columnMap;
    schemaWarnings = headerRes.warnings;
    unrecognizedColumns = headerRes.unrecognizedHeaders;

    for (let i = headerRes.headerRowIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const symbol = String(row[colsMap.symbol] || "").trim();
      if (!symbol || symbol.toLowerCase().includes("total")) continue;

      const quantity = parseNumber(row[colsMap.quantity]);
      const averagePrice =
        colsMap.averagePrice !== -1
          ? parseNumber(row[colsMap.averagePrice])
          : 0;
      const currentPrice =
        colsMap.currentPrice !== -1
          ? parseNumber(row[colsMap.currentPrice])
          : 0;

      const investedValue = hasCellValue(row, colsMap.investedValue)
        ? parseNumber(row[colsMap.investedValue])
        : Math.round(quantity * averagePrice * 100) / 100;

      const currentValue = hasCellValue(row, colsMap.currentValue)
        ? parseNumber(row[colsMap.currentValue])
        : Math.round(quantity * currentPrice * 100) / 100;

      const unrealizedPnl = hasCellValue(row, colsMap.unrealizedPnl)
        ? parseNumber(row[colsMap.unrealizedPnl])
        : Math.round((currentValue - investedValue) * 100) / 100;

      let unrealizedPnlPct = 0;
      if (hasCellValue(row, colsMap.unrealizedPnlPct)) {
        unrealizedPnlPct = parseNumber(row[colsMap.unrealizedPnlPct]);
      } else if (investedValue > 0) {
        unrealizedPnlPct =
          Math.round((unrealizedPnl / investedValue) * 10000) / 100;
      }

      holdings.push({
        symbol,
        quantity,
        averagePrice,
        currentPrice,
        investedValue,
        currentValue,
        unrealizedPnl,
        unrealizedPnlPct,
      });
    }
  }

  if (!asOfDate) {
    asOfDate = new Date().toISOString().split("T")[0];
  }

  return {
    asOfDate,
    holdings,
    schemaWarnings,
    unrecognizedColumns,
  };
}
