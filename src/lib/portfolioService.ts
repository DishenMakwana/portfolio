import { cache } from "react";
import { db } from "../db/db";
import {
  reports,
  familyMembers,
  schemes,
  holdingsSnapshot,
  transactions,
  sipMandates,
  memberReportCagrs,
  sipTransactions,
  zerodhaTransactions,
  schemeCategoryRankings,
  watchlistFundAnalytics,
} from "../db/schema";
import {
  eq,
  asc,
  desc,
  sql,
  and,
  isNotNull,
  gte,
  lte,
  inArray,
} from "drizzle-orm";
import { getGlobalCache } from "@/lib/cacheRegistry";
import { autoMapScheme } from "./mfApi";
import { parseMonthYear } from "@/utils/dates";
import {
  isBuyTransactionType,
  isSellTransactionType,
} from "@/helpers/transactions";
import {
  cleanFolioNumber,
  normalizeSchemeName,
} from "@/helpers/schemeNormalize";
import type {
  HoldingDetails,
  ParsedHolding,
  SipMandateRow,
  ReportTimelineHoldingRow,
} from "@/types/portfolio";
import type { ParsedSipMandate, SaveSipMandatesResult } from "@/types/sips";
import { buildValuationData } from "@/helpers/valuation";
import { clearJourneyCache } from "@/lib/journeyService";
import type { ValuationData } from "@/types/valuation";
import type { ReportRef } from "@/types/upload-tracker";
import type { SchemeHoldingStatus } from "@/types/mapping";
import type {
  RawTransactionWithMeta,
  TransactionRow,
  FindTransactionsParams,
} from "@/types/transactions";
import type { MappingScheme } from "@/types/mapping";
import {
  getAllSchemesAthMap,
  computeFundAthMetrics,
  clearAthCache,
} from "@/helpers/ath";
import type { FundDetailsPageData } from "@/types/fund-details";

// In-memory caches for frequently-read portfolio metadata
const reportsCache = getGlobalCache<string, Array<typeof reports.$inferSelect>>(
  "portfolio:reports",
  10
);
const inFlightReportsCache = getGlobalCache<
  string,
  Promise<Array<typeof reports.$inferSelect>>
>("portfolio:inFlightReports");

const schemesCache = getGlobalCache<string, Array<typeof schemes.$inferSelect>>(
  "portfolio:schemes",
  10
);
const inFlightSchemesCache = getGlobalCache<
  string,
  Promise<Array<typeof schemes.$inferSelect>>
>("portfolio:inFlightSchemes");

const allTransactionsCache = getGlobalCache<string, TransactionRow[]>(
  "portfolio:allTransactions"
);
const inFlightAllTransactionsCache = getGlobalCache<
  string,
  Promise<TransactionRow[]>
>("portfolio:inFlightAllTransactions");

const rawTransactionsCache = getGlobalCache<string, RawTransactionWithMeta[]>(
  "portfolio:rawTransactions",
  10
);
const inFlightRawTransactionsCache = getGlobalCache<
  string,
  Promise<RawTransactionWithMeta[]>
>("portfolio:inFlightRawTransactions");

const schemesWithFolioStatsCache = getGlobalCache<string, MappingScheme[]>(
  "portfolio:schemesWithFolioStats",
  10
);
const inFlightSchemesWithFolioStatsCache = getGlobalCache<
  string,
  Promise<MappingScheme[]>
>("portfolio:inFlightSchemesWithFolioStats");

const sipMandatesCache = getGlobalCache<string, SipMandateRow[]>(
  "portfolio:sipMandates",
  10
);
const inFlightSipMandatesCache = getGlobalCache<
  string,
  Promise<SipMandateRow[]>
>("portfolio:inFlightSipMandates");

const familyMembersCache = getGlobalCache<
  string,
  Array<typeof familyMembers.$inferSelect>
>("portfolio:familyMembers", 10);
const inFlightFamilyMembersCache = getGlobalCache<
  string,
  Promise<Array<typeof familyMembers.$inferSelect>>
>("portfolio:inFlightFamilyMembers");

const reportHoldingsCache = getGlobalCache<number, HoldingDetails[]>(
  "portfolio:reportHoldings"
);
const reportHoldingsPromiseCache = getGlobalCache<
  number,
  Promise<HoldingDetails[]>
>("portfolio:reportHoldingsPromise");
const valuationCache = getGlobalCache<string, ValuationData>(
  "portfolio:valuation"
);
const inFlightValuationCache = getGlobalCache<string, Promise<ValuationData>>(
  "portfolio:inFlightValuation"
);
const batchTimelineHoldingsCache = getGlobalCache<
  string,
  Map<number, ReportTimelineHoldingRow[]>
>("portfolio:batchTimelineHoldings", 20);
const inFlightBatchTimelineHoldingsCache = getGlobalCache<
  string,
  Promise<Map<number, ReportTimelineHoldingRow[]>>
>("portfolio:inFlightBatchTimelineHoldings");
const fundDetailsPageCache = getGlobalCache<
  string,
  { data: FundDetailsPageData; timestamp: number }
>("portfolio:fundDetailsPage");

export function getCachedFundDetails(
  cacheKey: string,
  ttlMs: number
): FundDetailsPageData | null {
  const entry = fundDetailsPageCache.get(cacheKey);
  if (entry && Date.now() - entry.timestamp < ttlMs) {
    return entry.data;
  }
  return null;
}

export function setCachedFundDetails(
  cacheKey: string,
  data: FundDetailsPageData
): void {
  fundDetailsPageCache.set(cacheKey, { data, timestamp: Date.now() });
}

export function clearFundDetailsCache(): void {
  fundDetailsPageCache.clear();
}

export function clearPortfolioServiceCaches(): void {
  reportsCache.clear();
  inFlightReportsCache.clear();
  schemesCache.clear();
  inFlightSchemesCache.clear();
  schemesWithFolioStatsCache.clear();
  inFlightSchemesWithFolioStatsCache.clear();
  sipMandatesCache.clear();
  inFlightSipMandatesCache.clear();
  familyMembersCache.clear();
  inFlightFamilyMembersCache.clear();
  allTransactionsCache.clear();
  inFlightAllTransactionsCache.clear();
  rawTransactionsCache.clear();
  inFlightRawTransactionsCache.clear();
  reportHoldingsCache.clear();
  reportHoldingsPromiseCache.clear();
  valuationCache.clear();
  inFlightValuationCache.clear();
  batchTimelineHoldingsCache.clear();
  inFlightBatchTimelineHoldingsCache.clear();
  clearFundDetailsCache();
  clearAthCache();
  clearJourneyCache();
}

export async function getRawTransactionsWithMeta(): Promise<
  RawTransactionWithMeta[]
> {
  const cached = rawTransactionsCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightRawTransactionsCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<RawTransactionWithMeta[]> => {
    try {
      const rows = await db
        .select({
          id: transactions.id,
          schemeId: transactions.schemeId,
          memberId: transactions.memberId,
          folioNo: transactions.folioNo,
          date: transactions.date,
          type: transactions.type,
          transactionType: transactions.transactionType,
          units: transactions.units,
          amount: transactions.amount,
          nav: transactions.nav,
          stt: transactions.stt,
          stampDuty: transactions.stampDuty,
          schemeCategory: schemes.category,
          schemeName: schemes.name,
          schemeCodeApi: schemes.schemeCodeApi,
          memberName: familyMembers.name,
          memberPan: familyMembers.pan,
        })
        .from(transactions)
        .leftJoin(schemes, eq(transactions.schemeId, schemes.id))
        .leftJoin(familyMembers, eq(transactions.memberId, familyMembers.id))
        .orderBy(asc(transactions.date));

      rawTransactionsCache.set("all", rows);
      return rows;
    } finally {
      inFlightRawTransactionsCache.delete("all");
    }
  })();

  inFlightRawTransactionsCache.set("all", promise);
  return promise;
}

