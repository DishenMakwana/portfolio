import ExcelJS from "exceljs";
import type {
  BankDepositDashboardData,
  DepositTransactionWithRelations,
} from "@/types/bankDeposit";

export async function generateDepositExportWorkbookBuffer(
  data: BankDepositDashboardData
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Portfolio Manager";
  workbook.lastModifiedBy = "Portfolio Manager";
  workbook.created = new Date();
  workbook.modified = new Date();

  const fy = data.financialYear;

  // Thin border style for clean Excel grid rendering
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFD3D3D3" } },
    left: { style: "thin", color: { argb: "FFD3D3D3" } },
    bottom: { style: "thin", color: { argb: "FFD3D3D3" } },
    right: { style: "thin", color: { argb: "FFD3D3D3" } },
  };

  // Header fill colors matching reference spreadsheet
  const DARK_RED_HEADER = "FFC00000"; // Title banner dark red
  const LIGHT_YELLOW_BANK_LIMIT = "FFFFF2CC"; // Bank limit row light yellow
  const DARK_YELLOW_BANK_LIMIT = "FFFFD966"; // Bank limit Total dark yellow
  const PINK_TARGET_LIMIT = "FFFCE4D6"; // Total deposit limit row
  const SALMON_TARGET_TOTAL = "FFF1948A"; // Total deposit limit Total cell
  const LIGHT_GREEN_TOTAL_DEPOSIT = "FFD9EAD3"; // Total deposit row light green
  const DARK_GREEN_TOTAL_CELL = "FF6AA84F"; // Total deposit Total cell dark green
  const LIGHT_BLUE_REMAINING = "FFCFE2F3"; // Remaining row light blue
  const DARK_BLUE_REMAINING_TOTAL = "FF8EBAE5"; // Remaining Total cell dark blue

  // ==========================================
  // SHEET 1: FY Deposit Grid
  // ==========================================
  const ws1 = workbook.addWorksheet(`FY${fy.replace("-", "_")} Deposit`, {
    views: [{ showGridLines: true }],
  });

  // Generous column spacing so all data and headers are fully visible
  ws1.getColumn(1).width = 24; // Column A: Row labels
  data.persons.forEach((_, idx) => {
    ws1.getColumn(idx + 2).width = 20; // Person columns
  });
  const totalColIndex = data.persons.length + 2;
  ws1.getColumn(totalColIndex).width = 22; // Total column

  // Row 1: Merged Title Banner (A1:B1) centered (+2 font size and bold)
  ws1.mergeCells("A1:B1");
  const titleRow = ws1.getRow(1);
  titleRow.height = 28;

  const titleCell = ws1.getCell("A1");
  titleCell.value = `FY${fy} Deposit`;
  titleCell.font = {
    name: "Calibri",
    size: 14, // increased +2 from 12
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: DARK_RED_HEADER },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  titleCell.border = thinBorder;

  const b1Cell = ws1.getCell("B1");
  b1Cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: DARK_RED_HEADER },
  };
  b1Cell.border = thinBorder;

  // Row 3: Person Header Row (+2 font size and bold)
  const personHeaderRow = ws1.getRow(3);
  personHeaderRow.height = 26;
  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = personHeaderRow.getCell(colIdx);
    cell.value = p.personName;
    cell.font = { name: "Calibri", size: 13, bold: true }; // increased +2 from 11
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = thinBorder;
  });
  const headerTotalCell = personHeaderRow.getCell(totalColIndex);
  headerTotalCell.value = "Total";
  headerTotalCell.font = { name: "Calibri", size: 13, bold: true }; // increased +2 from 11
  headerTotalCell.alignment = { vertical: "middle", horizontal: "center" };
  headerTotalCell.border = thinBorder;

  // Row 5: Bank Limit Row (light yellow for all values, dark yellow for total)
  const bankLimitRow = ws1.getRow(5);
  bankLimitRow.height = 22;
  const blLabel = bankLimitRow.getCell(1);
  blLabel.value = "Bank Limit";
  blLabel.font = { name: "Calibri", size: 10, bold: true };
  blLabel.alignment = { vertical: "middle", horizontal: "center" };
  blLabel.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: LIGHT_YELLOW_BANK_LIMIT },
  };
  blLabel.border = thinBorder;

  let totalBankLimit = 0;
  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = bankLimitRow.getCell(colIdx);
    cell.value = p.totalMonthlyLimit;
    cell.numFmt = "#,##0";
    cell.font = { name: "Calibri", size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: LIGHT_YELLOW_BANK_LIMIT },
    };
    cell.border = thinBorder;
    totalBankLimit += p.totalMonthlyLimit;
  });
  const blTotalCell = bankLimitRow.getCell(totalColIndex);
  blTotalCell.value = totalBankLimit;
  blTotalCell.numFmt = "#,##0";
  blTotalCell.font = { name: "Calibri", size: 10, bold: true };
  blTotalCell.alignment = { vertical: "middle", horizontal: "center" };
  blTotalCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: DARK_YELLOW_BANK_LIMIT },
  };
  blTotalCell.border = thinBorder;

  // Row 7: Total Deposit Limit Row
  const targetRow = ws1.getRow(7);
  targetRow.height = 24;
  const targetLabel = targetRow.getCell(1);
  targetLabel.value = "Total Deposit Limit";
  targetLabel.font = { name: "Calibri", size: 10, bold: true };
  targetLabel.alignment = { vertical: "middle", horizontal: "center" };
  targetLabel.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: PINK_TARGET_LIMIT },
  };
  targetLabel.border = thinBorder;

  let grandTotalTarget = 0;
  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = targetRow.getCell(colIdx);
    cell.value = p.annualTargetLimit;
    cell.numFmt = "#,##0";
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: PINK_TARGET_LIMIT },
    };
    cell.border = thinBorder;
    grandTotalTarget += p.annualTargetLimit;
  });
  const targetTotalCell = targetRow.getCell(totalColIndex);
  targetTotalCell.value = grandTotalTarget;
  targetTotalCell.numFmt = "#,##0";
  targetTotalCell.font = { name: "Calibri", size: 11, bold: true };
  targetTotalCell.alignment = { vertical: "middle", horizontal: "center" };
  targetTotalCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: SALMON_TARGET_TOTAL },
  };
  targetTotalCell.border = thinBorder;

  // Group deposit transactions by person for this financial year
  const personTxMap = new Map<number, DepositTransactionWithRelations[]>();
  for (const p of data.persons) {
    personTxMap.set(p.personId, []);
  }
  for (const tx of data.transactions) {
    const list = personTxMap.get(tx.personId);
    if (list) {
      list.push(tx);
    }
  }

  // Sort each person's deposits in ascending order of date (earliest to latest)
  for (const [, list] of personTxMap) {
    list.sort((a, b) => {
      const dateCmp = a.depositDate.localeCompare(b.depositDate);
      return dateCmp !== 0 ? dateCmp : a.id - b.id;
    });
  }

  let maxDeposits = 0;
  for (const p of data.persons) {
    const count = personTxMap.get(p.personId)?.length || 0;
    if (count > maxDeposits) {
      maxDeposits = count;
    }
  }

  // Row 9 onwards: Deposits
  let currentExcelRow = 9;
  for (let i = 0; i < maxDeposits; i++) {
    const dRow = ws1.getRow(currentExcelRow);

    // Dynamic row height if any deposit in this row has a comment
    let maxCommentLen = 0;
    for (const p of data.persons) {
      const tx = personTxMap.get(p.personId)?.[i];
      if (tx?.comment && tx.comment.trim()) {
        const textLen = `${tx.amount} (${tx.comment.trim()})`.length;
        if (textLen > maxCommentLen) {
          maxCommentLen = textLen;
        }
      }
    }

    if (maxCommentLen > 0) {
      const lines = Math.max(2, Math.ceil(maxCommentLen / 18));
      dRow.height = Math.max(32, lines * 16);
    } else {
      dRow.height = 20;
    }

    const labelCell = dRow.getCell(1);
    labelCell.value = i === 0 ? "Deposit" : "";
    labelCell.font = { name: "Calibri", size: 10, bold: i === 0 };
    labelCell.alignment = { vertical: "middle", horizontal: "center" };
    labelCell.border = thinBorder;

    data.persons.forEach((p, idx) => {
      const colIdx = idx + 2;
      const cell = dRow.getCell(colIdx);
      const tx = personTxMap.get(p.personId)?.[i];

      if (tx) {
        if (tx.comment && tx.comment.trim()) {
          cell.value = `${tx.amount} (${tx.comment.trim()})`;
          cell.alignment = {
            vertical: "middle",
            horizontal: "center",
            wrapText: true,
          };
        } else {
          cell.value = tx.amount;
          cell.numFmt = "#,##0";
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
        cell.font = { name: "Calibri", size: 10 };
      }
      cell.border = thinBorder;
    });

    const totalBlankCell = dRow.getCell(totalColIndex);
    totalBlankCell.border = thinBorder;

    currentExcelRow++;
  }

  // Status marker row (e.g., "LIMIT", "OCT LIMIT")
  const statusRow = ws1.getRow(currentExcelRow);
  statusRow.height = 20;
  const statusLabelCell = statusRow.getCell(1);
  statusLabelCell.border = thinBorder;

  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = statusRow.getCell(colIdx);
    if (p.overallStatus === "EXCEEDED" || p.overallStatus === "REACHED") {
      cell.value = "LIMIT";
      cell.font = { name: "Calibri", size: 10, bold: true };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    } else if (p.overallStatus === "NEAR_LIMIT") {
      cell.value = "OCT LIMIT";
      cell.font = { name: "Calibri", size: 10, bold: true };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    }
    cell.border = thinBorder;
  });
  statusRow.getCell(totalColIndex).border = thinBorder;
  currentExcelRow += 2; // Blank spacing row

  // Total Deposit Row (light green for all values, dark green for total)
  const totalDepRow = ws1.getRow(currentExcelRow);
  totalDepRow.height = 24;
  const tdLabel = totalDepRow.getCell(1);
  tdLabel.value = "Total Deposit";
  tdLabel.font = { name: "Calibri", size: 10, bold: true };
  tdLabel.alignment = { vertical: "middle", horizontal: "center" };
  tdLabel.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: LIGHT_GREEN_TOTAL_DEPOSIT },
  };
  tdLabel.border = thinBorder;

  let grandTotalDeposited = 0;
  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = totalDepRow.getCell(colIdx);
    cell.value = p.annualTotalDeposited;
    cell.numFmt = "#,##0";
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: LIGHT_GREEN_TOTAL_DEPOSIT },
    };
    cell.border = thinBorder;
    grandTotalDeposited += p.annualTotalDeposited;
  });
  const tdTotalCell = totalDepRow.getCell(totalColIndex);
  tdTotalCell.value = grandTotalDeposited;
  tdTotalCell.numFmt = "#,##0";
  tdTotalCell.font = { name: "Calibri", size: 11, bold: true };
  tdTotalCell.alignment = { vertical: "middle", horizontal: "center" };
  tdTotalCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: DARK_GREEN_TOTAL_CELL },
  };
  tdTotalCell.border = thinBorder;
  currentExcelRow += 2; // Blank row

  // Remaining Row (light blue for all values, dark blue for total, entire row bold)
  const remRow = ws1.getRow(currentExcelRow);
  remRow.height = 24;
  const remLabel = remRow.getCell(1);
  remLabel.value = "Remaining";
  remLabel.font = { name: "Calibri", size: 10, bold: true };
  remLabel.alignment = { vertical: "middle", horizontal: "center" };
  remLabel.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: LIGHT_BLUE_REMAINING },
  };
  remLabel.border = thinBorder;

  let grandTotalRemaining = 0;
  data.persons.forEach((p, idx) => {
    const colIdx = idx + 2;
    const cell = remRow.getCell(colIdx);
    cell.value = p.annualRemainingLimit;
    cell.numFmt = "#,##0";
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: p.annualRemainingLimit < 0 ? { argb: "FF9C0006" } : undefined,
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: LIGHT_BLUE_REMAINING },
    };
    cell.border = thinBorder;
    grandTotalRemaining += p.annualRemainingLimit;
  });
  const remTotalCell = remRow.getCell(totalColIndex);
  remTotalCell.value = grandTotalRemaining;
  remTotalCell.numFmt = "#,##0";
  remTotalCell.font = { name: "Calibri", size: 11, bold: true };
  remTotalCell.alignment = { vertical: "middle", horizontal: "center" };
  remTotalCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: DARK_BLUE_REMAINING_TOTAL },
  };
  remTotalCell.border = thinBorder;

  // ==========================================
  // SHEET 2: Full Transaction Ledger
  // ==========================================
  const ws2 = workbook.addWorksheet("Deposit Ledger", {
    views: [{ showGridLines: true }],
  });

  const ledgerHeaders = [
    "Deposit Date",
    "Financial Year",
    "Person",
    "Bank",
    "Account / Label",
    "Amount",
    "Comment",
  ];

  const ws2HeaderRow = ws2.getRow(1);
  ws2HeaderRow.height = 24;
  ledgerHeaders.forEach((h, idx) => {
    const cell = ws2HeaderRow.getCell(idx + 1);
    cell.value = h;
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2C3E50" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = thinBorder;
  });

  ws2.getColumn(1).width = 16;
  ws2.getColumn(2).width = 16;
  ws2.getColumn(3).width = 20;
  ws2.getColumn(4).width = 20;
  ws2.getColumn(5).width = 20;
  ws2.getColumn(6).width = 18;
  ws2.getColumn(7).width = 30;

  data.transactions.forEach((t, rowIdx) => {
    const row = ws2.getRow(rowIdx + 2);
    const hasLongComment = Boolean(t.comment && t.comment.length > 25);
    row.height = hasLongComment ? 28 : 20;
    row.getCell(1).value = t.depositDate;
    row.getCell(2).value = t.financialYear;
    row.getCell(3).value = t.personName;
    row.getCell(4).value = t.bankName;
    row.getCell(5).value = t.accountIdentifier;
    row.getCell(6).value = t.amount;
    row.getCell(6).numFmt = "#,##0";
    row.getCell(7).value = t.comment || "";

    for (let c = 1; c <= 7; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).font = { name: "Calibri", size: 10 };
      if (c === 6) {
        row.getCell(c).alignment = { vertical: "middle", horizontal: "right" };
      } else if (c === 1 || c === 2) {
        row.getCell(c).alignment = { vertical: "middle", horizontal: "center" };
      } else if (c === 7) {
        row.getCell(c).alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: true,
        };
      } else {
        row.getCell(c).alignment = { vertical: "middle", horizontal: "left" };
      }
    }
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
