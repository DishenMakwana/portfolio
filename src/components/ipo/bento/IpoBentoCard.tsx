"use client";

import { useState } from "react";
import {
  Rocket,
  MoreVertical,
  Edit2,
  Trash2,
  Receipt,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  formatIpoCurrency,
  formatIpoRoi,
  getBrokerBadgeTheme,
  getMemberBadgeTheme,
  calculateIpoStcgTax,
} from "@/helpers/ipo";
import type { IpoBentoCardProps } from "@/types/ipo";

export default function IpoBentoCard({
  record,
  onEdit,
  onDelete,
}: IpoBentoCardProps) {
  const [showTrades, setShowTrades] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const brokerTheme = getBrokerBadgeTheme(record.broker);
  const memberTheme = getMemberBadgeTheme(record.memberName);

  const isProfitable = record.netProfit >= 0;

  return (
    <div className="bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 rounded-xl p-5 shadow-sm transition flex flex-col justify-between relative overflow-hidden group">
      {/* Glow highlight */}
      <div
        className={`absolute top-0 right-0 w-32 h-32 rounded-full blur-2xl pointer-events-none transition ${
          isProfitable
            ? "bg-emerald-500/5 group-hover:bg-emerald-500/10"
            : "bg-rose-500/5"
        }`}
      />

      <div>
        {/* Top Row: Account & Action */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Broker Badge */}
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${brokerTheme.bg} ${brokerTheme.text} ${brokerTheme.border}`}
            >
              {record.broker}
            </span>
            {/* Member Badge */}
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${memberTheme.bg} ${memberTheme.text} ${memberTheme.border}`}
              title={record.memberName}
            >
              {memberTheme.label}
            </span>
            {/* Status Badge */}
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700/60">
              {record.status}
            </span>
          </div>

          {/* Action Menu */}
          <div className="relative">
            <button
              onClick={() => setShowMenu((prev) => !prev)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition"
              title="Actions"
            >
              <MoreVertical size={14} />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-7 w-28 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-20 py-1 text-xs">
                <button
                  onClick={() => {
                    setShowMenu(false);
                    onEdit(record);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition"
                >
                  <Edit2 size={12} />
                  <span>Edit</span>
                </button>
                <button
                  onClick={() => {
                    setShowMenu(false);
                    onDelete(record.id);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-rose-400 hover:bg-rose-500/10 transition"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* IPO Title & Symbol */}
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Rocket size={16} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100 tracking-tight flex items-center gap-1.5">
              <span>{record.ipoName}</span>
              <span className="text-xs font-normal text-slate-400">IPO</span>
            </h3>
            {record.allotmentDate && (
              <p className="text-[11px] text-slate-400">
                Allotted on {record.allotmentDate}
              </p>
            )}
          </div>
        </div>

        {/* Hero Return & Net Profit Metric */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 mb-4">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Realized Net Profit
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded border ${
                isProfitable
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-rose-500/10 text-rose-400 border-rose-500/20"
              }`}
            >
              {formatIpoRoi(record.returnPct)} ROI
            </span>
          </div>

          <div
            className={`text-2xl font-bold tracking-tight ${
              isProfitable ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {isProfitable ? "+" : ""}
            {formatIpoCurrency(record.netProfit)}
          </div>

          {/* STCG Tax & In-Hand Profit Calculation */}
          {isProfitable && (
            <div className="mt-2 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                Est. STCG (20%):{" "}
                <span className="text-amber-400 font-medium font-mono">
                  -
                  {formatIpoCurrency(
                    calculateIpoStcgTax(record.netProfit).baseTax
                  )}
                </span>
              </span>
              <span className="text-slate-400">
                In-Hand:{" "}
                <span className="text-emerald-400 font-semibold font-mono">
                  {formatIpoCurrency(
                    calculateIpoStcgTax(record.netProfit).inHandProfit
                  )}
                </span>
              </span>
            </div>
          )}

          <div className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-2">
            <span>Invested: {formatIpoCurrency(record.totalInvested)}</span>
            <span className="text-slate-600">→</span>
            <span>Bank Payout: {formatIpoCurrency(record.netBankCredit)}</span>
          </div>
        </div>

        {/* Allotment & Liquidation Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs mb-3.5">
          <div className="bg-slate-900/40 border border-slate-800/60 rounded-lg p-2.5">
            <span className="text-[11px] text-slate-400 block mb-0.5">
              Allotment Cut
            </span>
            <div className="font-semibold text-slate-200">
              {record.allottedQty} shares @{" "}
              {formatIpoCurrency(record.issuePrice)}
            </div>
            <span className="text-[10px] text-slate-400">
              Total {formatIpoCurrency(record.totalInvested)}
            </span>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/60 rounded-lg p-2.5">
            <span className="text-[11px] text-slate-400 block mb-0.5">
              Avg Sell Price
            </span>
            <div className="font-semibold text-teal-300">
              {formatIpoCurrency(record.avgSellPrice)}
            </div>
            <span className="text-[10px] text-slate-400">
              Sold {record.totalSoldQty} shares
            </span>
          </div>
        </div>

        {/* Multi-Trn Sell Executions Expandable Section */}
        {record.trades.length > 0 && (
          <div className="mb-3.5">
            <button
              onClick={() => setShowTrades((prev) => !prev)}
              className="w-full flex items-center justify-between text-[11px] font-medium text-slate-400 hover:text-slate-200 py-1 transition"
            >
              <span className="flex items-center gap-1.5">
                <Layers size={12} className="text-teal-400" />
                <span>
                  Sell Executions ({record.trades.length}{" "}
                  {record.trades.length === 1 ? "Trn" : "Trns"})
                </span>
              </span>
              {showTrades ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {showTrades && (
              <div className="mt-1.5 space-y-1 bg-slate-950/80 border border-slate-800/80 rounded-lg p-2 text-[11px]">
                {record.trades.map((t, idx) => (
                  <div
                    key={t.id || idx}
                    className="flex items-center justify-between text-slate-300 py-0.5 border-b border-slate-800/40 last:border-0"
                  >
                    <span className="text-slate-400 font-mono">
                      #{idx + 1} {t.sellQty} shares @{" "}
                      {formatIpoCurrency(t.sellPrice)}
                    </span>
                    <span className="font-medium text-slate-200">
                      {formatIpoCurrency(t.sellAmount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Financial Reconciliation Receipt Strip */}
      <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <Receipt size={12} className="text-slate-400" />
          <span>Gross: {formatIpoCurrency(record.grossSellAmount)}</span>
        </div>
        <div className="text-rose-400 font-medium">
          Charges: -{formatIpoCurrency(record.brokerCharges)}
        </div>
        <div className="text-teal-300 font-medium">
          Credited: {formatIpoCurrency(record.netBankCredit)}
        </div>
      </div>
    </div>
  );
}