export async function findTransactionsWithMeta(
  params?: FindTransactionsParams
): Promise<RawTransactionWithMeta[]> {
  // If no specific filters, use the main cached dataset
  if (
    !params ||
    (params.memberId === undefined &&
      params.schemeId === undefined &&
      params.minDate === undefined &&
      params.maxDate === undefined &&
      params.folioNo === undefined &&
      params.limit === undefined)
  ) {
    const all = await getRawTransactionsWithMeta();
    if (params?.order === "desc") {
      return [...all].reverse();
    }
    return all;
  }

  // If already in RAM cache, filter directly in memory for instant speed
  const cached = rawTransactionsCache.get("all");
  if (cached) {
    let result = cached;
    if (params.memberId !== undefined) {
      result = result.filter((tx) => tx.memberId === params.memberId);
    }
    if (params.schemeId !== undefined) {
      result = result.filter((tx) => tx.schemeId === params.schemeId);
    }
    if (params.minDate !== undefined) {
      result = result.filter((tx) => tx.date >= params.minDate!);
    }
    if (params.maxDate !== undefined) {
      result = result.filter((tx) => tx.date <= params.maxDate!);
    }
    if (params.folioNo !== undefined) {
      result = result.filter((tx) => tx.folioNo === params.folioNo);
    }
    if (params.order === "desc") {
      result = [...result].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id - a.id
      );
    }
    if (params.limit !== undefined) {
      result = result.slice(0, params.limit);
    }
    return result;
  }

  // Otherwise, construct dynamic Drizzle conditions (omitting undefined filters)
  const conditions = [];
  if (params.memberId !== undefined) {
    conditions.push(eq(transactions.memberId, params.memberId));
  }
  if (params.schemeId !== undefined) {
    conditions.push(eq(transactions.schemeId, params.schemeId));
  }
  if (params.minDate !== undefined) {
    conditions.push(gte(transactions.date, params.minDate));
  }
  if (params.maxDate !== undefined) {
    conditions.push(lte(transactions.date, params.maxDate));
  }
  if (params.folioNo !== undefined) {
    conditions.push(eq(transactions.folioNo, params.folioNo));
  }

  const query = db
    .select({
      id: transactions.id,
      schemeId: transactions.schemeId,
      memberId: transactions.memberId,
      folioNo: transactions.folioNo,
      date: transactions.date,
      type: transactions.type,
      transactionType: transactions.transactionType,
      units: transactions.units,
      amount: transactions.amount,
      nav: transactions.nav,
      stt: transactions.stt,
      stampDuty: transactions.stampDuty,
      schemeCategory: schemes.category,
      schemeName: schemes.name,
      schemeCodeApi: schemes.schemeCodeApi,
      memberName: familyMembers.name,
      memberPan: familyMembers.pan,
    })
    .from(transactions)
    .leftJoin(schemes, eq(transactions.schemeId, schemes.id))
    .leftJoin(familyMembers, eq(transactions.memberId, familyMembers.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      params.order === "desc"
        ? desc(transactions.date)
        : asc(transactions.date),
      params.order === "desc" ? desc(transactions.id) : asc(transactions.id)
    );

  if (params.limit !== undefined) {
    return query.limit(params.limit);
  }

  return query;
}

export const getFamilyMembers = cache(async function getFamilyMembers() {
  const cached = familyMembersCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightFamilyMembersCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<
    Array<typeof familyMembers.$inferSelect>
  > => {
    try {
      const result = await db.query.familyMembers.findMany({
        orderBy: [asc(familyMembers.name)],
        columns: {
          id: true,
          name: true,
          pan: true,
          address: true,
          email: true,
          mobile: true,
          dematNominee: true,
          dpId: true,
          clientId: true,
          dpName: true,
          boSubStatus: true,
          bsda: true,
          rgess: true,
        },
      });
      familyMembersCache.set(
        "all",
        result as Array<typeof familyMembers.$inferSelect>
      );
      return result as Array<typeof familyMembers.$inferSelect>;
    } finally {
      inFlightFamilyMembersCache.delete("all");
    }
  })();

  inFlightFamilyMembersCache.set("all", promise);
  return promise;
});

export function clearValuationCache(): void {
  clearPortfolioServiceCaches();
}

/**
 * Safe delete report and all associated child rows
 */
export async function deleteReport(reportId: number): Promise<void> {
  // Execute independent child table deletions concurrently in parallel
  await Promise.all([
    db
      .delete(memberReportCagrs)
      .where(eq(memberReportCagrs.reportId, reportId)),
    db.delete(holdingsSnapshot).where(eq(holdingsSnapshot.reportId, reportId)),
    db
      .update(transactions)
      .set({ sourceReportId: null })
      .where(eq(transactions.sourceReportId, reportId)),
  ]);
  // Delete the report row
  await db.delete(reports).where(eq(reports.id, reportId));

  clearPortfolioServiceCaches();
}

/**
 * Process parsed Excel data and save to database
 */
