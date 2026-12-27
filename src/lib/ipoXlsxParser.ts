import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { roundToMax4Decimals } from "@/helpers/excelExport";
import { normalizeIpoName, normalizeMemberName } from "@/helpers/ipo";
import { resolveTableHeaders } from "@/helpers/spreadsheetHeaders";
import type { CreateIpoInput } from "@/types/ipo";
import type { ColumnSpec } from "@/types/spreadsheetHeaders";

type IpoTabularColumnKey =
  | "account"
  | "broker"
  | "member"
  | "ipoName"
  | "allotmentDate"
  | "buyPrice"
  | "allottedQty"
  | "totalInvested"
  | "sellDate"
  | "sellPrice"
  | "sellQty"
  | "grossSell"
  | "brokerCharges"
  | "bankCredit"
  | "netProfit"
  | "returnPct"
  | "notes";

const IPO_TABULAR_SPECS: ColumnSpec<IpoTabularColumnKey>[] = [
  { key: "account", label: "Account", aliases: ["account"], required: false },
  { key: "broker", label: "Broker", aliases: ["broker"], required: false },
  { key: "member", label: "Member", aliases: ["member"], required: false },
  {
    key: "ipoName",
    label: "IPO Name",
    aliases: ["ipo name", "company", "name"],
    required: true,
  },
  {
    key: "allotmentDate",
    label: "Allotment Date",
    aliases: ["allotment date", "date"],
    required: false,
  },
  {
    key: "buyPrice",
    label: "Buy Price",
    aliases: ["buy price", "issue price"],
    required: true,
  },
  {
    key: "allottedQty",
    label: "Allotted Qty",
    aliases: ["allotted qty", "quantity", "qty"],
    required: true,
  },
  {
    key: "totalInvested",
    label: "Total Invested",
    aliases: ["total invested", "invested"],
    required: false,
  },
  {
    key: "sellDate",
    label: "Sell Date",
    aliases: ["sell date"],
    required: false,
  },
  {
    key: "sellPrice",
    label: "Sell Price",
    aliases: ["sell price"],
    required: false,
  },
  {
    key: "sellQty",
    label: "Sell Qty",
    aliases: ["sell qty"],
    required: false,
  },
  {
    key: "grossSell",
    label: "Gross Sell",
    aliases: ["gross sell"],
    required: false,
  },
  {
    key: "brokerCharges",
    label: "Broker Charges",
    aliases: ["broker charges", "broker charge", "charges", "charge"],
    required: false,
  },
  {
    key: "bankCredit",
    label: "Credit in Bank",
    aliases: ["credit in bank", "bank credit", "credit"],
    required: false,
  },
  {
    key: "netProfit",
    label: "Net Profit",
    aliases: ["net profit", "profit"],
    required: false,
  },
  {
    key: "returnPct",
    label: "Return %",
    aliases: ["return %", "return pct"],
    required: false,
  },
  {
    key: "notes",
    label: "Notes",
    aliases: ["notes", "remark", "remarks"],
    required: false,
  },
];

