import {
  getValuationData,
  getReports,
  getSchemes,
} from "@/lib/portfolioService";
import HeaderClient from "@/components/shared/HeaderClient";
import ValuationClient from "@/components/mutual-fund/valuation/ValuationClient";
import type { ValuationPageProps } from "@/types/valuation";

export default async function ValuationLoader({
  searchParams,
}: ValuationPageProps) {
  const reportsListPromise = getReports();
  const schemesPromise = getSchemes();
  const valuationPromise = Promise.all([reportsListPromise, searchParams]).then(
    ([reps, params]) => {
      const targetReportId = params.reportId
        ? parseInt(params.reportId, 10)
        : undefined;
      return getValuationData(targetReportId, reps);
    }
  );

  const [reportsList, allSchemes, valuationData, params] = await Promise.all([
    reportsListPromise,
    schemesPromise,
    valuationPromise,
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
        title="Family Portfolio - Portfolio Valuation"
        iconName="file-spreadsheet"
        reportsList={reportsList}
        selectedReport={selectedReport}
        unmappedCount={unmappedCount}
      />
      <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30">
        <ValuationClient data={valuationData} />
      </main>
    </>
  );
}