export async function saveReportSnapshot(
  asOfDate: string,
  filename: string,
  parsedHoldings: ParsedHolding[],
  familyCagr?: number,
  memberCagrs?: { memberName: string; cagr: number }[]
): Promise<number> {
  // 1. Delete existing report for the same date if it exists (for overwrite)
  const existingReport = await db.query.reports.findFirst({
    columns: { id: true },
    where: eq(reports.asOfDate, asOfDate),
  });

  if (existingReport) {
    await deleteReport(existingReport.id);
  }

  // 2. Insert new report metadata
  const [newReport] = await db
    .insert(reports)
    .values({
      asOfDate,
      uploadedAt: new Date().toISOString(),
      filename,
      cagr: familyCagr || null,
    })
    .returning();

  // 3. Pre-fetch existing family members, schemes, and historical candidate snapshots in parallel
  const [allFamilyMembers, allSchemes, candidateSnapshots] = await Promise.all([
    getFamilyMembers(),
    getSchemes(),
    db
      .select({
        id: holdingsSnapshot.id,
        memberId: holdingsSnapshot.memberId,
        schemeId: holdingsSnapshot.schemeId,
        folioNo: holdingsSnapshot.folioNo,
        modeOfHolding: holdingsSnapshot.modeOfHolding,
        kycStatus: holdingsSnapshot.kycStatus,
        ucc: holdingsSnapshot.ucc,
        email: holdingsSnapshot.email,
        mobile: holdingsSnapshot.mobile,
        nominee: holdingsSnapshot.nominee,
        rta: holdingsSnapshot.rta,
        isin: holdingsSnapshot.isin,
        annualisedReturn: holdingsSnapshot.annualisedReturn,
      })
      .from(holdingsSnapshot)
      .where(isNotNull(holdingsSnapshot.modeOfHolding))
      .orderBy(desc(holdingsSnapshot.id)),
  ]);

  // Index family members in memory
  const memberMapByName = new Map<string, (typeof allFamilyMembers)[0]>();
  const memberMapByPan = new Map<string, (typeof allFamilyMembers)[0]>();
  for (const m of allFamilyMembers) {
    memberMapByName.set(m.name.trim().toLowerCase(), m);
    if (m.pan) memberMapByPan.set(m.pan.trim().toUpperCase(), m);
  }

  // Index schemes in memory
  const schemeMapByName = new Map<string, (typeof allSchemes)[0]>();
  const schemeMapByNorm = new Map<string, (typeof allSchemes)[0]>();
  for (const s of allSchemes) {
    schemeMapByName.set(s.name.trim().toLowerCase(), s);
    if (s.normalizedName) {
      schemeMapByNorm.set(s.normalizedName, s);
    }
    schemeMapByNorm.set(normalizeSchemeName(s.name), s);
  }

  // Group historical candidate snapshots by memberId
  const candidateMapByMember = new Map<
    number,
    (typeof candidateSnapshots)[0][]
  >();
  for (const snap of candidateSnapshots) {
    if (snap.memberId) {
      let list = candidateMapByMember.get(snap.memberId);
      if (!list) {
        list = [];
        candidateMapByMember.set(snap.memberId, list);
      }
      list.push(snap);
    }
  }

  const snapshotsToInsert: (typeof holdingsSnapshot.$inferInsert)[] = [];

  // 4. Process family members, schemes and build snapshot objects in memory
  for (const item of parsedHoldings) {
    // 4.1 Get or Create Family Member
    let member = item.memberPan
      ? memberMapByPan.get(item.memberPan.trim().toUpperCase()) || null
      : null;

    if (!member) {
      member =
        memberMapByName.get(item.memberName.trim().toLowerCase()) || null;
    }

    if (!member) {
      const [inserted] = await db
        .insert(familyMembers)
        .values({
          name: item.memberName.trim(),
          pan: item.memberPan ? item.memberPan.trim().toUpperCase() : null,
        })
        .returning();
      member = inserted;
      memberMapByName.set(member.name.trim().toLowerCase(), member);
      if (member.pan) {
        memberMapByPan.set(member.pan.trim().toUpperCase(), member);
      }
    } else if (!member.pan && item.memberPan) {
      const cleanPan = item.memberPan.trim().toUpperCase();
      await db
        .update(familyMembers)
        .set({ pan: cleanPan })
        .where(eq(familyMembers.id, member.id));
      member.pan = cleanPan;
      memberMapByPan.set(cleanPan, member);
    }

    // 4.2 Get or Create Scheme
    const normalizedName = normalizeSchemeName(item.schemeName);
    let scheme =
      schemeMapByName.get(item.schemeName.trim().toLowerCase()) ||
      schemeMapByNorm.get(normalizedName) ||
      null;

    if (!scheme) {
      // Perform auto mapping
      const apiMapping = await autoMapScheme(item.schemeName);
      const [inserted] = await db
        .insert(schemes)
        .values({
          name: item.schemeName,
          normalizedName,
          category: item.category,
          schemeCodeApi: apiMapping ? apiMapping.schemeCode : null,
          mappedAt: apiMapping ? new Date().toISOString() : null,
        })
        .returning();
      scheme = inserted;
      schemeMapByName.set(scheme.name.trim().toLowerCase(), scheme);
      schemeMapByNorm.set(normalizedName, scheme);
    }

    // Try to find a previous snapshot for the same folio and member to inherit details
    const cleanFolio = cleanFolioNumber(item.folioNo);
    const memberCandidates = candidateMapByMember.get(member.id) || [];

    const prevSnapshot =
      memberCandidates.find(
        (s) =>
          cleanFolioNumber(s.folioNo) === cleanFolio &&
          (s.schemeId === scheme.id || !s.schemeId)
      ) ||
      memberCandidates.find((s) => cleanFolioNumber(s.folioNo) === cleanFolio);

    const cleanSavedFolio = item.folioNo.trim().replace(/^'/, "");

    // 4.3 Prepare Snapshot record for bulk insertion
    snapshotsToInsert.push({
      reportId: newReport.id,
      memberId: member.id,
      schemeId: scheme.id,
      folioNo: cleanSavedFolio,
      balanceUnits: item.balanceUnits,
      purchaseNav: item.purchaseNav,
      purchaseValue: item.purchaseValue,
      currentNav: item.currentNav,
      currentValue: item.currentValue,
      dividend: item.dividend || 0,
      gain: item.gain,
      holdingDays: item.holdingDays,
      absoluteReturn: item.absoluteReturn,
      cagr: item.cagr,
      comments: item.comments || null,
      modeOfHolding: prevSnapshot?.modeOfHolding || null,
      kycStatus: prevSnapshot?.kycStatus || null,
      ucc: prevSnapshot?.ucc || null,
      email: prevSnapshot?.email || null,
      mobile: prevSnapshot?.mobile || null,
      nominee: prevSnapshot?.nominee || null,
      rta: prevSnapshot?.rta || null,
      isin: item.isin || prevSnapshot?.isin || null,
      annualisedReturn:
        item.annualisedReturn || prevSnapshot?.annualisedReturn || null,
    });
  }

  // 5. Bulk insert snapshots in chunks of 500
  const CHUNK_SIZE = 500;
  for (let i = 0; i < snapshotsToInsert.length; i += CHUNK_SIZE) {
    const chunk = snapshotsToInsert.slice(i, i + CHUNK_SIZE);
    await db.insert(holdingsSnapshot).values(chunk);
  }

  // 6. Save member-level total CAGRs in batch
  if (memberCagrs && memberCagrs.length > 0) {
    const memberCagrsToInsert: (typeof memberReportCagrs.$inferInsert)[] = [];
    for (const mc of memberCagrs) {
      let member = memberMapByName.get(mc.memberName.trim().toLowerCase());
      if (!member) {
        const [inserted] = await db
          .insert(familyMembers)
          .values({
            name: mc.memberName.trim(),
          })
          .returning();
        member = inserted;
        memberMapByName.set(member.name.trim().toLowerCase(), member);
      }
      memberCagrsToInsert.push({
        reportId: newReport.id,
        memberId: member.id,
        cagr: mc.cagr,
      });
    }

    if (memberCagrsToInsert.length > 0) {
      await db.insert(memberReportCagrs).values(memberCagrsToInsert);
    }
  }

  clearPortfolioServiceCaches();

  return newReport.id;
}

/**
 * Get all reports from database
 */
export const getReports = cache(async function getReports() {
  const cached = reportsCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightReportsCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<Array<typeof reports.$inferSelect>> => {
    try {
      const result = await db.query.reports.findMany({
        orderBy: [desc(reports.asOfDate)],
        columns: {
          id: true,
          asOfDate: true,
          uploadedAt: true,
          filename: true,
          cagr: true,
          casId: true,
        },
      });
      reportsCache.set("all", result as Array<typeof reports.$inferSelect>);
      return result as Array<typeof reports.$inferSelect>;
    } catch (error) {
      console.error(
        "[PortfolioService:getReports] Database query failed, retrying in 250ms...",
        error
      );
      try {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const retryResult = await db.query.reports.findMany({
          orderBy: [desc(reports.asOfDate)],
          columns: {
            id: true,
            asOfDate: true,
            uploadedAt: true,
            filename: true,
            cagr: true,
            casId: true,
          },
        });
        reportsCache.set(
          "all",
          retryResult as Array<typeof reports.$inferSelect>
        );
        return retryResult as Array<typeof reports.$inferSelect>;
      } catch (retryErr) {
        console.error(
          "[PortfolioService:getReports] Database retry also failed:",
          retryErr
        );
        return [];
      }
    } finally {
      inFlightReportsCache.delete("all");
    }
  })();

  inFlightReportsCache.set("all", promise);
  return promise;
});

/**
 * Get detailed holdings snapshot for a specific report, including fully redeemed / inactive folios
 */
