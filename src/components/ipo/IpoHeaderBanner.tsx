"use client";

import { Rocket, Download, UploadCloud, Plus, Loader2 } from "lucide-react";
import type { IpoHeaderBannerProps } from "@/types/ipo";

export default function IpoHeaderBanner({
  onOpenUploadModal,
  onOpenManualModal,
  onDownloadTemplate,
  isDownloadingTemplate = false,
}: IpoHeaderBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900/90 to-emerald-950/40 p-4 sm:p-5 shadow-xl backdrop-blur-md">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        {/* Left: Icon Badge & Title + Description */}
        <div className="flex items-start sm:items-center gap-3.5">
          <span className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-inner shrink-0">
            <Rocket className="w-6 h-6" />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100 tracking-tight">
              Allotted IPOs Portfolio
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Track allotted IPO listings, multi-Trn sales, broker charges,
              realized net earnings, and estimated STCG tax liability.
            </p>
          </div>
        </div>

        {/* Right: Action Buttons Group (Sample, Sync Excel, Add IPO) */}
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-end lg:self-center shrink-0">
          {/* Sample Download Button */}
          <button
            type="button"
            onClick={onDownloadTemplate}
            disabled={isDownloadingTemplate}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 text-xs font-bold text-slate-200 hover:text-white transition-all shadow-md cursor-pointer shrink-0 disabled:opacity-50"
            title="Download sample template"
          >
            {isDownloadingTemplate ? (
              <Loader2 size={14} className="animate-spin text-slate-400" />
            ) : (
              <Download size={14} className="text-slate-400" />
            )}
            <span>Sample</span>
          </button>

          {/* Sync Excel Button */}
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-extrabold text-emerald-300 transition-all shadow-md cursor-pointer shrink-0"
          >
            <UploadCloud size={14} className="text-emerald-400" />
            <span>Sync Excel</span>
          </button>

          {/* Add IPO Manual Button */}
          <button
            type="button"
            onClick={onOpenManualModal}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer shrink-0"
          >
            <Plus size={14} className="stroke-[2.5]" />
            <span>Add IPO</span>
          </button>
        </div>
      </div>
    </div>
  );
}