function cleanString(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function cleanNumber(val: unknown): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  const str = String(val)
    .replace(/[₹,%\s]/g, "")
    .trim();
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

export function parseIpoWorkbook(buffer: Buffer | ArrayBuffer): {
  success: boolean;
  records: CreateIpoInput[];
  errors: string[];
  schemaWarnings?: string[];
  unrecognizedColumns?: string[];
} {
  const errors: string[] = [];
  const records: CreateIpoInput[] = [];
  const schemaWarnings: string[] = [];
  const unrecognizedColumns: string[] = [];

  try {
    const wb = XLSX.read(buffer, { type: "buffer" });
    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      return {
        success: false,
        records: [],
        errors: ["Excel file has no sheets."],
      };
    }

    // Try Tabular Sheet first if present, otherwise check first sheet
    let targetSheetName = wb.SheetNames[0];
    for (const name of wb.SheetNames) {
      if (
        name.toLowerCase().includes("tabular") ||
        name.toLowerCase().includes("ledger")
      ) {
        targetSheetName = name;
        break;
      }
    }

    const ws = wb.Sheets[targetSheetName];
    const rawData = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
    });

    if (rawData.length === 0) {
      return { success: false, records: [], errors: ["Sheet is empty."] };
    }

    // Determine format: Tabular vs Block
    // Check if row 0 has headers like 'IPO Name' or 'Broker'
    const headerRow = rawData[0] || [];
    const headerStr = headerRow
      .map((c) => cleanString(c).toLowerCase())
      .join(" ");

    const isTabular =
      headerStr.includes("ipo name") ||
      headerStr.includes("broker") ||
      headerStr.includes("account") ||
      headerStr.includes("buy price");

    if (isTabular) {
      parseTabularFormat(
        rawData,
        targetSheetName,
        records,
        errors,
        schemaWarnings,
        unrecognizedColumns
      );
    } else {
      parseBlockFormat(rawData, records, errors);
    }

    // If records still empty and there are other sheets, try Block parser on other sheets
    if (records.length === 0 && wb.SheetNames.length > 1) {
      for (const sheetName of wb.SheetNames) {
        if (sheetName === targetSheetName) continue;
        const otherWs = wb.Sheets[sheetName];
        const otherData = XLSX.utils.sheet_to_json<unknown[]>(otherWs, {
          header: 1,
        });
        parseBlockFormat(otherData, records, errors);
        if (records.length > 0) break;
      }
    }

    return {
      success: records.length > 0,
      records,
      errors,
      schemaWarnings,
      unrecognizedColumns,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      records: [],
      errors: [`Error parsing Excel file: ${message}`],
    };
  }
}

