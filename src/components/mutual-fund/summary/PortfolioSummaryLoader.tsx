import { getPortfolioSummaryData } from "@/lib/portfolioSummaryService";
import { getReports, getSchemes } from "@/lib/portfolioService";
import HeaderClient from "@/components/shared/HeaderClient";
import PortfolioSummaryClient from "@/components/mutual-fund/summary/PortfolioSummaryClient";
import type { SummaryPageProps } from "@/types/summary";

export default async function PortfolioSummaryLoader({
  searchParams,
}: SummaryPageProps) {
  const reportsListPromise = getReports();
  const schemesPromise = getSchemes();
  const summaryPromise = Promise.all([reportsListPromise, searchParams]).then(
    ([reps, params]) => {
      const targetReportId = params.reportId
        ? parseInt(params.reportId, 10)
        : undefined;
      return getPortfolioSummaryData(targetReportId, reps);
    }
  );

  const [reportsList, allSchemes, summaryData, params] = await Promise.all([
    reportsListPromise,
    schemesPromise,
    summaryPromise,
    searchParams,
  ]);

  const targetReportId = params.reportId
    ? parseInt(params.reportId, 10)
    : undefined;
  const selectedReportId = targetReportId || reportsList[0]?.id;
  const unmappedCount = allSchemes.filter((s) => !s.schemeCodeApi).length;
  const selectedReport =
    reportsList.find((r) => r.id === selectedReportId) ||
    reportsList[0] ||
    null;

  return (
    <>
      <HeaderClient
        title="Family Portfolio - Portfolio Summary"
        iconName="file-text"
        reportsList={reportsList}
        selectedReport={selectedReport}
        unmappedCount={unmappedCount}
      />
      <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30">
        <PortfolioSummaryClient data={summaryData} />
      </main>
    </>
  );
}