export async function getReportHoldings(
  reportId: number,
  asOfDate?: string
): Promise<HoldingDetails[]> {
  const cached = reportHoldingsCache.get(reportId);
  if (cached) {
    return cached.map((h) => ({ ...h }));
  }

  let inFlight = reportHoldingsPromiseCache.get(reportId);
  if (!inFlight) {
    inFlight = (async () => {
      const [snapshots, rawTxs, athMap] = await Promise.all([
        db
          .select({
            id: holdingsSnapshot.id,
            schemeId: holdingsSnapshot.schemeId,
            memberId: holdingsSnapshot.memberId,
            schemeName: schemes.name,
            category: schemes.category,
            schemeCodeApi: schemes.schemeCodeApi,
            folioNo: holdingsSnapshot.folioNo,
            balanceUnits: holdingsSnapshot.balanceUnits,
            purchaseNav: holdingsSnapshot.purchaseNav,
            purchaseValue: holdingsSnapshot.purchaseValue,
            currentNav: holdingsSnapshot.currentNav,
            currentValue: holdingsSnapshot.currentValue,
            gain: holdingsSnapshot.gain,
            holdingDays: holdingsSnapshot.holdingDays,
            absoluteReturn: holdingsSnapshot.absoluteReturn,
            cagr: holdingsSnapshot.cagr,
            comments: holdingsSnapshot.comments,
            memberName: familyMembers.name,
            memberPan: familyMembers.pan,
            modeOfHolding: holdingsSnapshot.modeOfHolding,
            kycStatus: holdingsSnapshot.kycStatus,
            ucc: holdingsSnapshot.ucc,
            email: holdingsSnapshot.email,
            mobile: holdingsSnapshot.mobile,
            nominee: holdingsSnapshot.nominee,
            rta: holdingsSnapshot.rta,
            isin: holdingsSnapshot.isin,
            annualisedReturn: holdingsSnapshot.annualisedReturn,
            asOfDate: reports.asOfDate,
            marketCapData: schemeCategoryRankings.marketCapData,
            assetAllocationData: schemeCategoryRankings.assetAllocationData,
            advancedRatiosData: schemeCategoryRankings.advancedRatiosData,
            vroPortfolioData: watchlistFundAnalytics.vroPortfolioData,
            topHoldingsData: watchlistFundAnalytics.topHoldingsData,
          })
          .from(holdingsSnapshot)
          .leftJoin(schemes, eq(holdingsSnapshot.schemeId, schemes.id))
          .leftJoin(
            schemeCategoryRankings,
            eq(schemes.schemeCodeApi, schemeCategoryRankings.schemeCode)
          )
          .leftJoin(
            watchlistFundAnalytics,
            eq(schemes.schemeCodeApi, watchlistFundAnalytics.schemeCode)
          )
          .leftJoin(
            familyMembers,
            eq(holdingsSnapshot.memberId, familyMembers.id)
          )
          .leftJoin(reports, eq(holdingsSnapshot.reportId, reports.id))
          .where(eq(holdingsSnapshot.reportId, reportId))
          .orderBy(desc(holdingsSnapshot.currentValue)),
        getRawTransactionsWithMeta(),
        getAllSchemesAthMap(asOfDate),
      ]);

      snapshots.forEach((s) => {
        if (s.marketCapData) {
          try {
            (s as unknown as HoldingDetails).marketCap = JSON.parse(
              s.marketCapData
            );
          } catch {
            (s as unknown as HoldingDetails).marketCap = null;
          }
        }
        if (s.assetAllocationData) {
          try {
            (s as unknown as HoldingDetails).assetAllocation = JSON.parse(
              s.assetAllocationData
            );
          } catch {
            (s as unknown as HoldingDetails).assetAllocation = null;
          }
        }
        if (s.advancedRatiosData) {
          try {
            (s as unknown as HoldingDetails).advancedRatios = JSON.parse(
              s.advancedRatiosData
            );
          } catch {
            (s as unknown as HoldingDetails).advancedRatios = null;
          }
        }
        if (s.vroPortfolioData) {
          try {
            const parsed = JSON.parse(s.vroPortfolioData);
            if (parsed && Array.isArray(parsed.topHoldings)) {
              (s as unknown as HoldingDetails).topHoldings = parsed.topHoldings;
            }
            if (parsed && Array.isArray(parsed.sectors)) {
              (s as unknown as HoldingDetails).sectorAllocation =
                parsed.sectors;
            }
          } catch {
            (s as unknown as HoldingDetails).topHoldings = null;
            (s as unknown as HoldingDetails).sectorAllocation = null;
          }
        }
        if (
          !(s as unknown as HoldingDetails).topHoldings &&
          s.topHoldingsData
        ) {
          try {
            const parsed = JSON.parse(s.topHoldingsData);
            if (Array.isArray(parsed)) {
              (s as unknown as HoldingDetails).topHoldings = parsed;
            }
          } catch {
            (s as unknown as HoldingDetails).topHoldings = null;
          }
        }

        const athItem = s.schemeCodeApi ? athMap.get(s.schemeCodeApi) : null;
        if (athItem && athItem.athNav > 0 && s.currentNav > 0) {
          const athMetrics = computeFundAthMetrics(
            s.currentNav,
            athItem.athNav,
            athItem.athDate,
            s.asOfDate || undefined
          );
          (s as unknown as HoldingDetails).athNav = athMetrics.athNav;
          (s as unknown as HoldingDetails).athDate = athMetrics.athDate;
          (s as unknown as HoldingDetails).athCorrectionPct =
            athMetrics.correctionPct;
          (s as unknown as HoldingDetails).athDaysDiff =
            athMetrics.daysSinceAth;
          (s as unknown as HoldingDetails).isLumpsumOpportunity =
            athMetrics.isLumpsumOpportunity;
        } else {
          (s as unknown as HoldingDetails).athNav = null;
          (s as unknown as HoldingDetails).athDate = null;
          (s as unknown as HoldingDetails).athCorrectionPct = null;
          (s as unknown as HoldingDetails).athDaysDiff = null;
          (s as unknown as HoldingDetails).isLumpsumOpportunity = false;
        }
      });

      // Build a set of existing active snapshot keys (memberId_schemeId_folioNo)
      const existingSnapshotKeys = new Set<string>();
      snapshots.forEach((s) => {
        if (s.memberId && s.schemeId && s.folioNo) {
          const cleanFolio = cleanFolioNumber(s.folioNo);
          existingSnapshotKeys.add(`${s.memberId}_${s.schemeId}_${cleanFolio}`);
        }
      });

      // Group transactions by (memberId_schemeId_folioNo)
      const txFolioMap = new Map<
        string,
        {
          firstTxId: number;
          memberId: number;
          schemeId: number;
          memberName: string;
          memberPan: string | null;
          schemeName: string;
          category: string;
          schemeCodeApi: string | null;
          folioNo: string;
          buyUnits: number;
          sellUnits: number;
          buyAmount: number;
          sellAmount: number;
          buyDates: string[];
          sellDates: string[];
          lastNav: number;
        }
      >();

      for (const t of rawTxs) {
        if (!t.memberId || !t.schemeId || !t.folioNo) continue;
        const cleanFolio = cleanFolioNumber(t.folioNo);
        const key = `${t.memberId}_${t.schemeId}_${cleanFolio}`;

        if (!txFolioMap.has(key)) {
          txFolioMap.set(key, {
            firstTxId: t.id,
            memberId: t.memberId,
            schemeId: t.schemeId,
            memberName: t.memberName || "Unknown",
            memberPan: t.memberPan || null,
            schemeName: t.schemeName || "Unknown Scheme",
            category: t.schemeCategory || "Equity",
            schemeCodeApi: t.schemeCodeApi || null,
            folioNo: t.folioNo,
            buyUnits: 0,
            sellUnits: 0,
            buyAmount: 0,
            sellAmount: 0,
            buyDates: [],
            sellDates: [],
            lastNav: t.nav || 0,
          });
        }

        const item = txFolioMap.get(key)!;
        const amt = t.amount || 0;
        const units = t.units || 0;

        if (isBuyTransactionType(t.type)) {
          item.buyUnits += units;
          item.buyAmount += amt;
          if (t.date) item.buyDates.push(t.date);
        } else if (isSellTransactionType(t.type)) {
          item.sellUnits += units;
          item.sellAmount += amt;
          if (t.date) item.sellDates.push(t.date);
        }
      }

      // Patch purchaseValue for existing snapshot rows that have 0 balance and 0 purchaseValue
      snapshots.forEach((s) => {
        if (
          s.memberId &&
          s.schemeId &&
          s.folioNo &&
          (s.balanceUnits ?? 0) <= 0.0001 &&
          (s.purchaseValue ?? 0) === 0
        ) {
          const cleanFolio = cleanFolioNumber(s.folioNo);
          const key = `${s.memberId}_${s.schemeId}_${cleanFolio}`;
          const item = txFolioMap.get(key);
          if (item && item.buyAmount > 0) {
            s.purchaseValue = Math.round(item.buyAmount * 100) / 100;
            s.gain = Math.round((item.sellAmount - item.buyAmount) * 100) / 100;
          }
        }
      });

      // Identify inactive (fully redeemed) folios not already present as active snapshots
      const inactiveHoldings: HoldingDetails[] = [];

      for (const [key, item] of txFolioMap.entries()) {
        const balUnits = item.buyUnits - item.sellUnits;
        const isInactive = balUnits <= 0.0001 && item.buyUnits > 0;

        // Only add if it's inactive and NOT already present in active snapshots
        if (isInactive && !existingSnapshotKeys.has(key)) {
          const netProfit = item.sellAmount - item.buyAmount;
          const absReturn =
            item.buyAmount > 0
              ? Math.round((netProfit / item.buyAmount) * 10000) / 100
              : 0;

          let holdingDays = 1;
          if (item.buyDates.length > 0 && item.sellDates.length > 0) {
            const d1 = new Date(item.buyDates[0]);
            const d2 = new Date(item.sellDates[item.sellDates.length - 1]);
            holdingDays = Math.max(
              1,
              Math.round((d2.getTime() - d1.getTime()) / (1000 * 3600 * 24)) + 1
            );
          }

          inactiveHoldings.push({
            id: -item.firstTxId,
            schemeId: item.schemeId,
            memberId: item.memberId,
            schemeName: item.schemeName,
            category: item.category,
            schemeCodeApi: item.schemeCodeApi,
            folioNo: item.folioNo,
            balanceUnits: 0,
            purchaseNav:
              item.buyUnits > 0 ? item.buyAmount / item.buyUnits : item.lastNav,
            purchaseValue: Math.round(item.buyAmount * 100) / 100,
            currentNav: 0,
            currentValue: 0,
            gain: Math.round(netProfit * 100) / 100,
            holdingDays,
            absoluteReturn: absReturn,
            cagr: 0,
            xirr: 0,
            alpha: 0,
            comments: "Fully Redeemed / Sold",
            memberName: item.memberName,
            memberPan: item.memberPan,
            modeOfHolding: null,
            kycStatus: null,
            ucc: null,
            email: null,
            mobile: null,
            nominee: null,
            rta: null,
            isin: null,
            annualisedReturn: null,
          } as HoldingDetails);
        }
      }

      const allHoldings = [
        ...snapshots,
        ...inactiveHoldings,
      ] as HoldingDetails[];
      reportHoldingsCache.set(reportId, allHoldings);
      return allHoldings;
    })();
    reportHoldingsPromiseCache.set(reportId, inFlight);
  }

  try {
    const result = await inFlight;
    return result.map((h) => ({ ...h }));
  } finally {
    reportHoldingsPromiseCache.delete(reportId);
  }
}