function parseTabularFormat(
  rows: unknown[][],
  sheetName: string,
  records: CreateIpoInput[],
  errors: string[],
  schemaWarnings: string[],
  unrecognizedColumns: string[]
): void {
  if (rows.length < 2) return;
  const headerRes = resolveTableHeaders(rows, IPO_TABULAR_SPECS, {
    sheetName,
    maxScanRows: 10,
    requiredAnchorCount: 2,
  });
  schemaWarnings.push(...headerRes.warnings);
  unrecognizedColumns.push(...headerRes.unrecognizedHeaders);

  const cols = headerRes.columnMap;
  const colAccount = cols.account;
  const colBroker = cols.broker;
  const colMember = cols.member;
  const colIpoName = cols.ipoName;
  const colAllotmentDate = cols.allotmentDate;
  const colBuyPrice = cols.buyPrice;
  const colAllottedQty = cols.allottedQty;
  const colSellDate = cols.sellDate;
  const colSellPrice = cols.sellPrice;
  const colSellQty = cols.sellQty;
  const colBrokerCharges = cols.brokerCharges;
  const colBankCredit = cols.bankCredit;
  const colNotes = cols.notes;

  // Group rows by IPO key: `${broker}_${member}_${ipoName}`
  const ipoMap = new Map<string, CreateIpoInput>();

  for (let i = headerRes.headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    let broker = colBroker >= 0 ? cleanString(row[colBroker]) : "";
    let member = colMember >= 0 ? cleanString(row[colMember]) : "";
    const account = colAccount >= 0 ? cleanString(row[colAccount]) : "";

    if ((!broker || !member) && account) {
      const parts = account.split(/\s+/);
      if (parts.length >= 2) {
        broker = broker || parts[0];
        member = member || parts.slice(1).join(" ");
      } else {
        broker = broker || account;
      }
    }

    const ipoName =
      colIpoName >= 0
        ? cleanString(row[colIpoName])
            .replace(/\s+IPO$/i, "")
            .trim()
        : "";
    if (!ipoName) continue;

    const key = `${broker.trim().toLowerCase()}_${normalizeMemberName(member)}_${normalizeIpoName(ipoName)}`;
    let existing = ipoMap.get(key);

    const buyPrice = colBuyPrice >= 0 ? cleanNumber(row[colBuyPrice]) : 0;
    const allottedQty =
      colAllottedQty >= 0 ? Math.round(cleanNumber(row[colAllottedQty])) : 0;
    const allotmentDate =
      colAllotmentDate >= 0 ? cleanString(row[colAllotmentDate]) : "";
    const brokerCharges =
      colBrokerCharges >= 0 ? Math.abs(cleanNumber(row[colBrokerCharges])) : 0;
    const bankCredit = colBankCredit >= 0 ? cleanNumber(row[colBankCredit]) : 0;
    const notes = colNotes >= 0 ? cleanString(row[colNotes]) : "";

    const sellPrice = colSellPrice >= 0 ? cleanNumber(row[colSellPrice]) : 0;
    const sellQty =
      colSellQty >= 0 ? Math.round(cleanNumber(row[colSellQty])) : 0;
    const sellDate = colSellDate >= 0 ? cleanString(row[colSellDate]) : "";

    if (!existing) {
      existing = {
        broker: broker || "Primary",
        memberName: member || "Primary",
        ipoName,
        allotmentDate: allotmentDate || undefined,
        issuePrice: buyPrice,
        allottedQty,
        brokerCharges: brokerCharges || 0,
        netBankCredit: bankCredit || 0,
        notes: notes || undefined,
        trades: [],
      };
      ipoMap.set(key, existing);
    } else {
      // Update top-level charges/credit if not set
      if (!existing.issuePrice && buyPrice) existing.issuePrice = buyPrice;
      if (!existing.allottedQty && allottedQty)
        existing.allottedQty = allottedQty;
      if (!existing.brokerCharges && brokerCharges)
        existing.brokerCharges = brokerCharges;
      if (!existing.netBankCredit && bankCredit)
        existing.netBankCredit = bankCredit;
    }

    if (sellPrice > 0 && sellQty > 0) {
      existing.trades.push({
        sellPrice,
        sellQty,
        sellAmount: Math.round(sellPrice * sellQty * 100) / 100,
        tradeDate: sellDate || undefined,
        notes: notes || undefined,
      });
    }
  }

  for (const item of ipoMap.values()) {
    if (item.issuePrice <= 0 || item.allottedQty <= 0) {
      errors.push(
        `Skipped ${item.ipoName}: Invalid buy price (${item.issuePrice}) or qty (${item.allottedQty}).`
      );
      continue;
    }
    // If no trades found, synthesize a single sale matching allottedQty
    if (item.trades.length === 0) {
      errors.push(`Skipped ${item.ipoName}: No sell trades found.`);
      continue;
    }
    records.push(item);
  }
}

