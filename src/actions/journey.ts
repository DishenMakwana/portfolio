"use server";

import { getInvestmentJourneyData } from "@/lib/journeyService";
import type {
  InvestmentJourneyData,
  JourneyTimeframeFilter,
} from "@/types/journey";

export async function getInvestmentJourneyDataAction(
  filter: JourneyTimeframeFilter = "current_fy",
  customRange?: { start?: string; end?: string }
): Promise<{
  success: boolean;
  data: InvestmentJourneyData | null;
  error?: string;
}> {
  try {
    const data = await getInvestmentJourneyData(filter, customRange);
    return {
      success: true,
      data,
    };
  } catch (error) {
    console.error("[getInvestmentJourneyDataAction] Error:", error);
    return {
      success: false,
      data: null,
      error:
        error instanceof Error ? error.message : "Failed to fetch journey data",
    };
  }
}
