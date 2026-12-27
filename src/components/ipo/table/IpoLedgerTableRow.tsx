"use client";

import { useState, memo } from "react";
import { ChevronDown, ChevronUp, Edit2, Trash2, Layers } from "lucide-react";
import {
  formatIpoCurrency,
  formatIpoRoi,
  getBrokerBadgeTheme,
  getMemberBadgeTheme,
  calculateIpoStcgTax,
} from "@/helpers/ipo";
import type { IpoLedgerTableRowProps } from "@/types/ipo";

function IpoLedgerTableRow({
  record,
  onEdit,
  onDelete,
}: IpoLedgerTableRowProps) {
  const [expanded, setExpanded] = useState(false);

  const brokerTheme = getBrokerBadgeTheme(record.broker);
  const memberTheme = getMemberBadgeTheme(record.memberName);
  const isProfitable = record.netProfit >= 0;

  return (
    <>
      <tr className="border-b border-slate-800/60 hover:bg-slate-800/30 transition text-xs">
        {/* Expand toggle */}
        <td className="py-2.5 px-1.5 w-7 text-center">
          {record.trades.length > 0 ? (
            <button
              onClick={() => setExpanded((prev) => !prev)}
              className="p-1 rounded text-slate-400 hover:text-slate-200 transition"
              title={expanded ? "Hide Trn" : "View Trn"}
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          ) : (
            <span className="w-3.5 inline-block" />
          )}
        </td>

        {/* Company / IPO Name */}
        <td className="py-2.5 px-2 font-semibold text-slate-100 whitespace-nowrap">
          <div className="flex items-center gap-1">
            <span>{record.ipoName}</span>
            <span className="text-[10px] text-slate-400 font-normal">IPO</span>
          </div>
          {record.allotmentDate && (
            <span className="text-[10px] text-slate-400 block font-normal">
              {record.allotmentDate}
            </span>
          )}
        </td>

        {/* Account / Broker & Member */}
        <td className="py-2.5 px-2 whitespace-nowrap">
          <div className="flex items-center gap-1">
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${brokerTheme.bg} ${brokerTheme.text} ${brokerTheme.border}`}
            >
              {record.broker}
            </span>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${memberTheme.bg} ${memberTheme.text} ${memberTheme.border}`}
              title={record.memberName}
            >
              {memberTheme.label}
            </span>
          </div>
        </td>

        {/* Allotment: Price & Qty */}
        <td className="py-2.5 px-2 text-right whitespace-nowrap">
          <div className="font-medium text-slate-200 text-xs">
            {record.allottedQty} @ {formatIpoCurrency(record.issuePrice)}
          </div>
          <div className="text-[10px] text-slate-400">
            Cut: {formatIpoCurrency(record.totalInvested)}
          </div>
        </td>

        {/* Sale: Avg Price & Qty */}
        <td className="py-2.5 px-2 text-right whitespace-nowrap">
          <div className="font-semibold text-teal-300 text-xs">
            {formatIpoCurrency(record.avgSellPrice)}
          </div>
          <div className="text-[10px] text-slate-400">
            Sold {record.totalSoldQty} ({record.trades.length}{" "}
            {record.trades.length === 1 ? "Trn" : "Trns"})
          </div>
        </td>

        {/* Gross Sale */}
        <td className="py-2.5 px-2 text-right font-medium text-slate-300 whitespace-nowrap text-xs">
          {formatIpoCurrency(record.grossSellAmount)}
        </td>

        {/* Net Bank Credit & Charges */}
        <td className="py-2.5 px-2 text-right whitespace-nowrap">
          <div className="font-semibold text-teal-400 text-xs">
            {formatIpoCurrency(record.netBankCredit)}
          </div>
          <div className="text-[10px] text-rose-400 font-medium">
            -{formatIpoCurrency(record.brokerCharges)} fee
          </div>
        </td>

        {/* Net Realized Profit & ROI % */}
        <td className="py-2.5 px-2 text-right whitespace-nowrap">
          <div
            className={`font-bold text-xs ${
              isProfitable ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {isProfitable ? "+" : ""}
            {formatIpoCurrency(record.netProfit)}
          </div>
          <div className="mt-0.5">
            <span
              className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                isProfitable
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-rose-500/10 text-rose-400 border-rose-500/20"
              }`}
            >
              {formatIpoRoi(record.returnPct)}
            </span>
          </div>
        </td>

        {/* Est. STCG (20%) */}
        <td className="py-2.5 px-2 text-right font-medium whitespace-nowrap text-amber-400 font-mono text-xs">
          {isProfitable
            ? `-${formatIpoCurrency(calculateIpoStcgTax(record.netProfit).baseTax)}`
            : "₹0.00"}
        </td>

        {/* In-Hand Profit */}
        <td className="py-2.5 px-2 text-right font-semibold whitespace-nowrap text-emerald-400 font-mono text-xs">
          {isProfitable
            ? `+${formatIpoCurrency(calculateIpoStcgTax(record.netProfit).inHandProfit)}`
            : formatIpoCurrency(record.netProfit)}
        </td>

        {/* Actions */}
        <td className="py-2.5 px-2 text-right whitespace-nowrap w-14">
          <div className="flex items-center justify-end gap-1">
            <button
              onClick={() => onEdit(record)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
              title="Edit"
            >
              <Edit2 size={13} />
            </button>
            <button
              onClick={() => onDelete(record.id)}
              className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
              title="Delete"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </td>
      </tr>

      {/* Expanded Multi-Trn Details Drawer */}
      {expanded && record.trades.length > 0 && (
        <tr className="bg-slate-950/60 border-b border-slate-800/80">
          <td colSpan={11} className="p-3 pl-11">
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 max-w-2xl">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Layers size={13} className="text-teal-400" />
                <span>
                  Sell Executions Breakdown ({record.trades.length} Trn)
                </span>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[10px] text-slate-400 uppercase border-b border-slate-800 pb-1">
                    <th className="text-left font-medium pb-1.5">Trn #</th>
                    <th className="text-right font-medium pb-1.5">Quantity</th>
                    <th className="text-right font-medium pb-1.5">
                      Execution Price
                    </th>
                    <th className="text-right font-medium pb-1.5">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {record.trades.map((t, idx) => (
                    <tr key={t.id || idx} className="text-slate-300">
                      <td className="py-1 text-slate-400">Trn #{idx + 1}</td>
                      <td className="py-1 text-right font-mono text-slate-200">
                        {t.sellQty} shares
                      </td>
                      <td className="py-1 text-right font-mono text-slate-200">
                        {formatIpoCurrency(t.sellPrice)}
                      </td>
                      <td className="py-1 text-right font-semibold text-teal-300">
                        {formatIpoCurrency(t.sellAmount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold text-slate-100 border-t border-slate-700">
                    <td className="pt-2">Total Gross Sale</td>
                    <td className="pt-2 text-right font-mono">
                      {record.totalSoldQty} shares
                    </td>
                    <td className="pt-2 text-right font-mono text-teal-300">
                      Avg {formatIpoCurrency(record.avgSellPrice)}
                    </td>
                    <td className="pt-2 text-right text-teal-400">
                      {formatIpoCurrency(record.grossSellAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default memo(IpoLedgerTableRow);
