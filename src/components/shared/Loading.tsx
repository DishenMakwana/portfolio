import type { LoadingProps, LoadingVariant } from "@/types/header";

const VARIANT_POSITION_CLASSES: Record<LoadingVariant, string> = {
  page: "min-h-screen",
  section: "min-h-[calc(100vh-14rem)]",
};

export default function Loading({
  title = "Loading Portfolio Data",
  subtitle = "Fetching latest metrics from database...",
  variant = "page",
  className = "",
}: LoadingProps) {
  const positionClass = className || VARIANT_POSITION_CLASSES[variant];

  return (
    <div
      data-loading-variant={variant}
      className={`flex-1 flex flex-col items-center justify-center w-full px-4 py-8 bg-slate-950/20 ${positionClass}`}
    >
      <div className="relative w-28 h-28 flex items-center justify-center">
        {/* Glowing aura background */}
        <div className="absolute inset-0 bg-teal-500/10 rounded-full blur-2xl animate-pulse" />

        {/* Outer orbital ring (clockwise) */}
        <div className="absolute w-24 h-24 rounded-full border-2 border-dashed border-teal-500/40 animate-spin-cw-slow" />

        {/* Mid-level spinning gradient ring (anti-clockwise) */}
        <div className="absolute w-20 h-20 rounded-full border-[2.5px] border-transparent border-t-teal-400 border-l-emerald-500/70 animate-spin-ccw-mid" />

        {/* Inner fast spinning accent ring (clockwise) */}
        <div className="absolute w-14 h-14 rounded-full border-2 border-transparent border-b-teal-300 border-r-emerald-400/70 animate-spin-cw-fast" />

        {/* Core pulsing glass circle */}
        <div className="absolute w-8 h-8 rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-teal-500/20 animate-pulse-core">
          <div className="w-2.5 h-2.5 rounded-full bg-slate-950 animate-ping" />
        </div>
      </div>

      {/* Elegant loading text with sequential fade */}
      <div className="mt-8 flex flex-col items-center gap-1.5 text-center">
        <span className="text-sm font-extrabold uppercase tracking-[0.25em] text-teal-400 animate-fade-pulse">
          {title}
        </span>
        {subtitle && (
          <span className="text-[11px] font-medium text-slate-500 tracking-wider max-w-sm">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
