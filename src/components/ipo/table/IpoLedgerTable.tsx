"use client";

import { Rocket } from "lucide-react";
import IpoLedgerTableRow from "./IpoLedgerTableRow";
import { formatIpoCurrency, formatIpoRoi } from "@/helpers/ipo";
import TableSortIcon from "@/components/shared/TableSortIcon";
import type { IpoLedgerTableProps } from "@/types/ipo";

export default function IpoLedgerTable({
  records,
  filter,
  onSortChange,
  onEdit,
  onDelete,
}: IpoLedgerTableProps) {
  const currentSort = filter?.sortBy || "profit";
  const currentOrder = filter?.sortOrder || "desc";
  if (records.length === 0) {
    return (
      <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-12 text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <Rocket size={20} />
        </div>
        <h3 className="text-sm font-semibold text-slate-200 mb-1">
          No IPO records found
        </h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">
          No allotted IPOs match your active filters. Try adjusting search or
          broker filter.
        </p>
      </div>
    );
  }

  // Calculate totals
  const totalInvested = records.reduce((s, r) => s + r.totalInvested, 0);
  const totalGross = records.reduce((s, r) => s + r.grossSellAmount, 0);
  const totalCharges = records.reduce((s, r) => s + r.brokerCharges, 0);
  const totalCredit = records.reduce((s, r) => s + r.netBankCredit, 0);
  const totalProfit = records.reduce((s, r) => s + r.netProfit, 0);
  const totalStcgTax =
    totalProfit > 0 ? Math.round(totalProfit * 0.2 * 100) / 100 : 0;
  const totalInHand = Math.round((totalProfit - totalStcgTax) * 100) / 100;
  const totalRoi = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;

  return (
    <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-950/80 border-b border-slate-800 text-[11px] text-slate-400 uppercase tracking-wider">
              <th className="py-2.5 px-1.5 w-7" />
              <th className="py-2.5 px-2 font-semibold">
                <button
                  type="button"
                  onClick={() => onSortChange("name")}
                  className="flex items-center gap-1 hover:text-slate-200 transition cursor-pointer"
                >
                  <span>Company</span>
                  <TableSortIcon
                    isActive={currentSort === "name"}
                    sortOrder={currentOrder}
                  />
                </button>
              </th>
              <th className="py-2.5 px-2 font-semibold">Account / Broker</th>
              <th className="py-2.5 px-2 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => onSortChange("invested")}
                  className="flex items-center gap-1 ml-auto hover:text-slate-200 transition cursor-pointer"
                >
                  <span>Allotment (Cut)</span>
                  <TableSortIcon
                    isActive={currentSort === "invested"}
                    sortOrder={currentOrder}
                  />
                </button>
              </th>
              <th className="py-2.5 px-2 font-semibold text-right">
                Sale Details
              </th>
              <th className="py-2.5 px-2 font-semibold text-right">
                Gross Sale
              </th>
              <th className="py-2.5 px-2 font-semibold text-right">
                Bank Credit
              </th>
              <th className="py-2.5 px-2 font-semibold text-right">
                <button
                  type="button"
                  onClick={() => onSortChange("profit")}
                  className="flex items-center gap-1 ml-auto hover:text-slate-200 transition cursor-pointer"
                >
                  <span>Net Profit (ROI)</span>
                  <TableSortIcon
                    isActive={currentSort === "profit"}
                    sortOrder={currentOrder}
                  />
                </button>
              </th>
              <th className="py-2.5 px-2 font-semibold text-right text-amber-400">
                Est. Tax (20%)
              </th>
              <th className="py-2.5 px-2 font-semibold text-right text-emerald-400">
                In-Hand Profit
              </th>
              <th className="py-2.5 px-2 font-semibold text-right w-14">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {records.map((record) => (
              <IpoLedgerTableRow
                key={record.id}
                record={record}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-950 font-semibold text-xs border-t-2 border-slate-700">
              <td className="py-2.5 px-1.5" />
              <td className="py-2.5 px-2 text-slate-100" colSpan={2}>
                Total ({records.length} IPOs)
              </td>
              <td className="py-2.5 px-2 text-right text-slate-200 font-mono">
                {formatIpoCurrency(totalInvested)}
              </td>
              <td className="py-2.5 px-2 text-right text-slate-500">—</td>
              <td className="py-2.5 px-2 text-right text-slate-300 font-mono">
                {formatIpoCurrency(totalGross)}
              </td>
              <td className="py-2.5 px-2 text-right text-teal-400 font-mono">
                <div>{formatIpoCurrency(totalCredit)}</div>
                <div className="text-[10px] text-rose-400 font-medium">
                  -{formatIpoCurrency(totalCharges)} fee
                </div>
              </td>
              <td className="py-2.5 px-2 text-right text-emerald-400 font-bold font-mono">
                <div>+{formatIpoCurrency(totalProfit)}</div>
                <div className="mt-0.5">
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {formatIpoRoi(totalRoi)}
                  </span>
                </div>
              </td>
              <td className="py-2.5 px-2 text-right text-amber-400 font-semibold font-mono">
                -{formatIpoCurrency(totalStcgTax)}
              </td>
              <td className="py-2.5 px-2 text-right text-emerald-400 font-bold font-mono">
                +{formatIpoCurrency(totalInHand)}
              </td>
              <td className="py-2.5 px-2" />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
