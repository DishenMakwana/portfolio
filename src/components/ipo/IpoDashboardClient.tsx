"use client";

import { useState, useTransition, useMemo, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import dynamic from "next/dynamic";
import { Rocket } from "lucide-react";
import EmptyStateCard from "@/components/shared/EmptyStateCard";
import SectionAnchor from "@/components/shared/SectionAnchor";
import IpoHeaderBanner from "./IpoHeaderBanner";
import IpoHeroKpiStrip from "./IpoHeroKpiStrip";
import IpoFilterToolbar from "./IpoFilterToolbar";
import IpoBentoGrid from "./bento/IpoBentoGrid";
import IpoLedgerTable from "./table/IpoLedgerTable";
import {
  deleteIpoRecordApi,
  getIpoTemplateDownloadApi,
} from "@/service/ipoService";
import { filterAndSortIpoRecords } from "@/helpers/ipo";
import { useDebounce } from "@/hooks/useDebounce";
import type { SortOrder } from "@/types/tableSort";
import type {
  IpoDashboardClientProps,
  IpoFilterState,
  IpoViewMode,
  IpoRecordWithTrades,
  IpoUrlFilterUpdates,
  IpoFilterApplyPayload,
} from "@/types/ipo";

const IpoUploadModal = dynamic(() => import("./modals/IpoUploadModal"), {
  ssr: false,
});
const IpoManualEntryModal = dynamic(
  () => import("./modals/IpoManualEntryModal"),
  { ssr: false }
);
const IpoFilterModal = dynamic(() => import("./modals/IpoFilterModal"), {
  ssr: false,
});
const ConfirmationModal = dynamic(
  () => import("@/components/shared/ConfirmationModal"),
  { ssr: false }
);

export default function IpoDashboardClient({
  initialData,
}: IpoDashboardClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [filter, setFilter] = useState<IpoFilterState>(() => {
    const rawBroker = searchParams.get("broker") || "All";
    const rawMember =
      searchParams.get("member") || searchParams.get("memberName") || "All";
    const rawSearch = searchParams.get("search") || searchParams.get("q") || "";
    const rawSortBy =
      (searchParams.get("sortBy") as IpoFilterState["sortBy"]) || "profit";
    const rawSortOrder = (searchParams.get("sortOrder") as SortOrder) || "desc";

    return {
      broker: rawBroker,
      memberName: rawMember,
      search: rawSearch,
      sortBy: rawSortBy,
      sortOrder: rawSortOrder,
    };
  });

  const [viewMode, setViewMode] = useState<IpoViewMode>(() => {
    const rawView = searchParams.get("view");
    return rawView === "ledger" || rawView === "bento" ? rawView : "bento";
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [editingRecord, setEditingRecord] =
    useState<IpoRecordWithTrades | null>(null);
  const [deletingRecord, setDeletingRecord] =
    useState<IpoRecordWithTrades | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  // Debounced search for smooth URL synchronization
  const debouncedSearch = useDebounce(filter.search || "", 300);

  const updateUrl = (updates: IpoUrlFilterUpdates) => {
    const params = new URLSearchParams(window.location.search);

    if (updates.broker !== undefined) {
      if (updates.broker && updates.broker !== "All") {
        params.set("broker", updates.broker);
      } else {
        params.delete("broker");
      }
    }

    if (updates.memberName !== undefined) {
      if (updates.memberName && updates.memberName !== "All") {
        params.set("member", updates.memberName);
      } else {
        params.delete("member");
      }
    }

    if (updates.search !== undefined) {
      if (updates.search.trim()) {
        params.set("search", updates.search.trim());
      } else {
        params.delete("search");
      }
    }

    if (updates.sortBy !== undefined) {
      if (updates.sortBy && updates.sortBy !== "profit") {
        params.set("sortBy", updates.sortBy);
      } else {
        params.delete("sortBy");
      }
    }

    if (updates.sortOrder !== undefined) {
      if (updates.sortOrder && updates.sortOrder !== "desc") {
        params.set("sortOrder", updates.sortOrder);
      } else {
        params.delete("sortOrder");
      }
    }

    if (updates.view !== undefined) {
      if (updates.view && updates.view !== "bento") {
        params.set("view", updates.view);
      } else {
        params.delete("view");
      }
    }

    const queryString = params.toString();
    const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
    window.history.replaceState(null, "", newUrl);
    startTransition(() => {
      router.replace(newUrl, { scroll: false });
    });
  };

  // Sync debounced search to URL query params
  useEffect(() => {
    const currentParam =
      searchParams.get("search") || searchParams.get("q") || "";
    if (debouncedSearch.trim() !== currentParam.trim()) {
      updateUrl({ search: debouncedSearch });
    }
  }, [debouncedSearch]);

  function handleFilterChange(newFilter: Partial<IpoFilterState>) {
    const nextBroker =
      newFilter.broker !== undefined ? newFilter.broker : filter.broker;
    const nextMemberName =
      newFilter.memberName !== undefined
        ? newFilter.memberName
        : filter.memberName;
    const nextSortBy =
      newFilter.sortBy !== undefined ? newFilter.sortBy : filter.sortBy;
    const nextSortOrder =
      newFilter.sortOrder !== undefined
        ? newFilter.sortOrder
        : filter.sortOrder;

    setFilter((prev) => ({ ...prev, ...newFilter }));

    if (
      newFilter.broker !== undefined ||
      newFilter.memberName !== undefined ||
      newFilter.sortBy !== undefined ||
      newFilter.sortOrder !== undefined
    ) {
      updateUrl({
        broker: nextBroker,
        memberName: nextMemberName,
        sortBy: nextSortBy,
        sortOrder: nextSortOrder,
      });
    }
  }

  function handleApplyFilters(payload: IpoFilterApplyPayload) {
    setFilter((prev) => ({
      ...prev,
      broker: payload.broker,
      memberName: payload.memberName,
      sortBy: payload.sortBy,
      sortOrder: payload.sortOrder,
    }));
    updateUrl({
      broker: payload.broker,
      memberName: payload.memberName,
      sortBy: payload.sortBy,
      sortOrder: payload.sortOrder,
    });
    setIsFilterOpen(false);
  }

  function handleClearAllFilters() {
    setFilter({
      broker: "All",
      memberName: "All",
      search: "",
      sortBy: "profit",
      sortOrder: "desc",
    });
    updateUrl({
      broker: "All",
      memberName: "All",
      search: "",
      sortBy: "profit",
      sortOrder: "desc",
    });
  }

  function handleSortChange(field: IpoFilterState["sortBy"]) {
    const nextSortOrder =
      filter.sortBy === field && filter.sortOrder === "desc" ? "asc" : "desc";

    setFilter((prev) => ({
      ...prev,
      sortBy: field,
      sortOrder: nextSortOrder,
    }));

    updateUrl({
      sortBy: field,
      sortOrder: nextSortOrder,
    });
  }

  function handleViewModeChange(mode: IpoViewMode) {
    setViewMode(mode);
    updateUrl({ view: mode });
  }

  function handleEditRecord(record: IpoRecordWithTrades) {
    setEditingRecord(record);
    setIsManualOpen(true);
  }

  function handleRequestDelete(id: number) {
    const target = initialData.records.find((r) => r.id === id);
    if (target) {
      setDeletingRecord(target);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingRecord) return;
    try {
      setIsDeleting(true);
      const res = await deleteIpoRecordApi(deletingRecord.id);
      if (res.success && res.data) {
        toast.success(res.data.message);
        setDeletingRecord(null);
        startTransition(() => {
          router.refresh();
        });
      } else {
        toast.error(res.error || "Failed to delete IPO record");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleDownloadTemplate() {
    try {
      setIsDownloadingTemplate(true);
      const res = await getIpoTemplateDownloadApi();
      if (res.success && res.data && res.data.base64) {
        const byteCharacters = atob(res.data.base64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });

        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.data.filename || "sample_allotted_ipos.xlsx";
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        toast.success("Sample template downloaded!");
      } else {
        toast.error(res.error || "Failed to download sample template");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    } finally {
      setIsDownloadingTemplate(false);
    }
  }

  function handleRefreshData() {
    startTransition(() => {
      router.refresh();
    });
  }

  // Filter records client-side with memoization for instant responsive interactions
  const displayedRecords = useMemo(
    () => filterAndSortIpoRecords(initialData.records, filter),
    [initialData.records, filter]
  );

  // Compute active filter count
  const activeFilterCount =
    (filter.broker && filter.broker !== "All" ? 1 : 0) +
    (filter.memberName && filter.memberName !== "All" ? 1 : 0) +
    (filter.sortBy &&
    (filter.sortBy !== "profit" || filter.sortOrder !== "desc")
      ? 1
      : 0);

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <IpoHeaderBanner
        onOpenUploadModal={() => setIsUploadOpen(true)}
        onOpenManualModal={() => {
          setEditingRecord(null);
          setIsManualOpen(true);
        }}
        onDownloadTemplate={handleDownloadTemplate}
        isDownloadingTemplate={isDownloadingTemplate}
      />

      {initialData.records.length === 0 ? (
        <EmptyStateCard
          icon={<Rocket className="text-teal-500 w-16 h-16 opacity-75" />}
          title="No allotted IPO records yet"
          description="Upload an IPO Excel sheet or add a manual entry to track allotment gains, listing returns, and trade executions."
          action={
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setIsManualOpen(true);
              }}
              className="inline-flex items-center justify-center rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-teal-400"
            >
              Add IPO Entry
            </button>
          }
        />
      ) : (
        <>
          {/* 2. Hero KPI Strip */}
          <SectionAnchor id="summary" label="Allotted IPOs Hero KPI Strip">
            <IpoHeroKpiStrip kpis={initialData.kpis} />
          </SectionAnchor>

          {/* 3. Filter & Toolbar */}
          <IpoFilterToolbar
            filter={filter}
            onFilterChange={handleFilterChange}
            onClearAll={handleClearAllFilters}
            onOpenFilters={() => setIsFilterOpen(true)}
            activeFilterCount={activeFilterCount}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
          />

          {/* 3. Main View: Bento Cards or Ledger Table */}
          <SectionAnchor id="ledger" label="Allotted IPOs Cards & Ledger View">
            {viewMode === "bento" ? (
              <IpoBentoGrid
                records={displayedRecords}
                onEdit={handleEditRecord}
                onDelete={handleRequestDelete}
              />
            ) : (
              <IpoLedgerTable
                records={displayedRecords}
                filter={filter}
                onSortChange={handleSortChange}
                onEdit={handleEditRecord}
                onDelete={handleRequestDelete}
              />
            )}
          </SectionAnchor>
        </>
      )}

      {/* 4. Filter Modal (Portal) */}
      {isFilterOpen && (
        <IpoFilterModal
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          filter={filter}
          brokersList={initialData.brokersList}
          membersList={initialData.membersList}
          onApply={handleApplyFilters}
        />
      )}

      {/* 5. Upload Modal */}
      {isUploadOpen && (
        <IpoUploadModal
          isOpen={isUploadOpen}
          onClose={() => setIsUploadOpen(false)}
          onSuccess={handleRefreshData}
          onDownloadTemplate={handleDownloadTemplate}
        />
      )}

      {/* 6. Manual Entry Modal */}
      {isManualOpen && (
        <IpoManualEntryModal
          isOpen={isManualOpen}
          onClose={() => {
            setIsManualOpen(false);
            setEditingRecord(null);
          }}
          onSuccess={handleRefreshData}
          editRecord={editingRecord}
          brokersList={initialData.brokersList}
          membersList={initialData.membersList}
        />
      )}

      {/* 7. Delete Confirmation Popup Modal */}
      {Boolean(deletingRecord) && (
        <ConfirmationModal
          isOpen={Boolean(deletingRecord)}
          onClose={() => {
            if (!isDeleting) setDeletingRecord(null);
          }}
          onConfirm={handleConfirmDelete}
          title="Delete Allotted IPO Record?"
          description={
            deletingRecord
              ? `Are you sure you want to delete ${deletingRecord.ipoName} (${deletingRecord.broker} - ${deletingRecord.memberName})? This will permanently remove all associated sell execution records.`
              : "Are you sure you want to delete this record?"
          }
          confirmText="Delete Record"
          cancelText="Cancel"
          isPending={isDeleting}
          variant="danger"
        />
      )}
    </div>
  );
}
