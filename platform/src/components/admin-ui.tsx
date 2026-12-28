import type { ClientState } from "@/lib/clients";
import { timeZone } from "@/lib/limits";
import { CircleCheck, CircleDashed, CirclePause, CircleX } from "lucide-react";

export const number = (n: number) => new Intl.NumberFormat("en-IN").format(n);
export const date = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: timeZone() }).format(d) : "Never";
export const dateTime = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: timeZone() }).format(d) : "Never";

const STATES = {
  active: { label: "Active", icon: CircleCheck, style: "bg-brand-tint text-brand-dark" },
  waiting: { label: "Not connected yet", icon: CircleDashed, style: "bg-paper text-soft" },
  suspended: { label: "Suspended", icon: CirclePause, style: "bg-warn-tint text-warn" },
  expired: { label: "Expired", icon: CircleX, style: "bg-bad-tint text-bad" },
} as const;

export function StateBadge({ state }: { state: ClientState }) {
  const { label, icon: Icon, style } = STATES[state];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>
      <Icon size={14} aria-hidden /> {label}
    </span>
  );
}

export function PageHead({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight break-words">{title}</h1>
        {note && <p className="mt-1.5 text-soft break-words">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function UsageMeter({ used, limit }: { used: number; limit: number }) {
  const share = limit > 0 ? Math.min(1, used / limit) : 1;
  const tone = share >= 1 ? "bg-bad" : share >= 0.8 ? "bg-[#c77700]" : "bg-brand";
  return (
    <div className="min-w-32">
      <p className="text-sm tabular-nums">
        {number(used)} <span className="text-soft">of {number(limit)}</span>
        {share >= 0.8 && <span className={share >= 1 ? "text-bad" : "text-warn"}>{share >= 1 ? " · limit reached" : " · nearly full"}</span>}
      </p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
        <div className={`grow-x h-full rounded-full ${tone}`} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}