/**
 * Get all schemes mapped & unmapped
 */
export const getSchemes = cache(async function getSchemes() {
  const cached = schemesCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightSchemesCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<Array<typeof schemes.$inferSelect>> => {
    try {
      const result = await db.query.schemes.findMany({
        orderBy: [asc(schemes.name)],
        columns: {
          id: true,
          name: true,
          normalizedName: true,
          category: true,
          schemeCodeApi: true,
          vroUrl: true,
          mappedAt: true,
        },
      });
      schemesCache.set("all", result as Array<typeof schemes.$inferSelect>);
      return result as Array<typeof schemes.$inferSelect>;
    } catch (error) {
      console.error(
        "[PortfolioService:getSchemes] Database query failed, retrying in 250ms...",
        error
      );
      try {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const retryResult = await db.query.schemes.findMany({
          orderBy: [asc(schemes.name)],
          columns: {
            id: true,
            name: true,
            normalizedName: true,
            category: true,
            schemeCodeApi: true,
            vroUrl: true,
            mappedAt: true,
          },
        });
        schemesCache.set(
          "all",
          retryResult as Array<typeof schemes.$inferSelect>
        );
        return retryResult as Array<typeof schemes.$inferSelect>;
      } catch (retryErr) {
        console.error(
          "[PortfolioService:getSchemes] Database retry also failed:",
          retryErr
        );
        return [];
      }
    } finally {
      inFlightSchemesCache.delete("all");
    }
  })();

  inFlightSchemesCache.set("all", promise);
  return promise;
});

/**
 * Get all schemes with active and zero-balance / sold folio statistics
 */
