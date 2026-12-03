"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, RotateCcw, X } from "lucide-react";
import {
  SingleSelectFilter,
  MultiSelectFilter,
} from "@/components/shared/filters/CommonFilterComponents";
import type {
  MappingFilterModalProps,
  MappingSortField,
  MappingStatusFilter,
  SchemeHoldingFilter,
} from "@/types/mapping";
import type { SortOrder } from "@/types/tableSort";
import type { HoldingsCategoryFilters } from "@/types/holdings";

export default function MappingFilterModal({
  isOpen,
  onClose,
  mappingFilter,
  holdingFilter,
  categoryFilters,
  categoryOptions,
  sortField,
  sortOrder,
  totalCount,
  mappedCount,
  unmappedCount,
  activeHoldingSchemesCount,
  soldHoldingSchemesCount,
  onApply,
}: MappingFilterModalProps) {
  // Local draft state buffered until user clicks "Show results"
  const [draftMappingFilter, setDraftMappingFilter] =
    useState<MappingStatusFilter>(mappingFilter);
  const [draftHoldingFilter, setDraftHoldingFilter] =
    useState<SchemeHoldingFilter>(holdingFilter);
  const [draftCategoryFilters, setDraftCategoryFilters] =
    useState<HoldingsCategoryFilters>(categoryFilters);
  const [draftSortField, setDraftSortField] =
    useState<MappingSortField>(sortField);
  const [draftSortOrder, setDraftSortOrder] = useState<SortOrder>(sortOrder);

  useEffect(() => {
    if (isOpen) {
      setDraftMappingFilter(mappingFilter);
      setDraftHoldingFilter(holdingFilter);
      setDraftCategoryFilters(categoryFilters);
      setDraftSortField(sortField);
      setDraftSortOrder(sortOrder);
    }
  }, [
    isOpen,
    mappingFilter,
    holdingFilter,
    categoryFilters,
    sortField,
    sortOrder,
  ]);

  if (!isOpen || typeof document === "undefined") return null;

  const handleResetAll = () => {
    setDraftMappingFilter("all");
    setDraftHoldingFilter("all");
    setDraftCategoryFilters([]);
    setDraftSortField("name");
    setDraftSortOrder("asc");
  };

  const handleApply = () => {
    onApply({
      mappingFilter: draftMappingFilter,
      holdingFilter: draftHoldingFilter,
      categoryFilters: draftCategoryFilters,
      sortField: draftSortField,
      sortOrder: draftSortOrder,
    });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="relative z-10 w-full sm:max-w-xl h-[85vh] max-h-[640px] flex flex-col rounded-2xl bg-slate-950 border border-slate-800/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-bold text-slate-100 tracking-tight">
              Scheme Mapping Tab Filters
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-800/60 text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 transition cursor-pointer"
            aria-label="Close filters"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 px-5 py-5 space-y-6">
          {/* Mapping Status */}
          <SingleSelectFilter
            label="Mapping Status"
            value={draftMappingFilter}
            onChange={(val) =>
              setDraftMappingFilter(val as MappingStatusFilter)
            }
            options={[
              { id: "all", label: `All Schemes (${totalCount})` },
              { id: "mapped", label: `Mapped (${mappedCount})` },
              { id: "unmapped", label: `Unmapped (${unmappedCount})` },
            ]}
            showAllOption={false}
          />

          {/* Holding Status */}
          <SingleSelectFilter
            label="Holding Status"
            value={draftHoldingFilter}
            onChange={(val) =>
              setDraftHoldingFilter(val as SchemeHoldingFilter)
            }
            options={[
              { id: "all", label: `All Schemes (${totalCount})` },
              {
                id: "active",
                label: `Active Holdings (${activeHoldingSchemesCount})`,
              },
              {
                id: "sold",
                label: `Sold / Zero Balance (${soldHoldingSchemesCount})`,
              },
            ]}
            showAllOption={false}
          />

          {/* Fund Category */}
          <MultiSelectFilter
            label="Fund Category"
            values={draftCategoryFilters}
            onChange={setDraftCategoryFilters}
            options={categoryOptions}
            allLabel="All Categories"
            onClear={() => setDraftCategoryFilters([])}
          />

          {/* Sort Settings */}
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
              Sort Order
            </p>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {(
                [
                  { id: "name", label: "Scheme Name" },
                  { id: "category", label: "Category" },
                  { id: "status", label: "Mapping Status" },
                  { id: "code", label: "Scheme Code" },
                  { id: "activeFolios", label: "Active Folios" },
                  { id: "soldFolios", label: "Sold Folios" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setDraftSortField(opt.id)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between cursor-pointer ${
                    draftSortField === opt.id
                      ? "bg-teal-500/10 text-teal-300 border-teal-500/40"
                      : "bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <span>{opt.label}</span>
                  {draftSortField === opt.id && (
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
                  )}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              {(["asc", "desc"] as const).map((order) => (
                <button
                  key={order}
                  onClick={() => setDraftSortOrder(order)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    draftSortOrder === order
                      ? "bg-slate-800 text-teal-300 border-teal-500/40"
                      : "bg-slate-900/40 text-slate-500 border-slate-800 hover:text-slate-300"
                  }`}
                >
                  {order === "asc" ? "Ascending (A-Z)" : "Descending (Z-A)"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-slate-800/80 bg-slate-900/50 shrink-0">
          <button
            type="button"
            onClick={handleResetAll}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-teal-500/20 cursor-pointer"
          >
            Show results
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
