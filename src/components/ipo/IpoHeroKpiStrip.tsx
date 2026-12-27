"use client";

import { Shield, IndianRupee, TrendingUp, Receipt, Scale } from "lucide-react";
import { formatIpoCurrency, formatIpoRoi } from "@/helpers/ipo";
import type { IpoHeroKpiStripProps } from "@/types/ipo";

export default function IpoHeroKpiStrip({ kpis }: IpoHeroKpiStripProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-6">
      {/* 1. Total Invested */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 shadow-sm hover:border-slate-700/60 transition relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl group-hover:bg-indigo-500/10 transition" />
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Total Invested
          </span>
          <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Shield size={16} />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">
          {formatIpoCurrency(kpis.totalInvested)}
        </div>
        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
          <span>Bank Payment Cut</span>
          <span className="text-slate-600">•</span>
          <span className="text-indigo-400 font-medium">
            {kpis.totalAllotments} Allotments
          </span>
        </div>
      </div>

      {/* 2. Net Bank Credit */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 shadow-sm hover:border-slate-700/60 transition relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-teal-500/5 rounded-full blur-xl group-hover:bg-teal-500/10 transition" />
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Bank Credit Payout
          </span>
          <div className="p-1.5 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <IndianRupee size={16} />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-bold text-teal-400 tracking-tight">
          {formatIpoCurrency(kpis.totalNetBankCredit)}
        </div>
        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
          <span>Gross: {formatIpoCurrency(kpis.totalGrossSell)}</span>
        </div>
      </div>

      {/* 3. Net Realized Profit */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 shadow-sm hover:border-slate-700/60 transition relative overflow-hidden group col-span-2 sm:col-span-1">
        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl group-hover:bg-emerald-500/15 transition" />
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Realized Net Profit
          </span>
          <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <TrendingUp size={16} />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-bold text-emerald-400 tracking-tight flex items-baseline gap-2">
          <span>{formatIpoCurrency(kpis.totalNetProfit)}</span>
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
            {formatIpoRoi(kpis.overallRoiPct)} ROI
          </span>
          <span className="text-[11px] text-slate-400">Net after charges</span>
        </div>
      </div>

      {/* 4. Broker Charges */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 shadow-sm hover:border-slate-700/60 transition relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-xl group-hover:bg-rose-500/10 transition" />
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Total Charges
          </span>
          <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <Receipt size={16} />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-bold text-rose-400 tracking-tight">
          -{formatIpoCurrency(kpis.totalBrokerCharges)}
        </div>
        <div className="text-[11px] text-slate-400 mt-1">
          STT, DP, GST & Brokerage
        </div>
      </div>

      {/* 5. Estimated STCG Tax (20% Sec 111A) */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 shadow-sm hover:border-slate-700/60 transition relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl group-hover:bg-amber-500/10 transition" />
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Est. STCG Tax (20%)
          </span>
          <div
            className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20"
            title="Section 111A: 20% on Short-Term Capital Gains + 4% Health & Education Cess"
          >
            <Scale size={16} />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-bold text-amber-400 tracking-tight">
          {formatIpoCurrency(kpis.estimatedStcgTax)}
        </div>
        <div className="text-[11px] text-slate-400 mt-1 flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-400 font-semibold">
              In-Hand {formatIpoCurrency(kpis.netInHandProfit)}
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-emerald-300 font-medium">
              +{kpis.postTaxRoiPct.toFixed(2)}% ROI
            </span>
          </div>
          <div className="text-[10px] text-slate-400">
            Base: {formatIpoCurrency(kpis.estimatedStcgTax)} + 4% Cess:{" "}
            {formatIpoCurrency(kpis.stcgCess)} (
            {formatIpoCurrency(kpis.totalTaxWithCess)} total)
          </div>
        </div>
      </div>
    </div>
  );
}