export async function getSchemesWithFolioStats(): Promise<MappingScheme[]> {
  const cached = schemesWithFolioStatsCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightSchemesWithFolioStatsCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<MappingScheme[]> => {
    try {
      const reportsListPromise = getReports();
      const latestCachedReportId = reportsCache.get("all")?.[0]?.id;
      const snapshotsPromise = latestCachedReportId
        ? db.query.holdingsSnapshot.findMany({
            where: eq(holdingsSnapshot.reportId, latestCachedReportId),
            columns: {
              id: true,
              schemeId: true,
              folioNo: true,
              balanceUnits: true,
            },
          })
        : reportsListPromise.then((reps) => {
            const latestId = reps[0]?.id;
            if (!latestId) return [];
            return db.query.holdingsSnapshot.findMany({
              where: eq(holdingsSnapshot.reportId, latestId),
              columns: {
                id: true,
                schemeId: true,
                folioNo: true,
                balanceUnits: true,
              },
            });
          });

      const [reportsList, allSchemes, allTx, snapshots] = await Promise.all([
        reportsListPromise,
        getSchemes(),
        db.query.transactions.findMany({
          orderBy: [desc(transactions.date), desc(transactions.id)],
          columns: {
            id: true,
            schemeId: true,
            folioNo: true,
            type: true,
            units: true,
          },
        }),
        snapshotsPromise,
      ]);

      const latestReport = reportsList[0] || null;

      if (!latestReport) {
        const emptyResult: MappingScheme[] = allSchemes.map((s) => ({
          ...s,
          holdingStatus: "none" as const,
          activeFoliosCount: 0,
          zeroBalanceFoliosCount: 0,
          activeFolios: [],
          zeroBalanceFolios: [],
          activeFolioItems: [],
          zeroBalanceFolioItems: [],
        }));
        schemesWithFolioStatsCache.set("all", emptyResult);
        return emptyResult;
      }

      const schemeActiveFolioMap = new Map<number, Map<string, number>>();
      const schemeZeroFolioMap = new Map<number, Map<string, number>>();

      for (const snap of snapshots) {
        if (!snap.schemeId || !snap.folioNo) continue;
        const cleanFolio = cleanFolioNumber(snap.folioNo);
        if (snap.balanceUnits > 0.0001) {
          if (!schemeActiveFolioMap.has(snap.schemeId)) {
            schemeActiveFolioMap.set(snap.schemeId, new Map());
          }
          schemeActiveFolioMap.get(snap.schemeId)!.set(cleanFolio, snap.id);
        } else {
          if (!schemeZeroFolioMap.has(snap.schemeId)) {
            schemeZeroFolioMap.set(snap.schemeId, new Map());
          }
          schemeZeroFolioMap.get(snap.schemeId)!.set(cleanFolio, snap.id);
        }
      }

      const txFolioUnitsMap = new Map<
        string,
        {
          schemeId: number;
          folioNo: string;
          netUnits: number;
          buyUnits: number;
          latestTxId: number;
        }
      >();

      for (const tx of allTx) {
        if (!tx.schemeId || !tx.folioNo) continue;
        const cleanFolio = cleanFolioNumber(tx.folioNo);
        const key = `${tx.schemeId}_${cleanFolio}`;
        const existing = txFolioUnitsMap.get(key) || {
          schemeId: tx.schemeId,
          folioNo: cleanFolio,
          netUnits: 0,
          buyUnits: 0,
          latestTxId: tx.id,
        };
        if (tx.type === "BUY") {
          existing.netUnits += tx.units;
          existing.buyUnits += tx.units;
        } else {
          existing.netUnits -= tx.units;
        }
        txFolioUnitsMap.set(key, existing);
      }

      for (const item of txFolioUnitsMap.values()) {
        const activeMap = schemeActiveFolioMap.get(item.schemeId);
        if (activeMap && activeMap.has(item.folioNo)) {
          continue;
        }
        if (item.netUnits > 0.0001) {
          if (!schemeActiveFolioMap.has(item.schemeId)) {
            schemeActiveFolioMap.set(item.schemeId, new Map());
          }
          schemeActiveFolioMap
            .get(item.schemeId)!
            .set(item.folioNo, item.latestTxId);
        } else if (item.buyUnits > 0) {
          if (!schemeZeroFolioMap.has(item.schemeId)) {
            schemeZeroFolioMap.set(item.schemeId, new Map());
          }
          schemeZeroFolioMap
            .get(item.schemeId)!
            .set(item.folioNo, item.latestTxId);
        }
      }

      const result = allSchemes.map((s) => {
        const activeMap =
          schemeActiveFolioMap.get(s.id) || new Map<string, number>();
        const zeroMap =
          schemeZeroFolioMap.get(s.id) || new Map<string, number>();

        const activeFolioItems = Array.from(activeMap.entries()).map(
          ([folio, holdingId]) => ({
            folioNo: folio,
            holdingId,
            url: `/fund/${holdingId}`,
          })
        );

        const zeroBalanceFolioItems = Array.from(zeroMap.entries())
          .filter(([folio]) => !activeMap.has(folio))
          .map(([folio, holdingId]) => ({
            folioNo: folio,
            holdingId,
            url: `/fund/sold_${holdingId}`,
          }));

        const activeList = activeFolioItems.map((item) => item.folioNo);
        const zeroList = zeroBalanceFolioItems.map((item) => item.folioNo);

        let holdingStatus: SchemeHoldingStatus = "none";
        if (activeList.length > 0 && zeroList.length > 0) {
          holdingStatus = "mixed";
        } else if (activeList.length > 0) {
          holdingStatus = "active";
        } else if (zeroList.length > 0) {
          holdingStatus = "sold";
        }

        return {
          ...s,
          holdingStatus,
          activeFoliosCount: activeList.length,
          zeroBalanceFoliosCount: zeroList.length,
          activeFolios: activeList,
          zeroBalanceFolios: zeroList,
          activeFolioItems,
          zeroBalanceFolioItems,
        };
      });

      schemesWithFolioStatsCache.set("all", result);
      return result;
    } finally {
      inFlightSchemesWithFolioStatsCache.delete("all");
    }
  })();

  inFlightSchemesWithFolioStatsCache.set("all", promise);
  return promise;
}

/**
 * Get all transactions with scheme name and member name
 */
export async function getAllTransactions(): Promise<TransactionRow[]> {
  const cached = allTransactionsCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightAllTransactionsCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<TransactionRow[]> => {
    try {
      const rows = await db
        .select({
          id: transactions.id,
          date: transactions.date,
          schemeName: schemes.name,
          category: schemes.category,
          folioNo: transactions.folioNo,
          memberName: familyMembers.name,
          type: transactions.type,
          transactionType: transactions.transactionType,
          units: transactions.units,
          nav: transactions.nav,
          amount: transactions.amount,
          stampDuty: transactions.stampDuty,
          stt: transactions.stt,
          schemeId: transactions.schemeId,
          memberId: transactions.memberId,
        })
        .from(transactions)
        .innerJoin(schemes, eq(transactions.schemeId, schemes.id))
        .innerJoin(familyMembers, eq(transactions.memberId, familyMembers.id))
        .orderBy(desc(transactions.date), asc(familyMembers.name));

      allTransactionsCache.set("all", rows);
      return rows;
    } finally {
      inFlightAllTransactionsCache.delete("all");
    }
  })();

  inFlightAllTransactionsCache.set("all", promise);
  return promise;
}

/**
 * Update scheme API code mapping
 */
export async function updateSchemeCode(
  schemeId: number,
  code: string | null
): Promise<void> {
  await db
    .update(schemes)
    .set({
      schemeCodeApi: code,
      mappedAt: code ? new Date().toISOString() : null,
    })
    .where(eq(schemes.id, schemeId));

  clearPortfolioServiceCaches();
}

// ─────────────────────────────────────────────────────────────────────────────
// SIP MANDATE FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Save or replace all SIP mandates from a parsed SIP upload.
 * Strategy: clear all existing records for the same sourceFile, then insert fresh.
 */
