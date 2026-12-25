import { cache } from "react";
import { db } from "@/db/db";
import {
  depositPersons,
  depositBanks,
  depositPersonBankAccounts,
  depositPersonAnnualLimits,
  depositMonthlyLimits,
  bankDeposits,
} from "@/db/schema";
import { eq, desc, asc, sql } from "drizzle-orm";
import { getGlobalCache } from "@/lib/cacheRegistry";
import {
  getTimedCacheValue,
  setTimedCacheValue,
  type TimedCacheEntry,
} from "@/helpers/tradingDays";
import type {
  BankDepositDashboardData,
  BankDepositKpis,
  PersonMonthlySummary,
  AccountMonthlySummary,
} from "@/types/bankDeposit";
import {
  computeDepositStatus,
  getCurrentFinancialYearAndMonth,
} from "@/helpers/bankDeposit";

const depositCache = getGlobalCache<
  string,
  TimedCacheEntry<BankDepositDashboardData>
>("bankDeposit:dashboard");
const inFlightDepositData = getGlobalCache<
  string,
  Promise<BankDepositDashboardData>
>("bankDeposit:inFlightData");

export function clearBankDepositCache(): void {
  depositCache.clear();
  inFlightDepositData.clear();
}

export const getBankDepositDashboardData = cache(
  async function getBankDepositDashboardData(
    requestedFY?: string,
    requestedMonth?: number | null
  ): Promise<BankDepositDashboardData> {
    const currentMeta = getCurrentFinancialYearAndMonth();
    const fy = requestedFY || currentMeta.financialYear;
    const isAllMonths =
      requestedMonth === null ||
      requestedMonth === undefined ||
      requestedMonth === 0;
    const month = isAllMonths ? null : requestedMonth;

    const cacheKey = `${fy}:${month ?? "all"}`;
    const cached = getTimedCacheValue(depositCache, cacheKey);
    if (cached) {
      return cached;
    }

    const inFlight = inFlightDepositData.get(cacheKey);
    if (inFlight) return inFlight;

    const computePromise = (async (): Promise<BankDepositDashboardData> => {
      // Parallel execute independent queries using Promise.all
      // Replaced multiple independent fetches and JS stitching with SQL INNER JOINs and DB pushdown aggregations
      const [
        allPersons,
        allBanks,
        allAccounts,
        annualLimits,
        monthlyLimits,
        accountDepositAggregates,
        enrichedTransactions,
      ] = await Promise.all([
        db
          .select({
            id: depositPersons.id,
            name: depositPersons.name,
            notes: depositPersons.notes,
            createdAt: depositPersons.createdAt,
            updatedAt: depositPersons.updatedAt,
          })
          .from(depositPersons)
          .orderBy(asc(depositPersons.id)),

        db
          .select({
            id: depositBanks.id,
            bankName: depositBanks.bankName,
            createdAt: depositBanks.createdAt,
            updatedAt: depositBanks.updatedAt,
          })
          .from(depositBanks)
          .orderBy(asc(depositBanks.id)),

        // Join bank name directly onto active accounts
        db
          .select({
            id: depositPersonBankAccounts.id,
            personId: depositPersonBankAccounts.personId,
            bankId: depositPersonBankAccounts.bankId,
            bankName: depositBanks.bankName,
            accountIdentifier: depositPersonBankAccounts.accountIdentifier,
            accountNumber: depositPersonBankAccounts.accountNumber,
            isActive: depositPersonBankAccounts.isActive,
            createdAt: depositPersonBankAccounts.createdAt,
            updatedAt: depositPersonBankAccounts.updatedAt,
          })
          .from(depositPersonBankAccounts)
          .innerJoin(
            depositBanks,
            eq(depositPersonBankAccounts.bankId, depositBanks.id)
          )
          .where(eq(depositPersonBankAccounts.isActive, true))
          .orderBy(asc(depositPersonBankAccounts.id)),

        db
          .select({
            id: depositPersonAnnualLimits.id,
            personId: depositPersonAnnualLimits.personId,
            financialYear: depositPersonAnnualLimits.financialYear,
            annualTargetLimit: depositPersonAnnualLimits.annualTargetLimit,
            createdAt: depositPersonAnnualLimits.createdAt,
            updatedAt: depositPersonAnnualLimits.updatedAt,
          })
          .from(depositPersonAnnualLimits)
          .orderBy(desc(depositPersonAnnualLimits.financialYear)),

        db
          .select({
            id: depositMonthlyLimits.id,
            personBankAccountId: depositMonthlyLimits.personBankAccountId,
            financialYear: depositMonthlyLimits.financialYear,
            month: depositMonthlyLimits.month,
            monthlyLimit: depositMonthlyLimits.monthlyLimit,
            createdAt: depositMonthlyLimits.createdAt,
            updatedAt: depositMonthlyLimits.updatedAt,
          })
          .from(depositMonthlyLimits)
          .where(eq(depositMonthlyLimits.financialYear, fy)),

        // Server-side aggregation: push monthly/annual sums and counts down to PostgreSQL
        db
          .select({
            personBankAccountId: bankDeposits.personBankAccountId,
            totalFyDeposited: sql<number>`COALESCE(SUM(${bankDeposits.amount}), 0)::float`,
            totalMonthDeposited: isAllMonths
              ? sql<number>`COALESCE(SUM(${bankDeposits.amount}), 0)::float`
              : sql<number>`COALESCE(SUM(CASE WHEN ${bankDeposits.month} = ${month} THEN ${bankDeposits.amount} ELSE 0 END), 0)::float`,
            monthTxCount: isAllMonths
              ? sql<number>`COALESCE(COUNT(${bankDeposits.id}), 0)::int`
              : sql<number>`COALESCE(COUNT(CASE WHEN ${bankDeposits.month} = ${month} THEN 1 ELSE NULL END), 0)::int`,
          })
          .from(bankDeposits)
          .where(eq(bankDeposits.financialYear, fy))
          .groupBy(bankDeposits.personBankAccountId),

        // Single SQL INNER JOIN query for all enriched transactions (eliminates JS loops and map stitches)
        db
          .select({
            id: bankDeposits.id,
            personBankAccountId: bankDeposits.personBankAccountId,
            depositDate: bankDeposits.depositDate,
            financialYear: bankDeposits.financialYear,
            month: bankDeposits.month,
            amount: bankDeposits.amount,
            comment: bankDeposits.comment,
            personId: depositPersons.id,
            personName: depositPersons.name,
            bankId: depositBanks.id,
            bankName: depositBanks.bankName,
            accountIdentifier: depositPersonBankAccounts.accountIdentifier,
            accountNumber: depositPersonBankAccounts.accountNumber,
            createdAt: bankDeposits.createdAt,
            updatedAt: bankDeposits.updatedAt,
          })
          .from(bankDeposits)
          .innerJoin(
            depositPersonBankAccounts,
            eq(bankDeposits.personBankAccountId, depositPersonBankAccounts.id)
          )
          .innerJoin(
            depositPersons,
            eq(depositPersonBankAccounts.personId, depositPersons.id)
          )
          .innerJoin(
            depositBanks,
            eq(depositPersonBankAccounts.bankId, depositBanks.id)
          )
          .where(eq(bankDeposits.financialYear, fy))
          .orderBy(desc(bankDeposits.depositDate), desc(bankDeposits.id)),
      ]);

      // Map annual limits by personId with smart prior-year fallback
      // If a person has an explicit limit for `fy`, use it.
      // Otherwise, fallback to the latest configured limit from a prior year.
      const allConfiguredFYs = new Set<string>([
        "2026-27",
        "2027-28",
        "2028-29",
      ]);
      const personAnnualRecordsMap = new Map<
        number,
        { financialYear: string; annualTargetLimit: number }[]
      >();

      for (const al of annualLimits) {
        allConfiguredFYs.add(al.financialYear);
        const list = personAnnualRecordsMap.get(al.personId) || [];
        list.push({
          financialYear: al.financialYear,
          annualTargetLimit: al.annualTargetLimit,
        });
        personAnnualRecordsMap.set(al.personId, list);
      }

      const annualLimitMap = new Map<number, number>();
      for (const p of allPersons) {
        const records = personAnnualRecordsMap.get(p.id) || [];
        const exactMatch = records.find((r) => r.financialYear === fy);
        if (exactMatch) {
          annualLimitMap.set(p.id, exactMatch.annualTargetLimit);
        } else {
          // Fallback to most recent prior configured target
          const priorConfig =
            records.find((r) => r.financialYear < fy) || records[0];
          annualLimitMap.set(
            p.id,
            priorConfig ? priorConfig.annualTargetLimit : 0
          );
        }
      }

      // Map monthly limits by `${personBankAccountId}:${month}` and calculate full-year total monthly limits
      const monthlyLimitMap = new Map<string, number>();
      for (const ml of monthlyLimits) {
        allConfiguredFYs.add(ml.financialYear);
        monthlyLimitMap.set(
          `${ml.personBankAccountId}:${ml.month}`,
          ml.monthlyLimit
        );
      }

      // Populate aggregated totals from PostgreSQL
      const accountMonthDepositsMap = new Map<number, number>();
      const accountMonthTxCountMap = new Map<number, number>();
      const accountFyDepositsMap = new Map<number, number>();

      for (const agg of accountDepositAggregates) {
        accountFyDepositsMap.set(
          agg.personBankAccountId,
          Number(agg.totalFyDeposited) || 0
        );
        accountMonthDepositsMap.set(
          agg.personBankAccountId,
          Number(agg.totalMonthDeposited) || 0
        );
        accountMonthTxCountMap.set(
          agg.personBankAccountId,
          Number(agg.monthTxCount) || 0
        );
      }

      // Group accounts by personId
      const personAccountsMap = new Map<number, typeof allAccounts>();
      for (const acc of allAccounts) {
        const list = personAccountsMap.get(acc.personId) || [];
        list.push(acc);
        personAccountsMap.set(acc.personId, list);
      }

      // Build PersonMonthlySummary array
      let totalFyDeposited = 0;
      let totalFyAnnualTarget = 0;
      let monthDeposited = 0;
      let monthTotalLimit = 0;

      const personSummaries: PersonMonthlySummary[] = allPersons.map((p) => {
        const pAccounts = personAccountsMap.get(p.id) || [];
        const annualTarget = annualLimitMap.get(p.id) || 0;
        totalFyAnnualTarget += annualTarget;

        let personMonthDeposits = 0;
        let personMonthLimit = 0;
        let personAnnualDeposits = 0;

        const accountSummaries: AccountMonthlySummary[] = pAccounts.map(
          (acc) => {
            const bankName = acc.bankName;
            // In All Months mode, bank accounts do not have a yearly limit.
            // Never multiply monthlyLimit * 12. Yearly target defined by user is the final yearly limit.
            const mLimit = isAllMonths
              ? 0
              : monthlyLimitMap.get(`${acc.id}:${month}`) || 0;
            const mDeposited = accountMonthDepositsMap.get(acc.id) || 0;
            const fyDeposited = accountFyDepositsMap.get(acc.id) || 0;
            const txCount = accountMonthTxCountMap.get(acc.id) || 0;

            personMonthDeposits += mDeposited;
            personMonthLimit += mLimit;
            personAnnualDeposits += fyDeposited;

            const { status, utilizationPct, remainingLimit } =
              computeDepositStatus(mDeposited, mLimit);

            return {
              accountId: acc.id,
              personId: p.id,
              bankId: acc.bankId,
              bankName,
              accountIdentifier: acc.accountIdentifier,
              accountNumber: acc.accountNumber,
              monthlyLimit: mLimit,
              depositedAmount: isAllMonths ? fyDeposited : mDeposited,
              remainingLimit: isAllMonths ? 0 : remainingLimit,
              utilizationPct: isAllMonths ? 0 : utilizationPct,
              status: isAllMonths ? "AVAILABLE" : status,
              depositCount: txCount,
            };
          }
        );

        totalFyDeposited += personAnnualDeposits;

        const { status: annualStatus, utilizationPct: annualUtilizationPct } =
          computeDepositStatus(personAnnualDeposits, annualTarget);

        if (isAllMonths) {
          // When isAllMonths is true, the user's defined Yearly Target is the final yearly limit.
          // All calculations and display bars are strictly based on the user's Yearly Target.
          return {
            personId: p.id,
            personName: p.name,
            notes: p.notes,
            annualTargetLimit: annualTarget,
            annualTotalDeposited: personAnnualDeposits,
            annualRemainingLimit: annualTarget - personAnnualDeposits,
            annualUtilizationPct,
            annualStatus,
            totalMonthlyLimit: annualTarget,
            totalMonthDeposited: personAnnualDeposits,
            totalMonthRemaining: annualTarget - personAnnualDeposits,
            monthUtilizationPct: annualUtilizationPct,
            overallStatus: annualStatus,
            accounts: accountSummaries,
          };
        }

        monthDeposited += personMonthDeposits;
        monthTotalLimit += personMonthLimit;

        const { status: overallStatus, utilizationPct: monthUtilizationPct } =
          computeDepositStatus(personMonthDeposits, personMonthLimit);

        return {
          personId: p.id,
          personName: p.name,
          notes: p.notes,
          annualTargetLimit: annualTarget,
          annualTotalDeposited: personAnnualDeposits,
          annualRemainingLimit: annualTarget - personAnnualDeposits,
          annualUtilizationPct,
          annualStatus,
          totalMonthlyLimit: personMonthLimit,
          totalMonthDeposited: personMonthDeposits,
          totalMonthRemaining: personMonthLimit - personMonthDeposits,
          monthUtilizationPct,
          overallStatus,
          accounts: accountSummaries,
        };
      });

      const kpis: BankDepositKpis = {
        totalFyDeposited,
        totalFyAnnualTarget,
        fyRemainingLimit: totalFyAnnualTarget - totalFyDeposited,
        monthDeposited: isAllMonths ? totalFyDeposited : monthDeposited,
        monthTotalLimit: isAllMonths ? totalFyAnnualTarget : monthTotalLimit,
        monthRemainingLimit: isAllMonths
          ? totalFyAnnualTarget - totalFyDeposited
          : monthTotalLimit - monthDeposited,
        totalPersonsCount: allPersons.length,
        totalAccountsCount: allAccounts.length,
        totalTransactionsCount: enrichedTransactions.length,
      };

      // Available financial years: derived dynamically from database configurations
      const availableFinancialYears = Array.from(allConfiguredFYs).sort();

      const result: BankDepositDashboardData = {
        financialYear: fy,
        month,
        availableFinancialYears,
        kpis,
        persons: personSummaries,
        transactions: enrichedTransactions,
        allPersonsList: allPersons.map((p) => ({ id: p.id, name: p.name })),
        allBanksList: allBanks.map((b) => ({ id: b.id, bankName: b.bankName })),
        allAccountsList: allAccounts.map((a) => ({
          id: a.id,
          personId: a.personId,
          bankId: a.bankId,
          bankName: a.bankName,
          accountIdentifier: a.accountIdentifier,
        })),
      };

      setTimedCacheValue(depositCache, cacheKey, result);
      return result;
    })();

    inFlightDepositData.set(cacheKey, computePromise);
    try {
      return await computePromise;
    } finally {
      inFlightDepositData.delete(cacheKey);
    }
  }
);

