"use client";

import dynamic from "next/dynamic";
import OverviewAmcExposurePanel from "./allocation/OverviewAmcExposurePanel";
import OverviewCapitalGainsCard from "./allocation/OverviewCapitalGainsCard";
import OverviewXirrBenchmarkCard from "./allocation/OverviewXirrBenchmarkCard";
import type { OverviewAllocationPanelsProps } from "@/types/overview";

const OverviewCategoryDonutPanel = dynamic(
  () => import("./allocation/OverviewCategoryDonutPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 w-full animate-pulse rounded-2xl bg-slate-900/60 border border-slate-800/80 p-6 flex items-center justify-center text-slate-500 text-sm">
        Loading category allocation...
      </div>
    ),
  }
);

export default function OverviewAllocationPanels({
  categoryAllocation,
  amcAllocation,
  totals,
  taxEstimate,
  metricDeltas,
}: OverviewAllocationPanelsProps) {
  const totalCurrentValue = totals.currentValue || 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Category Donut */}
      <OverviewCategoryDonutPanel
        categoryAllocation={categoryAllocation}
        totalCurrentValue={totalCurrentValue}
      />

      {/* AMC Bars */}
      <OverviewAmcExposurePanel
        amcAllocation={amcAllocation}
        totalCurrentValue={totalCurrentValue}
      />

      {/* Tax + XIRR Comparison */}
      <div className="flex flex-col gap-4">
        {/* Capital Gains */}
        <OverviewCapitalGainsCard taxEstimate={taxEstimate} />

        {/* XIRR Comparison */}
        <OverviewXirrBenchmarkCard
          portfolioXirr={totals.portfolioXirr}
          benchmarkXirr={totals.benchmarkXirr}
          alpha={totals.alpha}
          metricDeltas={metricDeltas}
        />
      </div>
    </div>
  );
}
