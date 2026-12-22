export const CATEGORY_COLORS: Record<
  string,
  { bg: string; text: string; border: string }
> = {
  Fundamental: {
    bg: "bg-emerald-500/10",
    text: "text-emerald-300",
    border: "border-emerald-500/20",
  },
  Technical: {
    bg: "bg-sky-500/10",
    text: "text-sky-300",
    border: "border-sky-500/20",
  },
  Macro: {
    bg: "bg-purple-500/10",
    text: "text-purple-300",
    border: "border-purple-500/20",
  },
  Valuation: {
    bg: "bg-amber-500/10",
    text: "text-amber-200",
    border: "border-amber-500/20",
  },
  News: {
    bg: "bg-rose-500/10",
    text: "text-rose-300",
    border: "border-rose-500/20",
  },
  General: {
    bg: "bg-slate-500/10",
    text: "text-slate-300",
    border: "border-slate-500/20",
  },
};

export const POPULAR_CATEGORIES = [
  "General",
  "Fundamental",
  "Technical",
  "Macro",
  "Valuation",
  "News",
  "Smallcap Ideas",
  "Sector Trends",
];
