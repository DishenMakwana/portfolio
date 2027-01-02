import {
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_RATE,
  EQUITY_STCG_RATE,
} from "@/data/taxRules";
import type { TaxHarvestingSummary, TaxStatusType } from "@/types/transactions";
import type { MemberTaxMetrics } from "@/types/taxHarvesting";

/**
 * Extract unique applicant names for filtering from summary lots
 */
export function getAllHarvestingMembers(
  summary?: TaxHarvestingSummary
): string[] {
  if (!summary) return [];
  const members = new Set<string>();
  const allLots = [
    ...summary.taxGainHarvestingLots,
    ...summary.taxLossHarvestingLots,
    ...summary.underperformingExitLots,
    ...(summary.highNavPruningLots || []),
  ];
  allLots.forEach((lot) => {
    if (lot.memberName) members.add(lot.memberName);
  });
  return Array.from(members).sort();
}

/**
 * Computes active member tax metrics dynamically based on selectedMember filter and Section 112A rules.
 */
export function calculateMemberTaxMetrics(
  summary: TaxHarvestingSummary | undefined,
  selectedMember: string,
  allMembers: string[]
): MemberTaxMetrics {
  if (!summary) {
    return {
      memberCount: 1,
      annualLimit: EQUITY_LTCG_EXEMPTION_INR,
      harvestableLtcg: 0,
      totalNetGain: 0,
      exemptionUsed: 0,
      remainingLimit: EQUITY_LTCG_EXEMPTION_INR,
      quotaUsedPct: 0,
      taxSaved: 0,
      totalLoss: 0,
      shortTermLoss: 0,
      longTermLoss: 0,
      lossShield: 0,
      lossLotsCount: 0,
      underperformingCount: 0,
    };
  }

  const deceasedSet = new Set(
    (summary.deceasedMemberNames ?? []).map((n) => n.trim().toUpperCase())
  );

  if (selectedMember !== "All") {
    // Single selected member
    const memberGainLots = summary.taxGainHarvestingLots.filter(
      (l) => l.memberName === selectedMember
    );
    const memberLossLots = summary.taxLossHarvestingLots.filter(
      (l) => l.memberName === selectedMember
    );
    const memberUnderperformingLots = summary.underperformingExitLots.filter(
      (l) => l.memberName === selectedMember
    );

    const harvestableLtcg = memberGainLots.reduce(
      (acc, l) => acc + l.gainLossAmount,
      0
    );
    const shortTermLoss = memberLossLots
      .filter((l) => l.taxType === "STCG")
      .reduce((acc, l) => acc + Math.abs(l.gainLossAmount), 0);
    const longTermLoss = memberLossLots
      .filter((l) => l.taxType === "LTCG")
      .reduce((acc, l) => acc + Math.abs(l.gainLossAmount), 0);
    const totalLoss = shortTermLoss + longTermLoss;
    const lossShield = Math.round(
      shortTermLoss * EQUITY_STCG_RATE + longTermLoss * EQUITY_LTCG_RATE
    );

    const selectedIsDeceased = deceasedSet.has(
      selectedMember.trim().toUpperCase()
    );
    const annualLimit = selectedIsDeceased ? 0 : EQUITY_LTCG_EXEMPTION_INR;
    const exemptionUsed = Math.min(harvestableLtcg, annualLimit);
    const remainingLimit = Math.max(0, annualLimit - exemptionUsed);
    const quotaUsedPct =
      annualLimit > 0
        ? Math.min(100, Math.round((exemptionUsed / annualLimit) * 1000) / 10)
        : 0;
    const taxSaved = Math.round(exemptionUsed * EQUITY_LTCG_RATE);

    const allMemberLots = [
      ...memberGainLots,
      ...memberLossLots,
      ...memberUnderperformingLots,
    ];
    const memberTotalGain = allMemberLots.reduce(
      (acc, l) => acc + l.gainLossAmount,
      0
    );

    return {
      memberCount: selectedIsDeceased ? 0 : 1,
      annualLimit,
      harvestableLtcg: Math.round(harvestableLtcg),
      totalNetGain: Math.round(memberTotalGain),
      exemptionUsed: Math.round(exemptionUsed),
      remainingLimit: Math.round(remainingLimit),
      quotaUsedPct,
      taxSaved,
      totalLoss: Math.round(totalLoss),
      shortTermLoss: Math.round(shortTermLoss),
      longTermLoss: Math.round(longTermLoss),
      lossShield,
      lossLotsCount: memberLossLots.length,
      underperformingCount: memberUnderperformingLots.length,
    };
  }

  // All active members: Per-member LTCG exemption calculation (excluding deceased members)
  const activeLivingMembers = allMembers.filter(
    (m) => !deceasedSet.has(m.trim().toUpperCase())
  );
  const memberCount = Math.max(
    1,
    activeLivingMembers.length || summary.activeMemberCount || 1
  );
  const annualLimit = memberCount * EQUITY_LTCG_EXEMPTION_INR;

  // Group harvestable LTCG by member
  const ltcgGainsByMember = new Map<string, number>();
  for (const lot of summary.taxGainHarvestingLots) {
    const m = lot.memberName || "Default";
    ltcgGainsByMember.set(
      m,
      (ltcgGainsByMember.get(m) || 0) + lot.gainLossAmount
    );
  }

  let totalExemptionUsed = 0;
  let totalTaxSaved = 0;

  if (activeLivingMembers.length > 0) {
    for (const m of activeLivingMembers) {
      const mGain = ltcgGainsByMember.get(m) || 0;
      const mUsed = Math.min(mGain, EQUITY_LTCG_EXEMPTION_INR);
      totalExemptionUsed += mUsed;
      totalTaxSaved += Math.round(mUsed * EQUITY_LTCG_RATE);
    }
  } else {
    totalExemptionUsed = Math.min(summary.harvestableLtcgGain, annualLimit);
    totalTaxSaved = Math.round(totalExemptionUsed * EQUITY_LTCG_RATE);
  }

  const remainingLimit = Math.max(0, annualLimit - totalExemptionUsed);
  const quotaUsedPct =
    annualLimit > 0
      ? Math.min(
          100,
          Math.round((totalExemptionUsed / annualLimit) * 1000) / 10
        )
      : 0;

  return {
    memberCount,
    annualLimit,
    harvestableLtcg: summary.harvestableLtcgGain,
    totalNetGain: summary.totalGain,
    exemptionUsed: Math.round(totalExemptionUsed),
    remainingLimit: Math.round(remainingLimit),
    quotaUsedPct,
    taxSaved: totalTaxSaved,
    totalLoss: summary.totalLossPotential,
    shortTermLoss: summary.totalShortTermLoss,
    longTermLoss: summary.totalLongTermLoss,
    lossShield: summary.potentialTaxLossShield,
    lossLotsCount: summary.taxLossHarvestingLots.length,
    underperformingCount: summary.underperformingExitLots.length,
  };
}

/**
 * Returns Tailwind text color class for a transaction tax status.
 */
export function getTaxStatusColor(status: TaxStatusType): string {
  switch (status) {
    case "STCG":
      return "text-red-400";
    case "LTCG":
      return "text-emerald-400";
    case "3Y Locked":
      return "text-red-400";
    case "Redeemed":
      return "text-slate-400";
    default:
      return "text-slate-300";
  }
}
