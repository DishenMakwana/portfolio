import Link from "next/link";
import { Upload } from "lucide-react";
import type { EmptyStateCardProps } from "@/types/emptyState";

export default function EmptyStateCard({
  icon,
  title,
  description,
  action,
  actionHref,
  actionLabel,
  className = "",
}: EmptyStateCardProps) {
  const renderedAction =
    action ??
    (actionHref && actionLabel ? (
      <Link
        href={actionHref}
        className="inline-flex items-center justify-center rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-teal-400"
      >
        {actionLabel}
      </Link>
    ) : null);

  return (
    <div
      className={`bg-slate-900/40 border border-slate-800/80 rounded-2xl p-16 text-center max-w-xl mx-auto shadow-xl mt-12 ${className}`.trim()}
    >
      <div className="flex justify-center mb-4">
        {icon ?? <Upload className="text-teal-500 w-16 h-16 opacity-75" />}
      </div>
      <h2 className="text-2xl font-bold text-slate-100 mb-2">{title}</h2>
      <p className="text-slate-400 mb-6">{description}</p>
      {renderedAction ? (
        <div className="flex justify-center">{renderedAction}</div>
      ) : null}
    </div>
  );
}
