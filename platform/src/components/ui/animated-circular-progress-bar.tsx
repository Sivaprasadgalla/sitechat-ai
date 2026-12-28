"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Adapted from Magic UI. The ring fills when the page opens. The words beside it carry the same number. */
export function AnimatedCircularProgressBar({ percent, className, children }: { percent: number; className?: string; children: React.ReactNode }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = setTimeout(() => setShown(percent), 60); return () => clearTimeout(t); }, [percent]);
  const round = 2 * Math.PI * 42;
  return (
    <div aria-hidden className={cn("relative size-28 shrink-0", className)}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" fill="none" strokeWidth="13">
        <circle cx="50" cy="50" r="42" stroke="var(--color-line)" />
        {percent > 0 && <circle cx="50" cy="50" r="42" strokeLinecap="round" stroke={percent >= 100 ? "var(--color-bad)" : "var(--color-ink)"} strokeDasharray={`${(Math.min(100, Math.max(1, shown)) / 100) * round} ${round}`} style={{ transition: "stroke-dasharray 900ms cubic-bezier(.2,.8,.2,1)" }} />}
      </svg>
      <span className="display absolute inset-0 grid place-items-center text-2xl font-bold">{children}</span>
    </div>
  );
}
