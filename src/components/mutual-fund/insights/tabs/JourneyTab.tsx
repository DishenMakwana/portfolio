"use client";

import { useState, useTransition, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { getInvestmentJourneyDataApi } from "@/service/insightService";
import JourneyHeaderSummary from "@/components/mutual-fund/journey/JourneyHeaderSummary";
import JourneyFilterToolbar from "@/components/mutual-fund/journey/JourneyFilterToolbar";
import JourneySnapshotLedger from "@/components/mutual-fund/journey/JourneySnapshotLedger";
import type {
  JourneyTabProps,
  InvestmentJourneyData,
  JourneyTimeframeFilter,
} from "@/types/journey";

const JourneyChart = dynamic(
  () => import("@/components/mutual-fund/journey/JourneyChart"),
  {
    ssr: false,
    loading: () => (
      <div className="h-80 w-full animate-pulse rounded-2xl bg-slate-900/60 border border-slate-800/80 p-6 flex items-center justify-center text-slate-500 text-sm">
        Loading journey chart...
      </div>
    ),
  }
);

export default function JourneyTab({ initialData }: JourneyTabProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlFilter = searchParams.get(
    "journeyFilter"
  ) as JourneyTimeframeFilter | null;
  const urlStart = searchParams.get("journeyStart") || "";
  const urlEnd = searchParams.get("journeyEnd") || "";

  const [data, setData] = useState<InvestmentJourneyData | null>(
    initialData || null
  );
  const [activeFilter, setActiveFilter] = useState<JourneyTimeframeFilter>(
    urlFilter || initialData?.activeFilter || "current_fy"
  );
  const [customStart, setCustomStart] = useState<string>(
    urlStart || initialData?.startDate || ""
  );
  const [customEnd, setCustomEnd] = useState<string>(
    urlEnd || initialData?.endDate || ""
  );
  const [isPending, startTransition] = useTransition();

  const updateJourneyUrlParams = useCallback(
    (filter: JourneyTimeframeFilter, start?: string, end?: string) => {
      const nextParams = new URLSearchParams(window.location.search);
      nextParams.set("tab", "journey");
      nextParams.set("journeyFilter", filter);
      if (filter === "custom" && start && end) {
        nextParams.set("journeyStart", start);
        nextParams.set("journeyEnd", end);
      } else {
        nextParams.delete("journeyStart");
        nextParams.delete("journeyEnd");
      }
      window.history.replaceState(
        null,
        "",
        `${pathname}?${nextParams.toString()}`
      );
    },
    [pathname]
  );

  // Local client-side session cache for instantaneous (0ms) timeframe switching
  const clientCacheRef = useRef<Map<string, InvestmentJourneyData>>(new Map());

  // Prime client cache with initial SSR data
  useEffect(() => {
    if (initialData) {
      const initialKey =
        initialData.activeFilter === "custom"
          ? `custom_${initialData.startDate}_${initialData.endDate}`
          : initialData.activeFilter;
      clientCacheRef.current.set(initialKey, initialData);
      setData(initialData);
      setActiveFilter(initialData.activeFilter);
      setCustomStart(initialData.startDate);
      setCustomEnd(initialData.endDate);
    }
  }, [initialData]);

  // Graceful client fallback: auto-fetch if initialData was not preloaded
  useEffect(() => {
    if (!data) {
      const targetFilter = urlFilter || activeFilter;
      const customRange =
        targetFilter === "custom" && urlStart && urlEnd
          ? { start: urlStart, end: urlEnd }
          : undefined;
      startTransition(async () => {
        const res = await getInvestmentJourneyDataApi(
          targetFilter,
          customRange
        );
        if (res.success && res.data) {
          const key =
            targetFilter === "custom" && customRange
              ? `custom_${customRange.start}_${customRange.end}`
              : targetFilter;
          clientCacheRef.current.set(key, res.data);
          setData(res.data);
          setActiveFilter(res.data.activeFilter);
          setCustomStart(res.data.startDate);
          setCustomEnd(res.data.endDate);
        }
      });
    }
  }, [data, activeFilter, urlFilter, urlStart, urlEnd]);

  const handleFilterChange = (filter: JourneyTimeframeFilter) => {
    if (filter === "custom") return;
    setActiveFilter(filter);
    updateJourneyUrlParams(filter);

    // Instant return if already cached in client session
    const cached = clientCacheRef.current.get(filter);
    if (cached) {
      setData(cached);
      setCustomStart(cached.startDate);
      setCustomEnd(cached.endDate);
      return;
    }

    startTransition(async () => {
      const res = await getInvestmentJourneyDataApi(filter);
      if (res.success && res.data) {
        clientCacheRef.current.set(filter, res.data);
        setData(res.data);
        setCustomStart(res.data.startDate);
        setCustomEnd(res.data.endDate);
      }
    });
  };

  const handleCustomDateChange = (start: string, end: string) => {
    setCustomStart(start);
    setCustomEnd(end);
    setActiveFilter("custom");
    updateJourneyUrlParams("custom", start, end);

    const customKey = `custom_${start}_${end}`;
    const cached = clientCacheRef.current.get(customKey);
    if (cached) {
      setData(cached);
      return;
    }

    startTransition(async () => {
      const res = await getInvestmentJourneyDataApi("custom", {
        start,
        end,
      });
      if (res.success && res.data) {
        clientCacheRef.current.set(customKey, res.data);
        setData(res.data);
      }
    });
  };

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[360px] rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-teal-400" />
        <p className="text-sm font-medium">Loading Investment Journey...</p>
      </div>
    );
  }

  const { ledger, points, startDate, endDate, minDate, maxDate } = data;
  const latestNetInvestment =
    points[points.length - 1]?.netInvestment ?? ledger.f;

  const motionKey = `${data.activeFilter}_${startDate}_${endDate}`;

  return (
    <div className="space-y-5">
      {/* 1. Header Summary with KPI Badges */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`kpi-${motionKey}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <JourneyHeaderSummary
            currentValue={ledger.g}
            netInvestment={latestNetInvestment}
            periodGain={ledger.h}
            periodGainPct={ledger.gainPct}
          />
        </motion.div>
      </AnimatePresence>

      {/* 2. Filter Toolbar with 8 Options */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3 w-full">
        {isPending && (
          <div className="flex items-center gap-1.5 text-xs text-teal-400 font-medium px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/20 animate-pulse sm:mr-auto">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Updating timeline...</span>
          </div>
        )}
        <JourneyFilterToolbar
          activeFilter={activeFilter}
          onFilterChange={handleFilterChange}
          customStartDate={customStart || startDate}
          customEndDate={customEnd || endDate}
          onCustomDateChange={handleCustomDateChange}
          minDate={minDate}
          maxDate={maxDate}
        />
      </div>

      {/* 3. Dual-Line Chart (Current Value vs Net Investment) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`chart-${motionKey}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
        >
          <JourneyChart
            points={points}
            activeFilter={activeFilter}
            startDate={startDate}
            endDate={endDate}
          />
        </motion.div>
      </AnimatePresence>

      {/* 4. Investment Snapshot Ledger (OB to H Cards) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`ledger-${motionKey}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.26, ease: "easeOut" }}
        >
          <JourneySnapshotLedger ledger={ledger} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
