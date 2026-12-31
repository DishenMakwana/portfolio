import type { PortfolioColumnKey } from "@/types/parser";
import {
  calculatePointToPointCagr,
  calculateWeightedPortfolioCagr,
} from "@/helpers/cagr";
import { resolveTableHeaders } from "@/helpers/spreadsheetHeaders";
import { loadXlsxWorkbook, worksheetToRows } from "@/helpers/spreadsheetReader";
import type { HoldingParsed, ParseResult } from "@/types/parser";
import type { ColumnSpec } from "@/types/spreadsheetHeaders";

const PORTFOLIO_COLUMN_SPECS: ColumnSpec<PortfolioColumnKey>[] = [
  {
    key: "schemeName",
    label: "Scheme Name",
    aliases: ["scheme name", "scheme", "fund name", "scheme name security"],
    required: true,
    matchMode: "prefix",
  },
  {
    key: "folioNo",
    label: "Folio No",
    aliases: ["folio no", "folio no.", "folio number", "folio"],
    required: true,
  },
  {
    key: "balanceUnits",
    label: "Balance Units",
    aliases: ["balance units", "bal units", "units", "closing units"],
    required: true,
  },
  {
    key: "purchaseNav",
    label: "Purchase NAV",
    aliases: ["purchase nav", "avg nav", "average nav", "buy nav", "cost nav"],
    required: false,
  },
  {
    key: "purchaseValue",
    label: "Purchase Value",
    aliases: [
      "purchase value",
      "invested value",
      "cost value",
      "invested amount",
      "purchase cost",
    ],
    required: true,
  },
  {
    key: "currentNav",
    label: "Current NAV",
    aliases: ["current nav", "latest nav", "nav"],
    required: false,
  },
  {
    key: "currentValue",
    label: "Current Value",
    aliases: ["current value", "market value", "valuation"],
    required: true,
  },
  {
    key: "dividend",
    label: "Dividend",
    aliases: ["dividend", "div", "dividend paid"],
    required: false,
  },
  {
    key: "gain",
    label: "Gain",
    aliases: ["gain", "gain loss", "unrealized gain", "profit loss", "pnl"],
    required: false,
    matchMode: "contains",
  },
  {
    key: "holdingDays",
    label: "Holding Days",
    aliases: [
      "holding days",
      "avg holding days",
      "average holding days",
      "days",
      "age",
    ],
    required: false,
  },
  {
    key: "absoluteReturn",
    label: "Absolute Return %",
    aliases: [
      "abs return %",
      "abs return",
      "abs. return %",
      "abs. return",
      "absolute return %",
      "absolute return",
    ],
    required: false,
    matchMode: "prefix",
  },
  {
    key: "xirr",
    label: "XIRR (%)",
    aliases: [
      "xirr %",
      "xirr",
      "cagr %",
      "cagr",
      "annualised return",
      "annualized return",
    ],
    required: false,
    matchMode: "prefix",
  },
  {
    key: "comments",
    label: "Comments",
    aliases: ["comments", "comment", "remarks", "remark", "notes"],
    required: false,
  },
];

function parseNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function readCell(row: unknown[], colIdx: number): unknown {
  if (colIdx < 0 || colIdx >= row.length) return undefined;
  return row[colIdx];
}

