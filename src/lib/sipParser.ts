import type { SipColumnKey } from "@/types/sip-parser";
import { resolveTableHeaders } from "@/helpers/spreadsheetHeaders";
import { loadXlsxWorkbook, worksheetToRows } from "@/helpers/spreadsheetReader";
import type { SipParsed, SipRow } from "@/types/sip-parser";
import type { ColumnSpec } from "@/types/spreadsheetHeaders";

const SIP_MONTH_HEADER_RE = /^[A-Z]{3}\s+\d{2}$/i;

const SIP_COLUMN_SPECS: ColumnSpec<SipColumnKey>[] = [
  {
    key: "srNo",
    label: "SR NO",
    aliases: ["sr no", "sr no.", "sr. no.", "sr", "s.no", "sno"],
    required: true,
    matchMode: "prefix",
  },
  {
    key: "investorName",
    label: "Investor",
    aliases: ["investor", "investor name", "applicant", "member", "client"],
    required: true,
  },
  {
    key: "schemeName",
    label: "Scheme",
    aliases: ["scheme", "scheme name", "fund name"],
    required: true,
  },
  {
    key: "folioNo",
    label: "Folio",
    aliases: ["folio", "folio no", "folio no.", "folio number"],
    required: true,
  },
];

// Parse a month/year label (e.g. "APR 26") to a Date object for sorting
function parseMonthYear(label: string): Date {
  const parts = label.trim().split(/\s+/);
  if (parts.length !== 2) return new Date(0);
  const [m, y] = parts;
  const monthNames = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  const monthIdx = monthNames.indexOf(m.toUpperCase());
  const year = 2000 + parseInt(y, 10);
  return new Date(year, monthIdx >= 0 ? monthIdx : 0, 1);
}

export async function parseSipExcel(
  buffer: Buffer,
  filename: string
): Promise<SipParsed> {
  const wb = await loadXlsxWorkbook(buffer);
  const sheetNames = wb.sheetNames;
  const hasSipSheet = sheetNames.some((n) => n.toLowerCase().includes("sip"));

  if (!hasSipSheet) {
    if (sheetNames.includes("1. Mutual Fund")) {
      throw new Error(
        "Invalid file: This appears to be a Mutual Fund Valuation sheet. Please upload a SIP mandates sheet."
      );
    }
    if (sheetNames.includes("Holding_Report")) {
      throw new Error(
        "Invalid file: This appears to be an MSFL holdings file. Please upload a SIP mandates sheet."
      );
    }
    if (sheetNames.includes("Equity") || sheetNames.includes("Mutual Funds")) {
      throw new Error(
        "Invalid file: This appears to be a Zerodha holdings file. Please upload a SIP mandates sheet."
      );
    }
    throw new Error(
      "Invalid file: No sheet containing 'SIP' found. Please upload a valid SIP mandates sheet."
    );
  }

  const sheetName = sheetNames.find((n) => n.toLowerCase().includes("sip"))!;
  const ws = wb.sheets.get(sheetName);
  const raw = (ws ? worksheetToRows(ws, { defval: null }) : []) as (
    string | number | null
  )[][];

  if (!raw || raw.length < 4) {
    throw new Error("Unexpected SIP file format: too few rows");
  }

  let asOfDate = new Date().toISOString().split("T")[0];
  const titleCell = String(raw[1]?.[0] || "");
  const dateMatch = titleCell.match(/(\d{2})-(\d{2})-(\d{4})/);
  if (dateMatch) {
    asOfDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
  }

  const headerRes = resolveTableHeaders(raw, SIP_COLUMN_SPECS, {
    sheetName,
    maxScanRows: 15,
    ignoreHeadersMatching: [SIP_MONTH_HEADER_RE],
    requiredAnchorCount: 3,
  });
  const cols = headerRes.columnMap;
  const headerRow = raw[headerRes.headerRowIndex] as (string | null)[];

  // Match monthly columns strictly by MMM YY pattern (e.g. "APR 26")
  const monthCols: { idx: number; label: string }[] = [];
  for (let i = 0; i < headerRow.length; i++) {
    const label = String(headerRow[i] || "").trim();
    if (label && SIP_MONTH_HEADER_RE.test(label)) {
      monthCols.push({ idx: i, label });
    }
  }

  if (monthCols.length === 0) {
    throw new Error(
      `No monthly columns matching 'MMM YY' (e.g. APR 26) found in sheet "${sheetName}".`
    );
  }

  monthCols.sort(
    (a, b) =>
      parseMonthYear(a.label).getTime() - parseMonthYear(b.label).getTime()
  );

  const sips: SipRow[] = [];

  for (let r = headerRes.headerRowIndex + 1; r < raw.length; r++) {
    const row = raw[r];
    if (!row) continue;

    const srCell = row[cols.srNo];
    if (srCell === null || srCell === undefined) continue;
    if (typeof srCell === "string" && srCell.trim().toLowerCase() === "total") {
      break;
    }
    if (typeof srCell !== "number") continue;

    const investorName = String(row[cols.investorName] || "").trim();
    const schemeName = String(row[cols.schemeName] || "").trim();
    const folioNo = String(row[cols.folioNo] || "").trim();

    if (!investorName || !schemeName || !folioNo) continue;

    const monthlyHistory: Record<string, number> = {};
    for (const col of monthCols) {
      const amt = Number(row[col.idx] ?? 0);
      monthlyHistory[col.label] = isNaN(amt) ? 0 : amt;
    }

    const nonZeroAmounts = Object.values(monthlyHistory).filter((v) => v > 0);
    let monthlyAmount = 0;
    if (nonZeroAmounts.length > 0) {
      const freq: Record<number, number> = {};
      nonZeroAmounts.forEach((v) => {
        freq[v] = (freq[v] || 0) + 1;
      });
      monthlyAmount = Number(
        Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0]
      );
    }

    const latestMonth = monthCols[monthCols.length - 1];
    const secondLatestMonth =
      monthCols.length > 1 ? monthCols[monthCols.length - 2] : null;

    const hasPaymentInLatest = (monthlyHistory[latestMonth.label] ?? 0) > 0;
    const hasPaymentInSecondLatest = secondLatestMonth
      ? (monthlyHistory[secondLatestMonth.label] ?? 0) > 0
      : false;

    const isActive = hasPaymentInLatest || hasPaymentInSecondLatest;

    sips.push({
      srNo: Number(srCell),
      investorName,
      schemeName,
      folioNo,
      monthlyAmount,
      monthlyHistory,
      startMonth: monthCols[0].label,
      isActive,
    });
  }

  return {
    asOfDate,
    sourceFile: filename,
    sips,
    schemaWarnings: headerRes.warnings,
    unrecognizedColumns: headerRes.unrecognizedHeaders,
  };
}
