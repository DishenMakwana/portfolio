"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { cn } from "@/utils/cn";
import type { SectionAnchorProps } from "@/types/anchor";

/**
 * Wraps a page or tab section with a shareable `#id` anchor,
 * fixed-header scroll margin, and a hover/focus-only copy-link button.
 */
export default function SectionAnchor({
  id,
  label,
  children,
  className = "",
}: SectionAnchorProps) {
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopyLink = async (): Promise<void> => {
    const nextRelativeUrl = `${window.location.pathname}${window.location.search}#${id}`;
    window.history.replaceState(null, "", nextRelativeUrl);

    const absoluteUrl = `${window.location.origin}${nextRelativeUrl}`;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
      toast.success("Section link copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy section link");
    }

    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id={id}
      aria-label={label}
      className={cn("scroll-mt-20 group/anchor relative", className)}
    >
      <button
        type="button"
        onClick={handleCopyLink}
        title={`Copy link to ${label} (#${id})`}
        aria-label={`Copy link to ${label}`}
        className="absolute -top-2 right-3 z-20 inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/95 text-slate-400 opacity-0 shadow-md backdrop-blur-sm transition-all duration-150 hover:border-teal-500/50 hover:text-teal-300 focus-visible:opacity-100 group-hover/anchor:opacity-100 cursor-pointer"
      >
        {copied ? (
          <Check size={11} className="text-emerald-400" />
        ) : (
          <Link2 size={11} />
        )}
      </button>
      {children}
    </section>
  );
}
