"use client";

import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import type { TableSortIconProps } from "@/types/filters";

export default function TableSortIcon({
  isActive,
  sortOrder = "desc",
  className = "",
}: TableSortIconProps) {
  if (!isActive) {
    return (
      <ChevronsUpDown
        className={`w-3 h-3 text-slate-600 group-hover:text-slate-400 transition shrink-0 ${className}`}
      />
    );
  }
  return sortOrder === "asc" ? (
    <ChevronUp className={`w-3 h-3 text-teal-400 shrink-0 ${className}`} />
  ) : (
    <ChevronDown className={`w-3 h-3 text-teal-400 shrink-0 ${className}`} />
  );
}
