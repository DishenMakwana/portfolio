"use client";

import { Rocket } from "lucide-react";
import IpoBentoCard from "./IpoBentoCard";
import type { IpoBentoGridProps } from "@/types/ipo";

export default function IpoBentoGrid({
  records,
  onEdit,
  onDelete,
}: IpoBentoGridProps) {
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
          broker filter, or upload your Excel ledger.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {records.map((record) => (
        <IpoBentoCard
          key={record.id}
          record={record}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
