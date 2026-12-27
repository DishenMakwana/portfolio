"use client";

import { useState, useEffect, useMemo } from "react";
import { X, Plus, Trash2, ChevronDown, Loader2, Rocket } from "lucide-react";
import { createIpoTradeApi, updateIpoRecordApi } from "@/service/ipoService";
import { formatIpoCurrency } from "@/helpers/ipo";
import { toast } from "react-hot-toast";
import type {
  IpoManualEntryModalProps,
  CreateIpoTradeInput,
} from "@/types/ipo";

const DEFAULT_BROKERS = ["MSFL", "Zerodha", "Groww", "AngelOne", "Upstox"];

export default function IpoManualEntryModal({
  isOpen,
  onClose,
  onSuccess,
  editRecord,
  brokersList = DEFAULT_BROKERS,
  membersList = [],
}: IpoManualEntryModalProps) {
  const effectiveBrokers = useMemo(
    () =>
      Array.from(
        new Set([
          ...brokersList,
          ...(editRecord?.broker ? [editRecord.broker] : []),
        ])
      ),
    [brokersList, editRecord]
  );

  const effectiveMembers = useMemo(
    () =>
      Array.from(
        new Set([
          ...membersList,
          ...(editRecord?.memberName ? [editRecord.memberName] : []),
        ])
      ),
    [membersList, editRecord]
  );

  const [broker, setBroker] = useState<string>(
    editRecord?.broker || effectiveBrokers[0] || "Zerodha"
  );
  const [memberName, setMemberName] = useState<string>(
    editRecord?.memberName || effectiveMembers[0] || ""
  );
  const [customMember, setCustomMember] = useState<string>("");
  const [isAddingNewMember, setIsAddingNewMember] = useState(false);

  const [ipoName, setIpoName] = useState("");
  const [allotmentDate, setAllotmentDate] = useState("");
  const [issuePrice, setIssuePrice] = useState<number | "">("");
  const [allottedQty, setAllottedQty] = useState<number | "">("");
  const [netBankCredit, setNetBankCredit] = useState<number | "">("");
  const [notes, setNotes] = useState("");
  const [trades, setTrades] = useState<CreateIpoTradeInput[]>([
    { sellPrice: 0, sellQty: 0 },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (editRecord) {
      setBroker(editRecord.broker || effectiveBrokers[0] || "Zerodha");
      setMemberName(editRecord.memberName || effectiveMembers[0] || "");
      setIpoName(editRecord.ipoName || "");
      setAllotmentDate(editRecord.allotmentDate || "");
      setIssuePrice(editRecord.issuePrice || "");
      setAllottedQty(editRecord.allottedQty || "");
      const initialBankCredit =
        editRecord.netBankCredit && editRecord.netBankCredit > 0
          ? editRecord.netBankCredit
          : editRecord.grossSellAmount && editRecord.brokerCharges
            ? Math.max(0, editRecord.grossSellAmount - editRecord.brokerCharges)
            : "";
      setNetBankCredit(initialBankCredit);
      setNotes(editRecord.notes || "");
      if (editRecord.trades && editRecord.trades.length > 0) {
        setTrades(
          editRecord.trades.map((t) => ({
            sellPrice: t.sellPrice,
            sellQty: t.sellQty,
            sellAmount: t.sellAmount,
            tradeDate: t.tradeDate || undefined,
            notes: t.notes || undefined,
          }))
        );
      } else {
        setTrades([{ sellPrice: 0, sellQty: 0 }]);
      }
    } else {
      setBroker(effectiveBrokers[0] || "Zerodha");
      setMemberName(effectiveMembers[0] || "");
      setIpoName("");
      setAllotmentDate("");
      setIssuePrice("");
      setAllottedQty("");
      setNetBankCredit("");
      setNotes("");
      setTrades([{ sellPrice: 0, sellQty: 0 }]);
      setIsAddingNewMember(false);
      setCustomMember("");
    }
  }, [editRecord, isOpen, effectiveBrokers, effectiveMembers]);

  if (!isOpen) return null;

  const numIssuePrice = typeof issuePrice === "number" ? issuePrice : 0;
  const numAllottedQty = typeof allottedQty === "number" ? allottedQty : 0;
  const computedInvested =
    Math.round(numIssuePrice * numAllottedQty * 100) / 100;

  const computedGrossSell =
    Math.round(
      trades.reduce(
        (sum, t) => sum + (t.sellPrice || 0) * (t.sellQty || 0),
        0
      ) * 100
    ) / 100;

  const numBankCredit =
    typeof netBankCredit === "number" && netBankCredit > 0 ? netBankCredit : 0;

  const computedBrokerCharges =
    numBankCredit > 0 && computedGrossSell >= numBankCredit
      ? Math.round((computedGrossSell - numBankCredit) * 100) / 100
      : 0;

  const computedCredit = numBankCredit > 0 ? numBankCredit : computedGrossSell;

  const computedProfit =
    Math.round((computedCredit - computedInvested) * 100) / 100;
  const computedRoi =
    computedInvested > 0 ? (computedProfit / computedInvested) * 100 : 0;

  function handleAddTrade() {
    setTrades((prev) => [...prev, { sellPrice: 0, sellQty: 0 }]);
  }

  function handleRemoveTrade(idx: number) {
    if (trades.length <= 1) return;
    setTrades((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleTradeChange(
    idx: number,
    field: keyof CreateIpoTradeInput,
    value: unknown
  ) {
    setTrades((prev) =>
      prev.map((t, i) => {
        if (i !== idx) return t;
        const updated = { ...t, [field]: value };
        if (field === "sellPrice" || field === "sellQty") {
          const price = field === "sellPrice" ? Number(value) : t.sellPrice;
          const qty = field === "sellQty" ? Number(value) : t.sellQty;
          updated.sellAmount = Math.round(price * qty * 100) / 100;
        }
        return updated;
      })
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalMember = (isAddingNewMember ? customMember : memberName).trim();

    if (!finalMember) {
      toast.error("Please enter or select a member account.");
      return;
    }

    if (!ipoName.trim()) {
      toast.error("Please enter company / IPO name.");
      return;
    }
    if (numIssuePrice <= 0 || numAllottedQty <= 0) {
      toast.error("Please provide valid allotment price and quantity.");
      return;
    }

    const validTrades = trades.filter((t) => t.sellPrice > 0 && t.sellQty > 0);
    if (validTrades.length === 0) {
      toast.error("Please add at least one sell execution trade.");
      return;
    }

    try {
      setIsSubmitting(true);

      if (editRecord) {
        const res = await updateIpoRecordApi({
          id: editRecord.id,
          broker,
          memberName: finalMember,
          ipoName: ipoName.trim(),
          allotmentDate: allotmentDate || undefined,
          issuePrice: numIssuePrice,
          allottedQty: numAllottedQty,
          brokerCharges: computedBrokerCharges,
          netBankCredit: computedCredit,
          notes: notes || undefined,
          trades: validTrades,
        });
        if (res.success && res.data) {
          toast.success(res.data.message);
          onSuccess();
          onClose();
        } else {
          toast.error(res.error || "Failed to update IPO record");
        }
      } else {
        const res = await createIpoTradeApi({
          broker,
          memberName: finalMember,
          ipoName: ipoName.trim(),
          allotmentDate: allotmentDate || undefined,
          issuePrice: numIssuePrice,
          allottedQty: numAllottedQty,
          brokerCharges: computedBrokerCharges,
          netBankCredit: computedCredit,
          notes: notes || undefined,
          trades: validTrades,
        });
        if (res.success && res.data) {
          toast.success(res.data.message);
          onSuccess();
          onClose();
        } else {
          toast.error(res.error || "Failed to create IPO record");
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative my-8 max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Rocket className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100">
              {editRecord ? "Edit Allotted IPO" : "Add Allotted IPO"}
            </h3>
            <p className="text-xs text-slate-400">
              Record allotment payment cut, multi-Trn sales, and charges
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Account: Broker & Member */}
          <div className="grid grid-cols-2 gap-3">
            {/* Broker Dropdown */}
            <div>
              <label className="block text-slate-400 font-medium mb-1">
                Broker
              </label>
              <div className="relative">
                <select
                  value={broker}
                  onChange={(e) => setBroker(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 pr-8 text-xs font-medium text-slate-200 shadow-inner focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {effectiveBrokers.map((b) => (
                    <option
                      key={b}
                      value={b}
                      className="bg-slate-900 text-slate-200"
                    >
                      {b}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 h-4 w-4" />
              </div>
            </div>

            {/* Member Account Selector / Input */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-400 font-medium">
                  Member Account
                </label>
                <button
                  type="button"
                  onClick={() => setIsAddingNewMember((prev) => !prev)}
                  className="text-[10px] font-semibold text-teal-400 hover:text-teal-300"
                >
                  {isAddingNewMember ? "Select from list" : "+ Custom name"}
                </button>
              </div>

              {isAddingNewMember || effectiveMembers.length === 0 ? (
                <input
                  type="text"
                  placeholder="Enter member name"
                  value={customMember}
                  onChange={(e) => setCustomMember(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-200 placeholder-slate-600 focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              ) : (
                <div className="relative">
                  <select
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 pr-8 text-xs font-medium text-slate-200 shadow-inner focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  >
                    {effectiveMembers.map((m) => (
                      <option
                        key={m}
                        value={m}
                        className="bg-slate-900 text-slate-200"
                      >
                        {m}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 h-4 w-4" />
                </div>
              )}
            </div>
          </div>

          {/* IPO Name & Allotment Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 font-medium mb-1">
                IPO Company Name
              </label>
              <input
                type="text"
                placeholder="e.g. TEMPSON, SYMBIOTECH"
                value={ipoName}
                onChange={(e) => setIpoName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-200 placeholder-slate-600 focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-slate-400 font-medium mb-1">
                Allotment Date
              </label>
              <input
                type="date"
                value={allotmentDate}
                onChange={(e) => setAllotmentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-200 focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          {/* Allotment: Price & Quantity */}
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 space-y-2">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              1. Bank Payment Cut (Allotment)
            </span>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 text-[11px] mb-1">
                  Issue Price (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="300"
                  value={issuePrice}
                  onChange={(e) =>
                    setIssuePrice(
                      e.target.value === "" ? "" : parseFloat(e.target.value)
                    )
                  }
                  required
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1">
                  Allotted Quantity
                </label>
                <input
                  type="number"
                  placeholder="50"
                  value={allottedQty}
                  onChange={(e) =>
                    setAllottedQty(
                      e.target.value === "" ? "" : parseInt(e.target.value, 10)
                    )
                  }
                  required
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1">
                  Total Cut Amount
                </label>
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-200">
                  {formatIpoCurrency(computedInvested)}
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Trn Sell Executions */}
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                2. Sell Executions (Trn)
              </span>
              <button
                type="button"
                onClick={handleAddTrade}
                className="flex items-center gap-1 text-[11px] font-semibold text-teal-400 hover:text-teal-300"
              >
                <Plus className="h-3 w-3" />
                <span>Add Trn</span>
              </button>
            </div>

            <div className="space-y-2">
              {trades.map((trade, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className="w-16 text-slate-500 font-mono text-[11px]">
                    Trn #{idx + 1}
                  </div>
                  <input
                    type="number"
                    step="any"
                    placeholder="Sell Price"
                    value={trade.sellPrice || ""}
                    onChange={(e) =>
                      handleTradeChange(
                        idx,
                        "sellPrice",
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-200"
                  />
                  <input
                    type="number"
                    placeholder="Sell Qty"
                    value={trade.sellQty || ""}
                    onChange={(e) =>
                      handleTradeChange(
                        idx,
                        "sellQty",
                        parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-24 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-200"
                  />
                  <div className="w-28 text-right font-mono font-medium text-slate-300 text-[11px]">
                    {formatIpoCurrency(
                      (trade.sellPrice || 0) * (trade.sellQty || 0)
                    )}
                  </div>
                  {trades.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTrade(idx)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-between text-[11px] text-slate-300 font-medium">
              <span>Gross Sell Total:</span>
              <span className="font-semibold text-teal-300 font-mono">
                {formatIpoCurrency(computedGrossSell)}
              </span>
            </div>
          </div>

          {/* Bank Credit & Auto-Calculated Charges */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-400 font-medium text-xs">
                  Net Credit in Bank (₹)
                </label>
                <span className="text-[10px] text-teal-400 font-normal">
                  Actual Payout
                </span>
              </div>
              <input
                type="number"
                step="any"
                placeholder={
                  computedGrossSell > 0
                    ? `e.g. ${computedGrossSell}`
                    : "e.g. 19270.00"
                }
                value={netBankCredit}
                onChange={(e) =>
                  setNetBankCredit(
                    e.target.value === "" ? "" : parseFloat(e.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-xs font-mono text-teal-400 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-400 font-medium text-xs">
                  Broker Charges (₹)
                </label>
                <span className="text-[10px] bg-rose-500/10 border border-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded font-medium">
                  Auto-calculated
                </span>
              </div>
              <input
                type="text"
                readOnly
                value={
                  computedBrokerCharges > 0
                    ? `₹${computedBrokerCharges.toFixed(2)}`
                    : "₹0.00"
                }
                className="w-full rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-mono text-rose-400/90 cursor-not-allowed select-none focus:outline-none"
                title="Automatically calculated as Gross Sell Total minus Net Credit in Bank"
              />
            </div>
          </div>

          {/* Live Reconciliation Proof Box */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs">
            <div>
              <span className="text-[11px] text-slate-400 block">
                Calculated Net Profit
              </span>
              <span
                className={`text-base font-bold ${
                  computedProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {computedProfit >= 0 ? "+" : ""}
                {formatIpoCurrency(computedProfit)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-400 block">Return %</span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded border ${
                  computedProfit >= 0
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                }`}
              >
                {computedRoi > 0 ? "+" : ""}
                {computedRoi.toFixed(2)}% ROI
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition disabled:opacity-50 shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{editRecord ? "Update Record" : "Save IPO Record"}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
