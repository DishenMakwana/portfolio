"use client";

import { Search, SlidersHorizontal, LayoutGrid, List, X } from "lucide-react";
import type { IpoFilterToolbarProps } from "@/types/ipo";

export default function IpoFilterToolbar({
  filter,
  onFilterChange,
  onClearAll,
  onOpenFilters,
  activeFilterCount,
  viewMode,
  onViewModeChange,
}: IpoFilterToolbarProps) {
  const hasActiveFilters = activeFilterCount > 0;

  const getSortLabel = (sort?: string) => {
    switch (sort) {
      case "profit":
        return "Profit";
      case "returnPct":
        return "ROI %";
      case "invested":
        return "Cut Amount";
      case "name":
        return "Company Name";
      case "allotmentDate":
      default:
        return "Date";
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Controls Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Search Input Box (Extends to Cards / Ledger filter toggle) */}
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 h-4 w-4" />
          <input
            type="text"
            value={filter.search || ""}
            onChange={(e) => onFilterChange({ search: e.target.value })}
            placeholder="Search company, member, broker..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-900/90 py-2.5 pl-10 pr-10 text-xs font-medium text-slate-100 placeholder-slate-500 shadow-inner transition-all focus:border-teal-500/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20 sm:text-sm"
          />
          {filter.search && (
            <button
              type="button"
              onClick={() => onFilterChange({ search: "" })}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right Controls: [Cards | Ledger] on left of Filters, and Filters button on the right-most side */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
          {/* View Mode Toggle: Cards / Ledger */}
          <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-900/90 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => onViewModeChange("bento")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "bento"
                  ? "bg-teal-500 text-slate-950 shadow-sm font-bold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Cards View"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("ledger")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "ledger"
                  ? "bg-teal-500 text-slate-950 shadow-sm font-bold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Ledger View"
            >
              <List className="h-3.5 w-3.5" />
              <span>Ledger</span>
            </button>
          </div>

          {/* Filter Modal Trigger Button (Right-most side) */}
          <button
            type="button"
            onClick={onOpenFilters}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition-all sm:text-sm cursor-pointer ${
              hasActiveFilters
                ? "border-teal-500/60 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20"
                : "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:bg-slate-800"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 text-teal-400" />
            <span>Filters</span>
            {hasActiveFilters && (
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-500 text-[10px] font-bold text-slate-950">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-[11px] font-medium text-slate-400">
            Active filters:
          </span>

          {filter.broker && filter.broker !== "All" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-800/80 px-2.5 py-1 text-slate-200">
              <span className="text-slate-400">Broker:</span>
              <span className="font-semibold text-teal-300">
                {filter.broker}
              </span>
              <button
                type="button"
                onClick={() => onFilterChange({ broker: "All" })}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {filter.memberName && filter.memberName !== "All" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-800/80 px-2.5 py-1 text-slate-200">
              <span className="text-slate-400">Member:</span>
              <span className="font-semibold text-indigo-300">
                {filter.memberName}
              </span>
              <button
                type="button"
                onClick={() => onFilterChange({ memberName: "All" })}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {filter.sortBy &&
            (filter.sortBy !== "profit" || filter.sortOrder !== "desc") && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-800/80 px-2.5 py-1 text-slate-200">
                <span className="text-slate-400">Sort:</span>
                <span className="font-semibold text-amber-300">
                  {getSortLabel(filter.sortBy)} ({filter.sortOrder || "desc"})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({ sortBy: "profit", sortOrder: "desc" })
                  }
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-semibold text-rose-400 hover:underline cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
