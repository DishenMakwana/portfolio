import { getSchemesWithFolioStats, getReports } from "@/lib/portfolioService";
import MappingTab from "@/components/mutual-fund/mapping/MappingTab";
import HeaderClient from "@/components/shared/HeaderClient";

export default async function MappingLoader() {
  const [allSchemes, reportsList] = await Promise.all([
    getSchemesWithFolioStats(),
    getReports(),
  ]);
  const unmappedCount = allSchemes.filter((s) => !s.schemeCodeApi).length;
  const selectedReport = reportsList.length > 0 ? reportsList[0] : null;

  return (
    <>
      <HeaderClient
        title="Family Portfolio - Fund Mapping"
        iconName="git-merge"
        reportsList={reportsList}
        selectedReport={selectedReport}
        unmappedCount={unmappedCount}
      />
      <main className="flex-1 flex flex-col overflow-auto p-6 selection:bg-teal-500/30 selection:text-teal-200">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-100">Fund Mapping</h1>
          <p className="text-sm text-slate-400 mt-1">
            Map scheme names to API codes for accurate Alpha and benchmark
            calculations
          </p>
        </div>
        <MappingTab allSchemes={allSchemes} />
      </main>
    </>
  );
}
