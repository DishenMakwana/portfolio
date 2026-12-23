"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/types/portfolio";
import type { StockFundamentalsData } from "@/types/stock-fundamentals";
import { scrapeAndSaveStockFundamentals } from "@/lib/stockFundamentalsService";

export async function refreshStockFundamentalsAction(
  symbol: string
): Promise<ActionResult<StockFundamentalsData | null>> {
  if (!symbol) {
    return { success: false, error: "Symbol is required" };
  }

  try {
    const data = await scrapeAndSaveStockFundamentals(symbol);
    if (!data) {
      return { success: false, error: "Failed to scrape stock fundamentals." };
    }
    revalidatePath("/fund/[id]", "page");
    revalidatePath("/watchlist/[id]", "page");
    revalidatePath("/watchlist", "page");
    return { success: true, data };
  } catch (error) {
    console.error("[refreshStockFundamentalsAction] Error:", error);
    return { success: false, error: (error as Error).message };
  }
}