function parseBlockFormat(
  rows: unknown[][],
  records: CreateIpoInput[],
  errors: string[]
): void {
  let currentIpo: CreateIpoInput | null = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const col0 = cleanString(row[0]);
    const col1 = cleanString(row[1]);

    // Check if this row is an IPO header: e.g. "MSFL Rupalben", "SYMBIOTECH IPO"
    const isHeaderRow =
      (col0.toLowerCase().includes("msfl") ||
        col0.toLowerCase().includes("zerodha")) &&
      (col1.toUpperCase().includes("IPO") || col1.length > 2);

    if (isHeaderRow) {
      if (currentIpo && currentIpo.trades.length > 0) {
        records.push(currentIpo);
      }

      // Split account string e.g. "MSFL Rupalben"
      const parts = col0.split(/\s+/);
      const broker = parts[0] || "Primary";
      const memberName = parts.slice(1).join(" ") || "Primary";
      const ipoName = col1.replace(/\s+IPO$/i, "").trim();

      currentIpo = {
        broker,
        memberName,
        ipoName,
        issuePrice: 0,
        allottedQty: 0,
        brokerCharges: 0,
        netBankCredit: 0,
        trades: [],
      };
      continue;
    }

    if (!currentIpo) continue;

    const label = col1.toLowerCase();

    // 1. Payment cut from bank
    if (
      label.includes("payment cut") ||
      label.includes("cut from bank") ||
      label.includes("buy")
    ) {
      const price = cleanNumber(row[2]);
      const qty = Math.round(cleanNumber(row[3]));
      if (price > 0 && qty > 0) {
        currentIpo.issuePrice = price;
        currentIpo.allottedQty = qty;
      }
      continue;
    }

    // 2. Credit in bank
    if (label.includes("credit in bank") || label.includes("bank credit")) {
      const credit = cleanNumber(row[4] || row[3] || row[2]);
      if (credit > 0) {
        currentIpo.netBankCredit = credit;
      }
      continue;
    }

    // 3. Broker charges
    if (label.includes("charges")) {
      const charges = Math.abs(cleanNumber(row[4] || row[3] || row[2]));
      if (charges > 0) {
        currentIpo.brokerCharges = charges;
      }
      continue;
    }

    // 4. Sell execution row
    // Either label contains "sell" OR row has numbers in col 2 & 3
    const numPrice = cleanNumber(row[2]);
    const numQty = Math.round(cleanNumber(row[3]));

    if (
      (label.includes("sell") ||
        label === "" ||
        label.includes("tranche") ||
        label.includes("trn")) &&
      numPrice > 0 &&
      numQty > 0
    ) {
      currentIpo.trades.push({
        sellPrice: numPrice,
        sellQty: numQty,
        sellAmount: Math.round(numPrice * numQty * 100) / 100,
        notes: label || undefined,
      });
      continue;
    }
  }

  if (currentIpo && currentIpo.trades.length > 0) {
    records.push(currentIpo);
  }

  // Validate parsed block records
  for (const r of records) {
    if (r.issuePrice <= 0 || r.allottedQty <= 0) {
      errors.push(
        `Block item ${r.ipoName} had missing issue price or quantity.`
      );
    }
  }
}