export async function saveSipMandates(
  sips: ParsedSipMandate[],
  sourceFile: string
): Promise<SaveSipMandatesResult> {
  const now = new Date().toISOString();
  let inserted = 0;
  let skipped = 0;

  // Pre-fetch all family members, schemes, and mandates to avoid repeated queries in loop
  const [allMembers, allSchemes, allMandates] = await Promise.all([
    getFamilyMembers(),
    db
      .select({
        id: schemes.id,
        name: schemes.name,
        category: schemes.category,
        schemeCodeApi: schemes.schemeCodeApi,
        mappedAt: schemes.mappedAt,
      })
      .from(schemes),
    db
      .select({
        id: sipMandates.id,
        memberId: sipMandates.memberId,
        schemeId: sipMandates.schemeId,
        folioNo: sipMandates.folioNo,
        monthlyAmount: sipMandates.monthlyAmount,
        startMonth: sipMandates.startMonth,
        isActive: sipMandates.isActive,
        uploadedAt: sipMandates.uploadedAt,
        sourceFile: sipMandates.sourceFile,
      })
      .from(sipMandates),
  ]);

  // Cache in Maps for fast, in-memory lookups
  const membersMap = new Map<string, (typeof allMembers)[number]>(
    allMembers.map((m) => [m.name.trim().toLowerCase(), m])
  );
  const schemesMap = new Map<string, (typeof allSchemes)[number]>(
    allSchemes.map((s) => [s.name.trim().toLowerCase(), s])
  );
  const normalizedSchemesMap = new Map<string, (typeof allSchemes)[number]>(
    allSchemes.map((s) => [normalizeSchemeName(s.name), s])
  );

  const mandatesMap = new Map<string, (typeof allMandates)[number]>();

  for (const m of allMandates) {
    if (m.memberId && m.schemeId && m.folioNo) {
      mandatesMap.set(
        `${m.memberId}_${m.schemeId}_${cleanFolioNumber(m.folioNo)}`,
        m
      );
    }
  }

  // Collect and deduplicate all monthly transaction records before single bulk upsert
  const txsMap = new Map<
    string,
    {
      sipMandateId: number;
      month: string;
      amount: number;
      uploadedAt: string;
      sourceFile: string | null;
    }
  >();

  for (const sip of sips) {
    // 1. Get or create member in cache/db
    const memberKey = sip.investorName.trim().toLowerCase();
    let member = membersMap.get(memberKey);
    if (!member) {
      const [m] = await db
        .insert(familyMembers)
        .values({ name: sip.investorName })
        .returning();
      member = m;
      membersMap.set(memberKey, m);
    }

    // 2. Get or create scheme in cache/db with canonical normalization
    const schemeKey = sip.schemeName.trim().toLowerCase();
    const normSchemeKey = normalizeSchemeName(sip.schemeName);
    let scheme =
      schemesMap.get(schemeKey) || normalizedSchemesMap.get(normSchemeKey);

    if (!scheme) {
      const [s] = await db
        .insert(schemes)
        .values({
          name: sip.schemeName,
          normalizedName: normSchemeKey,
          category: "Equity",
        })
        .returning();
      scheme = s;
      schemesMap.set(schemeKey, s);
      normalizedSchemesMap.set(normSchemeKey, s);
    }

    if (!sip.monthlyAmount || sip.monthlyAmount <= 0) {
      skipped++;
      continue;
    }

    // 3. Get or create mandate by member + canonical scheme + clean folio
    const cleanFolio = cleanFolioNumber(sip.folioNo);
    const mandateKey = `${member.id}_${scheme.id}_${cleanFolio}`;
    const existing = mandatesMap.get(mandateKey);

    let mandateId: number;
    if (existing) {
      await db
        .update(sipMandates)
        .set({
          schemeId: scheme.id,
          folioNo: sip.folioNo,
          monthlyAmount: sip.monthlyAmount,
          monthlyHistory: null, // Clear old JSON field
          isActive: sip.isActive ? 1 : 0,
          uploadedAt: now,
          sourceFile,
        })
        .where(eq(sipMandates.id, existing.id));
      mandateId = existing.id;
    } else {
      const [newMandate] = await db
        .insert(sipMandates)
        .values({
          memberId: member.id,
          schemeId: scheme.id,
          folioNo: sip.folioNo,
          monthlyAmount: sip.monthlyAmount,
          monthlyHistory: null,
          startMonth: sip.startMonth,
          isActive: sip.isActive ? 1 : 0,
          uploadedAt: now,
          sourceFile,
        })
        .returning();
      mandateId = newMandate.id;

      // Update our map to avoid duplicate inserts if the same mandate is processed again in the loop
      mandatesMap.set(mandateKey, newMandate);
    }

    // 4. Accumulate unique transaction records per mandate and month
    for (const [month, amount] of Object.entries(sip.monthlyHistory)) {
      const monthKey = month.trim().toUpperCase();
      const txKey = `${mandateId}_${monthKey}`;
      const existingTx = txsMap.get(txKey);
      if (!existingTx || amount > 0) {
        txsMap.set(txKey, {
          sipMandateId: mandateId,
          month: monthKey,
          amount,
          uploadedAt: now,
          sourceFile,
        });
      }
    }

    inserted++;
  }

  // 5. Bulk upsert all monthly transaction records in a single query
  const txsToUpsert = Array.from(txsMap.values());
  if (txsToUpsert.length > 0) {
    await db
      .insert(sipTransactions)
      .values(txsToUpsert)
      .onConflictDoUpdate({
        target: [sipTransactions.sipMandateId, sipTransactions.month],
        set: {
          amount: sql`EXCLUDED.amount`,
          uploadedAt: sql`EXCLUDED.uploaded_at`,
          sourceFile: sql`EXCLUDED.source_file`,
        },
      });
  }

  sipMandatesCache.clear();
  return { inserted, skipped };
}

/**
 * Get all SIP mandates with member and scheme info joined
 */
export async function getSipMandates(): Promise<SipMandateRow[]> {
  const cached = sipMandatesCache.get("all");
  if (cached) {
    return cached;
  }
  const inFlight = inFlightSipMandatesCache.get("all");
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<SipMandateRow[]> => {
    try {
      const reportsListPromise = getReports();
      const latestCachedReportId = reportsCache.get("all")?.[0]?.id;
      const holdingsPromise = latestCachedReportId
        ? db
            .select({
              id: holdingsSnapshot.id,
              schemeId: holdingsSnapshot.schemeId,
              memberId: holdingsSnapshot.memberId,
              folioNo: holdingsSnapshot.folioNo,
            })
            .from(holdingsSnapshot)
            .where(eq(holdingsSnapshot.reportId, latestCachedReportId))
        : reportsListPromise.then((reps) => {
            const latestId = reps[0]?.id;
            if (!latestId) return [];
            return db
              .select({
                id: holdingsSnapshot.id,
                schemeId: holdingsSnapshot.schemeId,
                memberId: holdingsSnapshot.memberId,
                folioNo: holdingsSnapshot.folioNo,
              })
              .from(holdingsSnapshot)
              .where(eq(holdingsSnapshot.reportId, latestId));
          });

      const [reportsList, rows, txs, dbTxs, zTxs, preloadedHoldings] =
        await Promise.all([
          reportsListPromise,
          db
            .select({
              id: sipMandates.id,
              memberId: sipMandates.memberId,
              memberName: familyMembers.name,
              schemeId: sipMandates.schemeId,
              schemeName: schemes.name,
              category: schemes.category,
              folioNo: sipMandates.folioNo,
              monthlyAmount: sipMandates.monthlyAmount,
              startMonth: sipMandates.startMonth,
              isActive: sipMandates.isActive,
              uploadedAt: sipMandates.uploadedAt,
              sourceFile: sipMandates.sourceFile,
            })
            .from(sipMandates)
            .leftJoin(familyMembers, eq(sipMandates.memberId, familyMembers.id))
            .leftJoin(schemes, eq(sipMandates.schemeId, schemes.id))
            .orderBy(asc(familyMembers.name), asc(schemes.name)),
          db
            .select({
              id: sipTransactions.id,
              sipMandateId: sipTransactions.sipMandateId,
              month: sipTransactions.month,
              amount: sipTransactions.amount,
            })
            .from(sipTransactions),
          db
            .select({
              id: transactions.id,
              memberId: transactions.memberId,
              schemeId: transactions.schemeId,
              folioNo: transactions.folioNo,
              date: transactions.date,
            })
            .from(transactions),
          db
            .select({
              id: zerodhaTransactions.id,
              memberId: zerodhaTransactions.memberId,
              schemeId: zerodhaTransactions.schemeId,
              folioNo: zerodhaTransactions.folioNo,
              date: zerodhaTransactions.date,
            })
            .from(zerodhaTransactions),
          holdingsPromise,
        ]);

      const latestReport = reportsList[0] || null;
      const allHoldings =
        preloadedHoldings.length > 0 || !latestReport
          ? preloadedHoldings
          : await db
              .select({
                id: holdingsSnapshot.id,
                schemeId: holdingsSnapshot.schemeId,
                memberId: holdingsSnapshot.memberId,
                folioNo: holdingsSnapshot.folioNo,
              })
              .from(holdingsSnapshot)
              .where(eq(holdingsSnapshot.reportId, latestReport.id));

      // Group transactions by mandateId
      const txsMap: Record<number, Record<string, number>> = {};
      txs.forEach((tx) => {
        if (!tx.sipMandateId) return;
        if (!txsMap[tx.sipMandateId]) txsMap[tx.sipMandateId] = {};
        txsMap[tx.sipMandateId][tx.month] = tx.amount;
      });

      const result = rows.map((r) => {
        const rCleanFolio = cleanFolioNumber(r.folioNo);
        const matchingTxDates: string[] = [];

        if (r.memberId) {
          dbTxs.forEach((t) => {
            if (t.memberId === r.memberId) {
              const tCleanFolio = cleanFolioNumber(t.folioNo);
              const folioMatch =
                rCleanFolio &&
                tCleanFolio &&
                (rCleanFolio.includes(tCleanFolio) ||
                  tCleanFolio.includes(rCleanFolio));
              const schemeMatch = Boolean(
                r.schemeId && t.schemeId === r.schemeId
              );
              if (folioMatch || schemeMatch) {
                if (t.date) matchingTxDates.push(t.date);
              }
            }
          });

          zTxs.forEach((t) => {
            if (t.memberId === r.memberId) {
              const tCleanFolio = cleanFolioNumber(t.folioNo);
              const folioMatch =
                rCleanFolio &&
                tCleanFolio &&
                (rCleanFolio.includes(tCleanFolio) ||
                  tCleanFolio.includes(rCleanFolio));
              const schemeMatch = Boolean(
                r.schemeId && t.schemeId === r.schemeId
              );
              if (folioMatch || schemeMatch) {
                if (t.date) matchingTxDates.push(t.date);
              }
            }
          });
        }

        matchingTxDates.sort();
        let firstTxDate = matchingTxDates[0] || null;

        const mHistory = txsMap[r.id] || {};
        if (!firstTxDate) {
          const activeMonths = Object.keys(mHistory).filter(
            (col) => (mHistory[col] ?? 0) > 0
          );
          if (activeMonths.length > 0) {
            const sortedMonths = activeMonths.sort(
              (a, b) =>
                parseMonthYear(a).getTime() - parseMonthYear(b).getTime()
            );
            const earliestDate = parseMonthYear(sortedMonths[0]);
            if (earliestDate.getTime() > 0) {
              const yyyy = earliestDate.getFullYear();
              const mm = String(earliestDate.getMonth() + 1).padStart(2, "0");
              firstTxDate = `${yyyy}-${mm}-01`;
            }
          }
        }

        if (!firstTxDate && r.startMonth) {
          const parsedStart = parseMonthYear(r.startMonth);
          if (parsedStart.getTime() > 0) {
            const yyyy = parsedStart.getFullYear();
            const mm = String(parsedStart.getMonth() + 1).padStart(2, "0");
            firstTxDate = `${yyyy}-${mm}-01`;
          }
        }

        const matchedHolding = allHoldings.find((h) => {
          if (h.memberId !== r.memberId || h.schemeId !== r.schemeId)
            return false;
          const hCleanFolio = cleanFolioNumber(h.folioNo);
          return (
            hCleanFolio === rCleanFolio ||
            (hCleanFolio &&
              rCleanFolio &&
              (hCleanFolio.includes(rCleanFolio) ||
                rCleanFolio.includes(hCleanFolio)))
          );
        });

        const fallbackTx = !matchedHolding
          ? dbTxs.find(
              (t) => t.memberId === r.memberId && t.schemeId === r.schemeId
            ) ||
            zTxs.find(
              (t) => t.memberId === r.memberId && t.schemeId === r.schemeId
            )
          : null;

        return {
          id: r.id,
          memberId: r.memberId!,
          memberName: r.memberName || "Unknown",
          schemeId: r.schemeId!,
          schemeName: r.schemeName || "Unknown",
          category: r.category || null,
          folioNo: r.folioNo,
          monthlyAmount: r.monthlyAmount,
          monthlyHistory: mHistory,
          startMonth: r.startMonth,
          isActive: r.isActive === 1,
          uploadedAt: r.uploadedAt,
          sourceFile: r.sourceFile,
          firstTxDate,
          holdingId: matchedHolding?.id || null,
          txId: fallbackTx?.id || null,
        };
      });

      sipMandatesCache.set("all", result);
      return result;
    } finally {
      inFlightSipMandatesCache.delete("all");
    }
  })();

  inFlightSipMandatesCache.set("all", promise);
  return promise;
}

