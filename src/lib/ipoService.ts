import { cache } from "react";
import { db } from "@/db/db";
import { ipoRecords, ipoSellTrades } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { getGlobalCache } from "@/lib/cacheRegistry";
import {
  getTimedCacheValue,
  setTimedCacheValue,
  type TimedCacheEntry,
} from "@/helpers/tradingDays";
import type {
  IpoRecordWithTrades,
  IpoDashboardData,
  IpoFilterState,
  IpoSellTradeRow,
} from "@/types/ipo";
import {
  computeSummaryKpis,
  computeBrokerBreakdown,
  computeMemberBreakdown,
  filterAndSortIpoRecords,
} from "@/helpers/ipo";

const ipoCache = getGlobalCache<string, TimedCacheEntry<IpoDashboardData>>(
  "ipo:dashboard"
);
const inFlightIpoData = getGlobalCache<string, Promise<IpoDashboardData>>(
  "ipo:inFlightData"
);

export function clearIpoCache(): void {
  ipoCache.clear();
  inFlightIpoData.clear();
}

export const getIpoDashboardData = cache(async function getIpoDashboardData(
  filter?: IpoFilterState
): Promise<IpoDashboardData> {
  const cacheKey = JSON.stringify(filter || {});
  const cached = getTimedCacheValue(ipoCache, cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = inFlightIpoData.get(cacheKey);
  if (inFlight) return inFlight;

  const computePromise = (async (): Promise<IpoDashboardData> => {
    // Single-query relational fetch using LEFT JOIN & PostgreSQL JSON_AGG
    // Pushes trade bundling to PostgreSQL and leverages ipo_records_profit_id_idx
    const rawRecords = await db
      .select({
        id: ipoRecords.id,
        broker: ipoRecords.broker,
        memberName: ipoRecords.memberName,
        memberId: ipoRecords.memberId,
        ipoName: ipoRecords.ipoName,
        symbol: ipoRecords.symbol,
        applicationDate: ipoRecords.applicationDate,
        allotmentDate: ipoRecords.allotmentDate,
        listingDate: ipoRecords.listingDate,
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
        sourceFile: ipoRecords.sourceFile,
        createdAt: ipoRecords.createdAt,
        updatedAt: ipoRecords.updatedAt,
        trades: sql<IpoSellTradeRow[]>`COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'id', ${ipoSellTrades.id},
              'ipoRecordId', ${ipoSellTrades.ipoRecordId},
              'sellPrice', ${ipoSellTrades.sellPrice},
              'sellQty', ${ipoSellTrades.sellQty},
              'sellAmount', ${ipoSellTrades.sellAmount},
              'tradeDate', ${ipoSellTrades.tradeDate},
              'notes', ${ipoSellTrades.notes},
              'createdAt', ${ipoSellTrades.createdAt}
            ) ORDER BY ${ipoSellTrades.id} ASC
          ) FILTER (WHERE ${ipoSellTrades.id} IS NOT NULL),
          '[]'::json
        )`,
      })
      .from(ipoRecords)
      .leftJoin(ipoSellTrades, eq(ipoSellTrades.ipoRecordId, ipoRecords.id))
      .groupBy(ipoRecords.id)
      .orderBy(desc(ipoRecords.netProfit), desc(ipoRecords.id));

    const allRecordsWithTrades: IpoRecordWithTrades[] = rawRecords.map((r) => ({
      ...r,
      trades: (r.trades || []).map((t) => ({
        ...t,
        createdAt: new Date(t.createdAt),
      })),
    }));

    // Compute unfiltered metrics
    const kpis = computeSummaryKpis(allRecordsWithTrades);
    const brokerBreakdown = computeBrokerBreakdown(allRecordsWithTrades);
    const memberBreakdown = computeMemberBreakdown(allRecordsWithTrades);

    const brokersSet = new Set<string>();
    const membersSet = new Set<string>();
    for (const r of allRecordsWithTrades) {
      if (r.broker) brokersSet.add(r.broker);
      const m = r.memberName?.trim();
      if (m) membersSet.add(m);
    }

    // Apply filtering and sorting
    const filteredRecords = filter
      ? filterAndSortIpoRecords(allRecordsWithTrades, filter)
      : allRecordsWithTrades;

    const data: IpoDashboardData = {
      records: filteredRecords,
      kpis,
      brokerBreakdown,
      memberBreakdown,
      brokersList: Array.from(brokersSet),
      membersList: Array.from(membersSet).sort((a, b) => a.localeCompare(b)),
    };

    setTimedCacheValue(ipoCache, cacheKey, data);
    return data;
  })();

  inFlightIpoData.set(cacheKey, computePromise);

  try {
    return await computePromise;
  } finally {
    inFlightIpoData.delete(cacheKey);
  }
});