export async function generateIpoSampleWorkbookBuffer(): Promise<Buffer> {
  const tabularRows = [
    {
      Account: "MSFL Rupalben",
      Broker: "MSFL",
      Member: "Rupalben",
      "IPO Name": "SYMBIOTECH",
      "Allotment Date": "2026-08-10",
      "Buy Price": 988,
      "Allotted Qty": 15,
      "Total Invested": 14820,
      "Sell Date": "2026-08-14",
      "Sell Price": 1150,
      "Sell Qty": 15,
      "Gross Sell": 17250,
      "Broker Charges": 113.23,
      "Credit in Bank": 17136.77,
      "Net Profit": 2316.77,
      "Return %": "15.63%",
      Notes: "Single Trn (Transaction) sale",
    },
    {
      Account: "Zerodha Dishen",
      Broker: "Zerodha",
      Member: "Dishen",
      "IPO Name": "TEMPSON",
      "Allotment Date": "2026-09-01",
      "Buy Price": 300,
      "Allotted Qty": 50,
      "Total Invested": 15000,
      "Sell Date": "2026-09-05",
      "Sell Price": 615,
      "Sell Qty": 25,
      "Gross Sell": 15375,
      "Broker Charges": 46.0,
      "Credit in Bank": 29749.0,
      "Net Profit": 14749.0,
      "Return %": "98.33%",
      Notes: "Trn 1 of 4",
    },
    {
      Account: "Zerodha Dishen",
      Broker: "Zerodha",
      Member: "Dishen",
      "IPO Name": "TEMPSON",
      "Allotment Date": "2026-09-01",
      "Buy Price": 300,
      "Allotted Qty": 50,
      "Total Invested": 15000,
      "Sell Date": "2026-09-05",
      "Sell Price": 595,
      "Sell Qty": 5,
      "Gross Sell": 2975,
      "Broker Charges": "",
      "Credit in Bank": "",
      "Net Profit": "",
      "Return %": "",
      Notes: "Trn 2 of 4",
    },
    {
      Account: "Zerodha Dishen",
      Broker: "Zerodha",
      Member: "Dishen",
      "IPO Name": "TEMPSON",
      "Allotment Date": "2026-09-01",
      "Buy Price": 300,
      "Allotted Qty": 50,
      "Total Invested": 15000,
      "Sell Date": "2026-09-05",
      "Sell Price": 600,
      "Sell Qty": 5,
      "Gross Sell": 3000,
      "Broker Charges": "",
      "Credit in Bank": "",
      "Net Profit": "",
      "Return %": "",
      Notes: "Trn 3 of 4",
    },
    {
      Account: "Zerodha Dishen",
      Broker: "Zerodha",
      Member: "Dishen",
      "IPO Name": "TEMPSON",
      "Allotment Date": "2026-09-01",
      "Buy Price": 300,
      "Allotted Qty": 50,
      "Total Invested": 15000,
      "Sell Date": "2026-09-05",
      "Sell Price": 563,
      "Sell Qty": 15,
      "Gross Sell": 8445,
      "Broker Charges": "",
      "Credit in Bank": "",
      "Net Profit": "",
      "Return %": "",
      Notes: "Trn 4 of 4 (Total Gross = 29,795)",
    },
    {
      Account: "MSFL Rupalben",
      Broker: "MSFL",
      Member: "Rupalben",
      "IPO Name": "KARAMTARA",
      "Allotment Date": "2026-09-12",
      "Buy Price": 254,
      "Allotted Qty": 59,
      "Total Invested": 14986,
      "Sell Date": "2026-09-18",
      "Sell Price": 352,
      "Sell Qty": 59,
      "Gross Sell": 20768,
      "Broker Charges": 128.0,
      "Credit in Bank": 20640.0,
      "Net Profit": 5654.0,
      "Return %": "37.73%",
      Notes: "Single Trn (Transaction) sale",
    },
    {
      Account: "MSFL Rupalben",
      Broker: "MSFL",
      Member: "Rupalben",
      "IPO Name": "RENTOMOJO",
      "Allotment Date": "2026-10-02",
      "Buy Price": 404,
      "Allotted Qty": 37,
      "Total Invested": 14948,
      "Sell Date": "2026-10-08",
      "Sell Price": 520,
      "Sell Qty": 18,
      "Gross Sell": 9360,
      "Broker Charges": 160.0,
      "Credit in Bank": 19270.0,
      "Net Profit": 4322.0,
      "Return %": "28.91%",
      Notes: "Trn 1 of 2",
    },
    {
      Account: "MSFL Rupalben",
      Broker: "MSFL",
      Member: "Rupalben",
      "IPO Name": "RENTOMOJO",
      "Allotment Date": "2026-10-02",
      "Buy Price": 404,
      "Allotted Qty": 37,
      "Total Invested": 14948,
      "Sell Date": "2026-10-08",
      "Sell Price": 530,
      "Sell Qty": 19,
      "Gross Sell": 10070,
      "Broker Charges": "",
      "Credit in Bank": "",
      "Net Profit": "",
      "Return %": "",
      Notes: "Trn 2 of 2 (Total Gross = 19,430)",
    },
  ];

  const blockRows = [
    ["MSFL Rupalben", "SYMBIOTECH IPO", "", "", ""],
    ["", "IPO Payment Cut from Bank", 988, 15, 14820],
    ["", "IPO SELL Price", 1150, 15, 17250],
    ["", "", "", "", ""],
    ["", "Credit in Bank", "", "", 17136.77],
    ["", "MSFL Charges", "", "", -113.23],
    ["", "Earning", "", "", 2316.77],
    ["", "", "", "", ""],
    ["", "", "", "", ""],
    ["Zerodha Dishen", "TEMPSON IPO", "", "", ""],
    ["", "IPO Payment Cut from Bank", 300, 50, 15000],
    ["", "Sell Trn 1", 615, 25, 15375],
    ["", "Sell Trn 2", 595, 5, 2975],
    ["", "Sell Trn 3", 600, 5, 3000],
    ["", "Sell Trn 4", 563, 15, 8445],
    ["", "IPO SELL Price", "", "", 29795],
    ["", "", "", "", ""],
    ["", "Credit in Bank", "", "", 29749],
    ["", "Zerodha Charges", "", "", -46],
    ["", "Earning", "", "", 14795],
    ["", "", "", "", ""],
    ["", "", "", "", ""],
    ["MSFL Rupalben", "KARAMTARA IPO", "", "", ""],
    ["", "IPO Payment Cut from Bank", 254, 59, 14986],
    ["", "IPO SELL Price", 352, 59, 20768],
    ["", "", "", "", ""],
    ["", "Credit in Bank", "", "", 20640],
    ["", "MSFL Charges", "", "", -128],
    ["", "Earning", "", "", 5654],
    ["", "", "", "", ""],
    ["", "", "", "", ""],
    ["MSFL Rupalben", "RENTOMOJO IPO", "", "", ""],
    ["", "IPO Payment Cut from Bank", 404, 37, 14948],
    ["", "Sell Trn 1", 520, 18, 9360],
    ["", "Sell Trn 2", 530, 19, 10070],
    ["", "IPO SELL Price", "", "", 19430],
    ["", "", "", "", ""],
    ["", "Credit in Bank", "", "", 19270],
    ["", "MSFL Charges", "", "", -160],
    ["", "Earning", "", "", 4322],
  ];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "IPO Portfolio Manager";
  workbook.lastModifiedBy = "IPO Portfolio Manager";
  workbook.created = new Date();
  workbook.modified = new Date();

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

  // 1. Tabular Sheet
  const ws1 = workbook.addWorksheet("IPO_Ledger_Tabular", {
    views: [{ showGridLines: true }],
  });

  const cleanedTabularRows = tabularRows.map((row) => {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      cleaned[k] = typeof v === "number" ? roundToMax4Decimals(v) : v;
    }
    return cleaned;
  });

  const headers = Object.keys(tabularRows[0]);
  ws1.columns = headers.map((h) => {
    let maxLen = h.length;
    for (const r of cleanedTabularRows) {
      const val = r[h];
      if (val !== null && val !== undefined) {
        const len = String(val).length;
        if (len > maxLen) maxLen = len;
      }
    }
    return {
      header: h,
      key: h,
      width: Math.min(Math.max(h.length + 4, maxLen + 3, 14), 50),
    };
  });

  ws1.addRows(cleanedTabularRows);

  ws1.eachRow((row, rowNumber) => {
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

  // 2. Block Sheet
  const ws2 = workbook.addWorksheet("IPO_Block_Format", {
    views: [{ showGridLines: true }],
  });

  const cleanedBlockRows = blockRows.map((row) =>
    row.map((val) => (typeof val === "number" ? roundToMax4Decimals(val) : val))
  );

  const colWidths = [22, 30, 16, 14, 18];
  ws2.columns = colWidths.map((w) => ({ width: w }));

  for (const rowData of cleanedBlockRows) {
    const row = ws2.addRow(rowData);
    row.height = 20;

    const isHeaderBlock =
      Boolean(rowData[0]) &&
      Boolean(rowData[1]) &&
      !rowData[2] &&
      !rowData[3] &&
      !rowData[4];

    row.eachCell((cell) => {
      cell.border = thinBorder;
      if (isHeaderBlock) {
        cell.font = { bold: true, color: { argb: "FF0F172A" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }

      if (typeof cell.value === "number") {
        cell.alignment = { vertical: "middle", horizontal: "right" };
        cell.numFmt = "#,##0.00##";
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