/**
 * Copies all annual targets and monthly limits from sourceFY to targetFY.
 */
export async function cloneMonthlyLimits(
  sourceFY: string,
  targetFY: string
): Promise<{ clonedAnnualCount: number; clonedMonthlyCount: number }> {
  // Parallel fetch source annual and monthly limits with explicit column selections
  const [sourceAnnual, sourceMonthly] = await Promise.all([
    db
      .select({
        personId: depositPersonAnnualLimits.personId,
        annualTargetLimit: depositPersonAnnualLimits.annualTargetLimit,
      })
      .from(depositPersonAnnualLimits)
      .where(eq(depositPersonAnnualLimits.financialYear, sourceFY)),

    db
      .select({
        personBankAccountId: depositMonthlyLimits.personBankAccountId,
        month: depositMonthlyLimits.month,
        monthlyLimit: depositMonthlyLimits.monthlyLimit,
      })
      .from(depositMonthlyLimits)
      .where(eq(depositMonthlyLimits.financialYear, sourceFY)),
  ]);

  let clonedAnnualCount = 0;
  let clonedMonthlyCount = 0;

  const insertPromises: Promise<unknown>[] = [];

  if (sourceAnnual.length > 0) {
    const annualInserts = sourceAnnual.map((a) => ({
      personId: a.personId,
      financialYear: targetFY,
      annualTargetLimit: a.annualTargetLimit,
    }));
    insertPromises.push(
      db
        .insert(depositPersonAnnualLimits)
        .values(annualInserts)
        .onConflictDoNothing()
    );
    clonedAnnualCount = annualInserts.length;
  }

  if (sourceMonthly.length > 0) {
    const monthlyInserts = sourceMonthly.map((m) => ({
      personBankAccountId: m.personBankAccountId,
      financialYear: targetFY,
      month: m.month,
      monthlyLimit: m.monthlyLimit,
    }));
    insertPromises.push(
      db
        .insert(depositMonthlyLimits)
        .values(monthlyInserts)
        .onConflictDoNothing()
    );
    clonedMonthlyCount = monthlyInserts.length;
  }

  if (insertPromises.length > 0) {
    await Promise.all(insertPromises);
  }

  clearBankDepositCache();
  return { clonedAnnualCount, clonedMonthlyCount };
}
