import HeaderClient from "@/components/shared/HeaderClient";
import IpoDashboardClient from "@/components/ipo/IpoDashboardClient";
import { getIpoDashboardData } from "@/lib/ipoService";

export default async function IpoLoader() {
  const ipoData = await getIpoDashboardData();

  return (
    <>
      <HeaderClient
        title="Allotted IPOs Portfolio"
        iconName="rocket"
        badge={
          <span className="text-[11px] font-semibold text-teal-400 bg-teal-500/10 border border-teal-500/20 px-2 py-0.5 rounded-md">
            {ipoData.records.length} Liquidated IPOs
          </span>
        }
      />
      <main className="flex-1 flex flex-col overflow-auto p-4 sm:p-6 selection:bg-teal-500/30 selection:text-teal-200">
        <IpoDashboardClient initialData={ipoData} />
      </main>
    </>
  );
}
