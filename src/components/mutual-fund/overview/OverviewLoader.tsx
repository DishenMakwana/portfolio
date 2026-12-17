import { Upload } from "lucide-react";
import HeaderClient from "@/components/shared/HeaderClient";
import OverviewTab from "@/components/mutual-fund/overview/OverviewTab";
import { getDashboardDataAction } from "@/actions/portfolio";
import { getReports, getSchemes } from "@/lib/portfolioService";
import type { PageProps } from "@/types/overview";

export default async function OverviewLoader({ searchParams }: PageProps) {
  const reportsListPromise = getReports();
  const schemesPromise = getSchemes();
  const dataPromise = Promise.all([reportsListPromise, searchParams]).then(
    ([reps, params]) => {
      const reportId = params.reportId
        ? parseInt(params.reportId, 10)
        : undefined;
      return getDashboardDataAction(reportId, reps);
    }
  );

  const [reportsList, allSchemes, data] = await Promise.all([
    reportsListPromise,
    schemesPromise,
    dataPromise,
  ]);
  const unmappedCount = allSchemes.filter((s) => !s.schemeCodeApi).length;

  return (
    <>
      <HeaderClient
        title="Family Portfolio - Overview"
        iconName="layout-dashboard"
        reportsList={reportsList}
        selectedReport={data.selectedReport}
        unmappedCount={unmappedCount}
      />
      <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30 selection:text-teal-200">
        {data.reportsList.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-16 text-center max-w-xl mx-auto shadow-xl mt-12">
            <Upload className="mx-auto text-teal-500 w-16 h-16 mb-4 opacity-75" />
            <h2 className="text-2xl font-bold text-slate-100 mb-2">
              No valuation snapshots uploaded
            </h2>
            <p className="text-slate-400 mb-6">
              Upload your Consolidated Portfolio Valuation Excel file to
              bootstrap the dashboard analytics, CAGR, XIRR, and Alpha
              comparisons.
            </p>
          </div>
        ) : (
          <OverviewTab
            totals={data.totals}
            metricDeltas={data.metricDeltas}
            timelineData={data.timelineData}
            categoryAllocation={data.categoryAllocation}
            amcAllocation={data.amcAllocation}
            capAllocation={data.capAllocation}
            memberSummaries={data.memberSummaries}
            holdings={data.holdings}
            athData={data.athData}
          />
        )}
      </main>
    </>
  );
}