export async function parsePortfolioExcel(
  fileBuffer: Buffer
): Promise<ParseResult> {
  const workbook = await loadXlsxWorkbook(fileBuffer);
  const sheetNames = workbook.sheetNames;
  const targetSheetName = sheetNames.find(
    (n) => n === "1. Mutual Fund" || n === "1. Mutual Funds"
  );

  if (!targetSheetName) {
    if (sheetNames.includes("Equity") || sheetNames.includes("Mutual Funds")) {
      throw new Error(
        "Invalid file: This appears to be a Zerodha holdings file. Please upload a Mutual Fund Valuation sheet."
      );
    }
    if (sheetNames.includes("Holding_Report")) {
      throw new Error(
        "Invalid file: This appears to be an MSFL holdings file. Please upload a Mutual Fund Valuation sheet."
      );
    }
    if (sheetNames.some((n) => n.toLowerCase().includes("sip"))) {
      throw new Error(
        "Invalid file: This appears to be a SIP mandates file. Please upload a Mutual Fund Valuation sheet."
      );
    }
    throw new Error(
      "Invalid file: Sheet '1. Mutual Fund' or '1. Mutual Funds' not found. Please upload a valid Mutual Fund Valuation sheet."
    );
  }

  const sheet = workbook.sheets.get(targetSheetName);
  const rows = sheet ? worksheetToRows(sheet) : [];

  const headerRes = resolveTableHeaders(rows, PORTFOLIO_COLUMN_SPECS, {
    sheetName: targetSheetName,
    maxScanRows: 15,
    requiredAnchorCount: 3,
  });
  const cols = headerRes.columnMap;

  let asOfDate = "";
  const holdings: HoldingParsed[] = [];
  let familyXirr: number | null = null;
  const memberXirrMap = new Map<string, number | null>();

  // Parse asOfDate from Row 2 (index 1)
  // e.g. "Portfolio Valuation Report as on 01-07-2026" or "till 05-08-2026"
  const dateRowStr = String(rows[1]?.[0] || "");
  const dateMatch = dateRowStr.match(
    /(?:as on|till)\s+(\d{2})-(\d{2})-(\d{4})/i
  );
  if (dateMatch) {
    const [, dd, mm, yyyy] = dateMatch;
    asOfDate = `${yyyy}-${mm}-${dd}`;
  } else {
    asOfDate = new Date().toISOString().split("T")[0];
  }

  let currentMemberName = "";
  let currentMemberPan = "";
  let currentCategory = "";

  for (let i = headerRes.headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const col0 = String(readCell(row, cols.schemeName) || "").trim();
    if (!col0) continue;

    if (col0 === "Grand Total") {
      familyXirr = parseNullableNumber(readCell(row, cols.xirr));
      continue;
    }

    const isCategoryTotal = [
      "Equity Total",
      "Hybrid Total",
      "Debt Total",
      "Liquid Total",
      "Other Total",
      "SIF Total",
      "Share And Bond Total",
      "Shares And Bonds Total",
    ].some((cat) => col0.toLowerCase() === cat.toLowerCase());

    const isMemberTotal =
      col0 === "Applicant Total" ||
      (currentMemberName &&
        col0.toLowerCase().includes(currentMemberName.toLowerCase()) &&
        col0.toLowerCase().includes("total")) ||
      (col0.toLowerCase().endsWith(" total") &&
        col0.toLowerCase() !== "grand total" &&
        !isCategoryTotal);

    if (isMemberTotal) {
      const xirr = parseNullableNumber(readCell(row, cols.xirr));
      if (currentMemberName && !memberXirrMap.has(currentMemberName)) {
        memberXirrMap.set(currentMemberName, xirr);
      }
      continue;
    }

    const otherColsHaveValue = row.some(
      (val, idx) =>
        idx !== cols.schemeName &&
        val !== null &&
        val !== undefined &&
        String(val).trim() !== ""
    );

    if (!otherColsHaveValue) {
      if (
        col0.includes(":") ||
        ["Equity", "Hybrid", "Debt", "Liquid", "Other", "SIF"].some((c) =>
          col0.startsWith(c)
        )
      ) {
        currentCategory = col0;
      } else {
        const panMatch = col0.match(/^(.*)\s*\(([^)]+)\)\s*$/);
        if (panMatch) {
          currentMemberName = panMatch[1].trim();
          currentMemberPan = panMatch[2].trim();
        } else {
          currentMemberName = col0;
          currentMemberPan = "";
        }
      }
      continue;
    }

    const schemeName = col0;
    const folioNo = String(readCell(row, cols.folioNo) || "").trim();
    const balanceUnits = Number(readCell(row, cols.balanceUnits)) || 0;
    const purchaseNav = Number(readCell(row, cols.purchaseNav)) || 0;
    const purchaseValue = Number(readCell(row, cols.purchaseValue)) || 0;
    const currentNav = Number(readCell(row, cols.currentNav)) || 0;
    const currentValue = Number(readCell(row, cols.currentValue)) || 0;
    const dividend = Number(readCell(row, cols.dividend)) || 0;
    const gain = Number(readCell(row, cols.gain)) || 0;
    const holdingDays = Number(readCell(row, cols.holdingDays)) || 0;
    const absoluteReturn = Number(readCell(row, cols.absoluteReturn)) || 0;
    const xirr = parseNullableNumber(readCell(row, cols.xirr));
    const cagr = calculatePointToPointCagr(
      purchaseValue,
      currentValue,
      holdingDays
    );
    const comments = String(readCell(row, cols.comments) || "").trim();

    if (schemeName && folioNo && balanceUnits > 0) {
      holdings.push({
        schemeName,
        folioNo,
        balanceUnits,
        purchaseNav,
        purchaseValue,
        currentNav,
        currentValue,
        dividend,
        gain,
        holdingDays,
        absoluteReturn,
        cagr,
        xirr,
        comments: comments || null,
        category: currentCategory || "Equity",
        memberName: currentMemberName || "Default Client",
        memberPan: currentMemberPan,
      });
    }
  }

  const allMemberNames = new Set<string>([
    ...holdings.map((h) => h.memberName),
    ...memberXirrMap.keys(),
  ]);
  const memberCagrs: {
    memberName: string;
    cagr: number | null;
    xirr?: number | null;
  }[] = [];

  for (const memberName of allMemberNames) {
    const memberActiveHoldings = holdings.filter(
      (h) => h.memberName === memberName && h.balanceUnits > 0
    );
    const cagr = calculateWeightedPortfolioCagr(memberActiveHoldings);
    const xirr = memberXirrMap.get(memberName) ?? null;
    if (cagr !== null || xirr !== null) {
      memberCagrs.push({ memberName, cagr, xirr });
    }
  }

  const familyCagr = calculateWeightedPortfolioCagr(
    holdings.filter((h) => h.balanceUnits > 0)
  );

  return {
    asOfDate,
    holdings,
    familyCagr,
    familyXirr,
    memberCagrs,
    schemaWarnings: headerRes.warnings,
    unrecognizedColumns: headerRes.unrecognizedHeaders,
  };
}
