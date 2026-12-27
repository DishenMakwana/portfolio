"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, Check, X } from "lucide-react";
import type { SortOrder } from "@/types/tableSort";
import type { IpoFilterModalProps, IpoSortField } from "@/types/ipo";

const SORT_OPTIONS: {
  id: IpoSortField;
  label: string;
}[] = [
  { id: "profit", label: "Realized Net Profit (Default)" },
  { id: "allotmentDate", label: "Allotment Date" },
  { id: "returnPct", label: "Return % (ROI)" },
  { id: "name", label: "Company Name (A-Z)" },
];

export default function IpoFilterModal({
  isOpen,
  onClose,
  filter,
  brokersList,
  membersList,
  onApply,
}: IpoFilterModalProps) {
  const [draftBroker, setDraftBroker] = useState<string>(
    filter.broker || "All"
  );
  const [draftMember, setDraftMember] = useState<string>(
    filter.memberName || "All"
  );
  const [draftSort, setDraftSort] = useState<IpoSortField>(
    filter.sortBy || "profit"
  );
  const [draftOrder, setDraftOrder] = useState<SortOrder>(
    filter.sortOrder || "desc"
  );

  useEffect(() => {
    if (isOpen) {
      setDraftBroker(filter.broker || "All");
      setDraftMember(filter.memberName || "All");
      setDraftSort(filter.sortBy || "profit");
      setDraftOrder(filter.sortOrder || "desc");
    }
  }, [
    isOpen,
    filter.broker,
    filter.memberName,
    filter.sortBy,
    filter.sortOrder,
  ]);

  if (!isOpen || typeof document === "undefined") return null;

  const handleClearAll = () => {
    setDraftBroker("All");
    setDraftMember("All");
    setDraftSort("profit");
    setDraftOrder("desc");
  };

  const handleApply = () => {
    onApply({
      broker: draftBroker,
      memberName: draftMember,
      sortBy: draftSort,
      sortOrder: draftOrder,
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full sm:max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-slate-950 border border-slate-800/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-bold text-slate-100 tracking-tight">
              Filter Allotted IPOs
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-800/60 text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 transition text-xs"
            aria-label="Close filters"
          >
            <X size={14} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 px-5 py-5 space-y-5 text-xs">
          {/* 1. Broker */}
          <div>
            <label className="block text-slate-300 font-semibold mb-2">
              Demat / Broker
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setDraftBroker("All")}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 ${
                  draftBroker === "All"
                    ? "bg-teal-500/15 border-teal-500/40 text-teal-300 shadow-sm"
                    : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                {draftBroker === "All" && <Check size={12} />}
                <span>All Brokers</span>
              </button>
              {brokersList.map((b) => (
                <button
                  key={b}
                  onClick={() => setDraftBroker(b)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 ${
                    draftBroker.toLowerCase() === b.toLowerCase()
                      ? "bg-teal-500/15 border-teal-500/40 text-teal-300 shadow-sm"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  {draftBroker.toLowerCase() === b.toLowerCase() && (
                    <Check size={12} />
                  )}
                  <span>{b}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800/60 pt-4">
            {/* 2. Member Account */}
            <label className="block text-slate-300 font-semibold mb-2">
              Family Member Account
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setDraftMember("All")}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 ${
                  draftMember === "All"
                    ? "bg-teal-500/15 border-teal-500/40 text-teal-300 shadow-sm"
                    : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                {draftMember === "All" && <Check size={12} />}
                <span>All Members</span>
              </button>
              {membersList.map((m) => (
                <button
                  key={m}
                  onClick={() => setDraftMember(m)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 ${
                    draftMember.toLowerCase() === m.toLowerCase()
                      ? "bg-teal-500/15 border-teal-500/40 text-teal-300 shadow-sm"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  {draftMember.toLowerCase() === m.toLowerCase() && (
                    <Check size={12} />
                  )}
                  <span>{m}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800/60 pt-4">
            {/* 3. Sort By */}
            <label className="block text-slate-300 font-semibold mb-2">
              Sort Records By
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    if (draftSort === opt.id) {
                      setDraftOrder(draftOrder === "desc" ? "asc" : "desc");
                    } else {
                      setDraftSort(opt.id);
                      setDraftOrder("desc");
                    }
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition text-left flex items-center justify-between ${
                    draftSort === opt.id
                      ? "bg-teal-500/15 border-teal-500/40 text-teal-300 shadow-sm"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <span>{opt.label}</span>
                  {draftSort === opt.id && (
                    <span className="text-[10px] font-mono text-teal-400 font-bold">
                      {draftOrder === "asc" ? "↑ ASC" : "↓ DESC"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-slate-950/80 flex items-center justify-between shrink-0">
          <button
            onClick={handleClearAll}
            className="text-xs text-slate-400 hover:text-rose-400 transition font-medium"
          >
            Clear all filters
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition shadow-sm"
          >
            Show results
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
