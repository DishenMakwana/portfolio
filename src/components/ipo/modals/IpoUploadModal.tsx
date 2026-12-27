"use client";

import { useState, useRef } from "react";
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { uploadIpoXlsxApi } from "@/service/ipoService";
import { toast } from "react-hot-toast";
import type { IpoUploadModalProps, IpoUploadResult } from "@/types/ipo";

export default function IpoUploadModal({
  isOpen,
  onClose,
  onSuccess,
  onDownloadTemplate,
}: IpoUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<IpoUploadResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setFile(null);
    setResult(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  };

  const handleReset = () => {
    setFile(null);
    setResult(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
      setErrorMsg(null);
    }
  };

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setErrorMsg("Please select an Excel file (.xlsx)");
      return;
    }

    try {
      setIsUploading(true);
      setErrorMsg(null);

      const formData = new FormData();
      formData.append("file", file);

      const response = await uploadIpoXlsxApi(formData);
      const res = response.data || {
        success: false,
        message: response.error || "Upload failed",
        totalProcessed: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
      };
      setResult(res);

      if (res.success) {
        toast.success(res.message);
        onSuccess();
      } else {
        setErrorMsg(res.message);
        if (res.errors && res.errors.length > 0) {
          toast.error(res.errors[0]);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(message);
      setResult({
        success: false,
        message: "An unexpected error occurred during file upload.",
        totalProcessed: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
      });
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
              <UploadCloud size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">
                Upload IPO Ledger
              </h3>
              <p className="text-xs text-slate-400">
                Sync allotted & sold IPO data from Excel (.xlsx)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {errorMsg && !result && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Dropzone (shown before upload or when resetting) */}
        {!result && (
          <form onSubmit={handleUpload} className="space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-700 hover:border-teal-500/50 rounded-xl p-6 text-center cursor-pointer bg-slate-950/40 transition group"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setFile(e.target.files[0]);
                    setErrorMsg(null);
                  }
                }}
                className="hidden"
              />
              {file ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-center gap-2 text-teal-400 text-xs font-semibold">
                    <CheckCircle2 size={16} />
                    <span className="truncate max-w-[280px]">{file.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {(file.size / 1024).toFixed(1)} KB — Click to change file
                  </p>
                </div>
              ) : (
                <>
                  <FileSpreadsheet
                    size={28}
                    className="mx-auto text-slate-500 group-hover:text-teal-400 transition mb-2"
                  />
                  <p className="text-xs font-medium text-slate-300">
                    Click to browse or drag & drop Excel file
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Supports Tabular Ledger & Block formats (.xlsx)
                  </p>
                </>
              )}
            </div>

            <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Need the formatted spreadsheet template?</span>
              <button
                type="button"
                onClick={onDownloadTemplate}
                className="text-teal-400 hover:text-teal-300 font-semibold underline underline-offset-2 flex items-center gap-1 transition cursor-pointer"
              >
                <FileSpreadsheet size={12} />
                <span>Download Template</span>
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={isUploading}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!file || isUploading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition disabled:opacity-50 shadow-sm cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Importing & Syncing...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Upload & Sync</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Results Banner (identical to Transactions Upload flow) */}
        {result && (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-xl border text-xs space-y-3 ${
                result.success
                  ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-950/30 border-rose-500/30 text-rose-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {result.success ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span>{result.message}</span>
              </div>

              {result.success && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-500/20 text-center">
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <div className="text-lg font-black text-emerald-400">
                      +{result.insertedCount ?? 0}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Newly Added
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <div className="text-lg font-black text-amber-400">
                      ~{result.updatedCount ?? 0}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Updated
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-800/50 border border-slate-700/50">
                    <div className="text-lg font-black text-slate-300">
                      ={result.skippedCount ?? 0}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Unchanged
                    </div>
                  </div>
                </div>
              )}
            </div>

            {result.errors && result.errors.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs space-y-1">
                <div className="font-bold">File Parsing Notices:</div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-200/80">
                  {result.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-xl border border-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Upload Another
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl bg-teal-500 text-slate-950 text-xs font-extrabold hover:bg-teal-400 transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