/**
 * Delete all SIP mandates (for a fresh re-upload)
 */
export async function clearSipMandates(): Promise<void> {
  await db.delete(sipMandates);
  clearPortfolioServiceCaches();
}

/**
 * Get full Portfolio Valuation hierarchy data
 */
export async function getValuationData(
  reportId?: number,
  preloadedReportsList?: ReportRef[]
): Promise<ValuationData> {
  const cacheKey = `valuation_${reportId || "latest"}`;
  const cached = valuationCache.get(cacheKey);
  if (cached) return cached;

  const inFlight = inFlightValuationCache.get(cacheKey);
  if (inFlight) return inFlight;

  const promise = (async () => {
    try {
      const reportsListPromise = preloadedReportsList
        ? Promise.resolve(preloadedReportsList)
        : getReports();
      const rawTxsPromise = getRawTransactionsWithMeta();
      const holdingsPromise: Promise<HoldingDetails[]> = reportId
        ? getReportHoldings(reportId)
        : reportsListPromise.then((list) =>
            list[0]?.id ? getReportHoldings(list[0].id) : Promise.resolve([])
          );

      const [reportsList, rawTxs, holdings] = await Promise.all([
        reportsListPromise,
        rawTxsPromise,
        holdingsPromise,
      ]);

      const targetReport = reportId
        ? reportsList.find((r) => r.id === reportId) || reportsList[0]
        : reportsList[0];

      if (!targetReport) {
        return {
          members: [],
          summary: {
            totalPurchaseValue: 0,
            totalCurrentValue: 0,
            totalGain: 0,
            weightedHoldingDays: 0,
            absReturnPct: 0,
            cagrPct: 0,
            xirrPct: 0,
            memberCount: 0,
            schemeCount: 0,
            folioCount: 0,
          },
          asOfDate: "",
          reportId: 0,
        };
      }

      const dbTxs = rawTxs.filter((t) => t.schemeId !== null);

      const result = buildValuationData(
        holdings,
        dbTxs,
        targetReport.asOfDate,
        targetReport.id
      );

      valuationCache.set(cacheKey, result);
      return result;
    } finally {
      inFlightValuationCache.delete(cacheKey);
    }
  })();

  inFlightValuationCache.set(cacheKey, promise);
  return promise;
}

/**
 * Batch-fetch lightweight timeline holding totals across multiple historical reports in a single query.
 * Replaces N heavy getReportHoldings calls for timeline and 52W stats.
 */
export async function getBatchReportTimelineHoldings(
  reportIds: number[]
): Promise<Map<number, ReportTimelineHoldingRow[]>> {
  const map = new Map<number, ReportTimelineHoldingRow[]>();
  reportIds.forEach((id) => map.set(id, []));
  if (reportIds.length === 0) return map;

  const cacheKey = [...reportIds].sort((a, b) => a - b).join(",");
  const cached = batchTimelineHoldingsCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const inFlight = inFlightBatchTimelineHoldingsCache.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<
    Map<number, ReportTimelineHoldingRow[]>
  > => {
    try {
      const rows = await db
        .select({
          reportId: holdingsSnapshot.reportId,
          balanceUnits: holdingsSnapshot.balanceUnits,
          purchaseValue: holdingsSnapshot.purchaseValue,
          currentValue: holdingsSnapshot.currentValue,
          holdingDays: holdingsSnapshot.holdingDays,
        })
        .from(holdingsSnapshot)
        .where(inArray(holdingsSnapshot.reportId, reportIds));

      for (const r of rows) {
        if (r.reportId === null) continue;
        const item: ReportTimelineHoldingRow = {
          reportId: r.reportId,
          balanceUnits: r.balanceUnits,
          purchaseValue: r.purchaseValue,
          currentValue: r.currentValue,
          holdingDays: r.holdingDays,
        };
        const list = map.get(r.reportId);
        if (list) {
          list.push(item);
        } else {
          map.set(r.reportId, [item]);
        }
      }

      batchTimelineHoldingsCache.set(cacheKey, map);
      return map;
    } finally {
      inFlightBatchTimelineHoldingsCache.delete(cacheKey);
    }
  })();

  inFlightBatchTimelineHoldingsCache.set(cacheKey, promise);
  return promise;
}
