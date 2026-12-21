"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import TableSortIcon from "@/components/shared/TableSortIcon";
import type {
  SortOrder,
  UseTableSortOptions,
  UseTableSortReturn,
} from "@/types/tableSort";

export function useTableSort<TField extends string>({
  defaultField,
  defaultOrder = "desc",
  sortParamKey = "sort",
  orderParamKey = "order",
  allowedFields,
  onSortChange,
}: UseTableSortOptions<TField>): UseTableSortReturn<TField> {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Helper to parse current sort from searchParams or defaults
  const getInitialSortField = useCallback((): TField => {
    const rawSort = searchParams.get(sortParamKey);
    if (rawSort) {
      if (
        !allowedFields ||
        (allowedFields as readonly string[]).includes(rawSort)
      ) {
        return rawSort as TField;
      }
    }
    return defaultField;
  }, [searchParams, sortParamKey, allowedFields, defaultField]);

  const getInitialSortOrder = useCallback((): SortOrder => {
    const rawOrder = searchParams.get(orderParamKey);
    if (rawOrder === "asc" || rawOrder === "desc") {
      return rawOrder;
    }
    return defaultOrder;
  }, [searchParams, orderParamKey, defaultOrder]);

  const [sortField, setSortField] = useState<TField>(getInitialSortField);
  const [sortOrder, setSortOrder] = useState<SortOrder>(getInitialSortOrder);

  // Sync state when URL params change externally (e.g. Back/Forward navigation)
  useEffect(() => {
    const currentField = getInitialSortField();
    const currentOrder = getInitialSortOrder();
    setSortField(currentField);
    setSortOrder(currentOrder);
  }, [getInitialSortField, getInitialSortOrder]);

  // Toggle or change sort column and update URL
  const handleSort = useCallback(
    (field: TField) => {
      let nextOrder: SortOrder = "desc";
      if (sortField === field) {
        nextOrder = sortOrder === "asc" ? "desc" : "asc";
      }

      setSortField(field);
      setSortOrder(nextOrder);

      const searchString =
        typeof window !== "undefined"
          ? window.location.search
          : searchParams.toString();
      const current = new URLSearchParams(searchString);

      current.set(sortParamKey, field);
      current.set(orderParamKey, nextOrder);

      const query = current.toString();
      const url = `${pathname}${query ? `?${query}` : ""}`;
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", url);
      }
      router.replace(url, { scroll: false });

      if (onSortChange) {
        onSortChange(field, nextOrder);
      }
    },
    [
      sortField,
      sortOrder,
      sortParamKey,
      orderParamKey,
      searchParams,
      pathname,
      router,
      onSortChange,
    ]
  );

  const renderSortIcon = useCallback(
    (field: TField, className?: string): ReactNode => (
      <TableSortIcon
        isActive={sortField === field}
        sortOrder={sortOrder}
        className={className ?? "inline ml-1 shrink-0"}
      />
    ),
    [sortField, sortOrder]
  );

  return {
    sortField,
    sortOrder,
    setSortField,
    setSortOrder,
    toggleSort: handleSort,
    handleSort,
    renderSortIcon,
  };
}
