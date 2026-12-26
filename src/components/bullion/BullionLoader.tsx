import { Coins } from "lucide-react";
import { getSchemes, getReports } from "@/lib/portfolioService";
import { getBullionData } from "@/lib/bullionService";
import HeaderClient from "@/components/shared/HeaderClient";
import EmptyStateCard from "@/components/shared/EmptyStateCard";
import BullionClient from "@/components/bullion/BullionClient";

export default async function BullionLoader() {
  const [allSchemes, reportsList, bullion] = await Promise.all([
    getSchemes(),
    getReports(),
    getBullionData(),
  ]);

  const unmappedCount = allSchemes.filter((s) => !s.schemeCodeApi).length;
  const selectedReport = reportsList[0] || null;

  if (!bullion.success || !bullion.data) {
    return (
      <>
        <HeaderClient
          title="Family Portfolio - Gold & Silver"
          iconName="coins"
          reportsList={reportsList}
          selectedReport={selectedReport}
          unmappedCount={unmappedCount}
        />
        <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30">
          <EmptyStateCard
            icon={<Coins className="text-teal-500 w-16 h-16 opacity-75" />}
            title="No bullion rate data available"
            description="Unable to load live or cached Gold & Silver rates right now. Refresh later once price feeds are available."
          />
        </main>
      </>
    );
  }

  return (
    <>
      <HeaderClient
        title="Family Portfolio - Gold & Silver"
        iconName="coins"
        reportsList={reportsList}
        selectedReport={selectedReport}
        unmappedCount={unmappedCount}
      />
      <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30">
        <BullionClient
          initialRates={bullion.data.rates}
          initialChartData={bullion.data.chartData}
        />
      </main>
    </>
  );
}
