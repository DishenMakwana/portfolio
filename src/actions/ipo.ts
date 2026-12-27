"use server";

import { db } from "@/db/db";
import { ipoRecords, ipoSellTrades, familyMembers } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  parseIpoWorkbook,
  generateIpoSampleWorkbookBuffer,
} from "@/lib/ipoXlsxParser";
import {
  computeIpoRollForward,
  normalizeIpoName,
  normalizeMemberName,
  isIpoRecordIdentical,
} from "@/helpers/ipo";
import { clearIpoCache } from "@/lib/ipoService";
import type {
  CreateIpoInput,
  UpdateIpoInput,
  IpoUploadResult,
  ExistingIpoComparisonItem,
} from "@/types/ipo";

export async function uploadIpoXlsxAction(
  formData: FormData
): Promise<IpoUploadResult> {
  try {
    const file = formData.get("file") as File | null;
    if (!file) {
      return {
        success: false,
        message: "No file selected.",
        totalProcessed: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parseResult = parseIpoWorkbook(buffer);
    if (!parseResult.success || parseResult.records.length === 0) {
      return {
        success: false,
        message: "Failed to parse IPO records from Excel file.",
        totalProcessed: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        errors: parseResult.errors,
      };
    }

    // Parallel fetch of members and existing IPO records with child trades joined via SQL JSON_AGG
    const [allMembers, existingRecordsWithTrades] = await Promise.all([
      db
        .select({
          id: familyMembers.id,
          name: familyMembers.name,
        })
        .from(familyMembers),
      db
        .select({
          id: ipoRecords.id,
          broker: ipoRecords.broker,
          memberName: ipoRecords.memberName,
          memberId: ipoRecords.memberId,
          ipoName: ipoRecords.ipoName,
          symbol: ipoRecords.symbol,
          allotmentDate: ipoRecords.allotmentDate,
          issuePrice: ipoRecords.issuePrice,
          allottedQty: ipoRecords.allottedQty,
          totalInvested: ipoRecords.totalInvested,
          totalSoldQty: ipoRecords.totalSoldQty,
          grossSellAmount: ipoRecords.grossSellAmount,
          avgSellPrice: ipoRecords.avgSellPrice,
          brokerCharges: ipoRecords.brokerCharges,
          netBankCredit: ipoRecords.netBankCredit,
          netProfit: ipoRecords.netProfit,
          returnPct: ipoRecords.returnPct,
          status: ipoRecords.status,
          notes: ipoRecords.notes,
          trades: sql<
            Array<{
              sellPrice: number;
              sellQty: number;
              sellAmount: number;
              tradeDate: string | null;
              notes: string | null;
            }>
          >`COALESCE(
            JSON_AGG(
              JSON_BUILD_OBJECT(
                'sellPrice', ${ipoSellTrades.sellPrice},
                'sellQty', ${ipoSellTrades.sellQty},
                'sellAmount', ${ipoSellTrades.sellAmount},
                'tradeDate', ${ipoSellTrades.tradeDate},
                'notes', ${ipoSellTrades.notes}
              ) ORDER BY ${ipoSellTrades.id} ASC
            ) FILTER (WHERE ${ipoSellTrades.id} IS NOT NULL),
            '[]'::json
          )`,
        })
        .from(ipoRecords)
        .leftJoin(ipoSellTrades, eq(ipoSellTrades.ipoRecordId, ipoRecords.id))
        .groupBy(ipoRecords.id),
    ]);

    // Prepare existing comparison items
    const existingComparisonItems: ExistingIpoComparisonItem[] =
      existingRecordsWithTrades.map((r) => ({
        id: r.id,
        broker: r.broker,
        memberName: r.memberName,
        memberId: r.memberId,
        ipoName: r.ipoName,
        symbol: r.symbol,
        allotmentDate: r.allotmentDate,
        issuePrice: r.issuePrice,
        allottedQty: r.allottedQty,
        totalInvested: r.totalInvested,
        totalSoldQty: r.totalSoldQty,
        grossSellAmount: r.grossSellAmount,
        avgSellPrice: r.avgSellPrice,
        brokerCharges: r.brokerCharges,
        netBankCredit: r.netBankCredit,
        netProfit: r.netProfit,
        returnPct: r.returnPct,
        status: r.status,
        notes: r.notes,
        trades: r.trades || [],
      }));

    // Build member lookup maps
    const memberNameToIdMap = new Map<string, number>();
    for (const m of allMembers) {
      if (m.name) memberNameToIdMap.set(normalizeMemberName(m.name), m.id);
    }

    let insertedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const matchedDbRecordIds = new Set<number>();

    // Process parsed records inside a single transaction to eliminate per-statement commit latency
    await db.transaction(async (tx) => {
      for (const item of parseResult.records) {
        const calc = computeIpoRollForward(item);
        const cleanMember = normalizeMemberName(item.memberName);
        let matchedMemberId: number | null = null;

        if (memberNameToIdMap.has(cleanMember)) {
          matchedMemberId = memberNameToIdMap.get(cleanMember)!;
        } else {
          for (const [name, id] of memberNameToIdMap.entries()) {
            if (cleanMember.includes(name) || name.includes(cleanMember)) {
              matchedMemberId = id;
              break;
            }
          }
        }

        const normIncomingIpo = normalizeIpoName(item.ipoName);
        const normIncomingBroker = item.broker.trim().toLowerCase();

        // Find candidates matching the user and stock name that haven't been matched yet
        const userStockCandidates = existingComparisonItems.filter((cand) => {
          if (matchedDbRecordIds.has(cand.id)) return false;
          const stockMatch = normalizeIpoName(cand.ipoName) === normIncomingIpo;
          if (!stockMatch) return false;
          const memberMatch =
            (matchedMemberId !== null && cand.memberId === matchedMemberId) ||
            normalizeMemberName(cand.memberName) === cleanMember;
          return memberMatch;
        });

        let candidate: ExistingIpoComparisonItem | undefined;
        if (userStockCandidates.length === 1) {
          candidate = userStockCandidates[0];
        } else if (userStockCandidates.length > 1) {
          // Prefer candidate that also matches broker if present
          candidate =
            userStockCandidates.find(
              (c) => c.broker.trim().toLowerCase() === normIncomingBroker
            ) || userStockCandidates[0];
        }

        if (candidate) {
          matchedDbRecordIds.add(candidate.id);

          if (isIpoRecordIdentical(candidate, item, calc)) {
            // Exactly identical: no database modification needed
            skippedCount++;
          } else {
            // Modified record: update ipoRecords and refresh child trades
            await tx
              .update(ipoRecords)
              .set({
                broker: item.broker,
                memberName: item.memberName,
                memberId: matchedMemberId,
                ipoName: item.ipoName,
                symbol: item.symbol || item.ipoName,
                allotmentDate: item.allotmentDate || null,
                issuePrice: item.issuePrice,
                allottedQty: item.allottedQty,
                totalInvested: calc.totalInvested,
                totalSoldQty: calc.totalSoldQty,
                grossSellAmount: calc.grossSellAmount,
                avgSellPrice: calc.avgSellPrice,
                brokerCharges: calc.brokerCharges,
                netBankCredit: calc.netBankCredit,
                netProfit: calc.netProfit,
                returnPct: calc.returnPct,
                status: calc.status,
                notes: item.notes || null,
                sourceFile: file.name,
                updatedAt: new Date(),
              })
              .where(eq(ipoRecords.id, candidate.id));

            await tx
              .delete(ipoSellTrades)
              .where(eq(ipoSellTrades.ipoRecordId, candidate.id));

            if (item.trades.length > 0) {
              await tx.insert(ipoSellTrades).values(
                item.trades.map((t) => ({
                  ipoRecordId: candidate.id,
                  sellPrice: t.sellPrice,
                  sellQty: t.sellQty,
                  sellAmount:
                    t.sellAmount ||
                    Math.round(t.sellPrice * t.sellQty * 100) / 100,
                  tradeDate: t.tradeDate || null,
                  notes: t.notes || null,
                }))
              );
            }
            updatedCount++;
          }
        } else {
          // Brand new record: insert ipoRecords and child trades
          const [newRecord] = await tx
            .insert(ipoRecords)
            .values({
              broker: item.broker,
              memberName: item.memberName,
              memberId: matchedMemberId,
              ipoName: item.ipoName,
              symbol: item.symbol || item.ipoName,
              allotmentDate: item.allotmentDate || null,
              issuePrice: item.issuePrice,
              allottedQty: item.allottedQty,
              totalInvested: calc.totalInvested,
              totalSoldQty: calc.totalSoldQty,
              grossSellAmount: calc.grossSellAmount,
              avgSellPrice: calc.avgSellPrice,
              brokerCharges: calc.brokerCharges,
              netBankCredit: calc.netBankCredit,
              netProfit: calc.netProfit,
              returnPct: calc.returnPct,
              status: calc.status,
              notes: item.notes || null,
              sourceFile: file.name,
            })
            .returning({ id: ipoRecords.id });

          if (newRecord && item.trades.length > 0) {
            await tx.insert(ipoSellTrades).values(
              item.trades.map((t) => ({
                ipoRecordId: newRecord.id,
                sellPrice: t.sellPrice,
                sellQty: t.sellQty,
                sellAmount:
                  t.sellAmount ||
                  Math.round(t.sellPrice * t.sellQty * 100) / 100,
                tradeDate: t.tradeDate || null,
                notes: t.notes || null,
              }))
            );
          }
          insertedCount++;
        }
      }
    });

    clearIpoCache();
    revalidatePath("/ipos");

    return {
      success: true,
      message: `Upload complete: ${insertedCount} newly added, ${updatedCount} updated, ${skippedCount} unchanged.`,
      totalProcessed: parseResult.records.length,
      insertedCount,
      updatedCount,
      skippedCount,
      importedCount: insertedCount + updatedCount,
      errors: parseResult.errors.length > 0 ? parseResult.errors : undefined,
    };
  } catch (err: unknown) {
    console.error("Error uploading IPO Excel file:", err);
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Failed to upload IPO Excel: ${message}`,
      totalProcessed: 0,
      insertedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
    };
  }
}

export async function createIpoRecordAction(
  data: CreateIpoInput
): Promise<{ success: boolean; message: string; id?: number }> {
  try {
    const calc = computeIpoRollForward(data);

    const [newRecord] = await db.transaction(async (tx) => {
      const [record] = await tx
        .insert(ipoRecords)
        .values({
          broker: data.broker,
          memberName: data.memberName,
          memberId: data.memberId || null,
          ipoName: data.ipoName,
          symbol: data.symbol || data.ipoName,
          allotmentDate: data.allotmentDate || null,
          issuePrice: data.issuePrice,
          allottedQty: data.allottedQty,
          totalInvested: calc.totalInvested,
          totalSoldQty: calc.totalSoldQty,
          grossSellAmount: calc.grossSellAmount,
          avgSellPrice: calc.avgSellPrice,
          brokerCharges: calc.brokerCharges,
          netBankCredit: calc.netBankCredit,
          netProfit: calc.netProfit,
          returnPct: calc.returnPct,
          status: calc.status,
          notes: data.notes || null,
          sourceFile: "Manual Entry",
        })
        .returning({ id: ipoRecords.id });

      if (record && data.trades.length > 0) {
        await tx.insert(ipoSellTrades).values(
          data.trades.map((t) => ({
            ipoRecordId: record.id,
            sellPrice: t.sellPrice,
            sellQty: t.sellQty,
            sellAmount:
              t.sellAmount || Math.round(t.sellPrice * t.sellQty * 100) / 100,
            tradeDate: t.tradeDate || null,
            notes: t.notes || null,
          }))
        );
      }
      return [record];
    });

    clearIpoCache();
    revalidatePath("/ipos");
    return {
      success: true,
      message: "IPO record created successfully.",
      id: newRecord.id,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Failed to create IPO record: ${message}`,
    };
  }
}

export async function updateIpoRecordAction(
  id: number,
  data: UpdateIpoInput
): Promise<{ success: boolean; message: string }> {
  try {
    const existing = await db
      .select({
        broker: ipoRecords.broker,
        memberName: ipoRecords.memberName,
        memberId: ipoRecords.memberId,
        ipoName: ipoRecords.ipoName,
        symbol: ipoRecords.symbol,
        allotmentDate: ipoRecords.allotmentDate,
        issuePrice: ipoRecords.issuePrice,
        allottedQty: ipoRecords.allottedQty,
        brokerCharges: ipoRecords.brokerCharges,
        netBankCredit: ipoRecords.netBankCredit,
        notes: ipoRecords.notes,
      })
      .from(ipoRecords)
      .where(eq(ipoRecords.id, id))
      .limit(1);

    if (existing.length === 0) {
      return { success: false, message: "IPO record not found." };
    }

    const current = existing[0];
    const fullInput: CreateIpoInput = {
      broker: data.broker || current.broker,
      memberName: data.memberName || current.memberName,
      memberId: data.memberId !== undefined ? data.memberId : current.memberId,
      ipoName: data.ipoName || current.ipoName,
      symbol: data.symbol || current.symbol || undefined,
      allotmentDate: data.allotmentDate || current.allotmentDate || undefined,
      issuePrice: data.issuePrice || current.issuePrice,
      allottedQty: data.allottedQty || current.allottedQty,
      brokerCharges:
        data.brokerCharges !== undefined
          ? data.brokerCharges
          : current.brokerCharges,
      netBankCredit:
        data.netBankCredit !== undefined
          ? data.netBankCredit
          : current.netBankCredit,
      notes: data.notes !== undefined ? data.notes : current.notes || undefined,
      trades: data.trades || [],
    };

    const calc = computeIpoRollForward(fullInput);

    await db.transaction(async (tx) => {
      await tx
        .update(ipoRecords)
        .set({
          broker: fullInput.broker,
          memberName: fullInput.memberName,
          memberId: fullInput.memberId,
          ipoName: fullInput.ipoName,
          symbol: fullInput.symbol || null,
          allotmentDate: fullInput.allotmentDate || null,
          issuePrice: fullInput.issuePrice,
          allottedQty: fullInput.allottedQty,
          totalInvested: calc.totalInvested,
          totalSoldQty: calc.totalSoldQty,
          grossSellAmount: calc.grossSellAmount,
          avgSellPrice: calc.avgSellPrice,
          brokerCharges: calc.brokerCharges,
          netBankCredit: calc.netBankCredit,
          netProfit: calc.netProfit,
          returnPct: calc.returnPct,
          status: calc.status,
          notes: fullInput.notes || null,
          updatedAt: new Date(),
        })
        .where(eq(ipoRecords.id, id));

      if (data.trades) {
        // Re-sync trades atomically within transaction
        await tx.delete(ipoSellTrades).where(eq(ipoSellTrades.ipoRecordId, id));
        if (data.trades.length > 0) {
          await tx.insert(ipoSellTrades).values(
            data.trades.map((t) => ({
              ipoRecordId: id,
              sellPrice: t.sellPrice,
              sellQty: t.sellQty,
              sellAmount:
                t.sellAmount || Math.round(t.sellPrice * t.sellQty * 100) / 100,
              tradeDate: t.tradeDate || null,
              notes: t.notes || null,
            }))
          );
        }
      }
    });

    clearIpoCache();
    revalidatePath("/ipos");
    return { success: true, message: "IPO record updated successfully." };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Failed to update IPO record: ${message}`,
    };
  }
}

export async function deleteIpoRecordAction(
  id: number
): Promise<{ success: boolean; message: string }> {
  try {
    await db.delete(ipoRecords).where(eq(ipoRecords.id, id));
    clearIpoCache();
    revalidatePath("/ipos");
    return { success: true, message: "IPO record deleted successfully." };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Failed to delete IPO record: ${message}`,
    };
  }
}

export async function getIpoTemplateDownloadBufferAction(): Promise<{
  success: boolean;
  base64?: string;
  filename: string;
  error?: string;
}> {
  try {
    const buffer = await generateIpoSampleWorkbookBuffer();
    return {
      success: true,
      base64: buffer.toString("base64"),
      filename: "sample_allotted_ipos.xlsx",
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      filename: "sample_allotted_ipos.xlsx",
      error: message,
    };
  }
}
