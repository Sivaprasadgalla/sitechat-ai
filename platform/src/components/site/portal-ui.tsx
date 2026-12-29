import { CircleAlert, CircleCheck, CircleDashed, CirclePause } from "lucide-react";
import { AnimatedCircularProgressBar } from "@/components/ui/animated-circular-progress-bar";
import { number } from "@/components/admin-ui";
import type { ClientState } from "@/lib/clients";

const STATES = {
  active: { label: "Connected", icon: CircleCheck, style: "bg-good-tint text-good" },
  waiting: { label: "Not connected yet", icon: CircleDashed, style: "bg-sun text-ink" },
  suspended: { label: "Paused", icon: CirclePause, style: "bg-bad-tint text-bad" },
  expired: { label: "Expired", icon: CircleAlert, style: "bg-bad-tint text-bad" },
} as const;

export function SiteBadge({ state }: { state: ClientState }) {
  const { label, icon: Icon, style } = STATES[state];
  return <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 font-semibold ${style}`}><Icon size={18} aria-hidden />{label}</span>;
}

export function Allowance({ used, limit }: { used: number; limit: number }) {
  if (limit === 0) return <p className="rounded-xl bg-bad-tint p-4 font-semibold text-bad">This website is over your plan’s limit, so its chat is paused. Choose a bigger plan, or remove another website.</p>;
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return (
    <div className="flex items-center gap-5">
      <AnimatedCircularProgressBar percent={percent}>{percent}%</AnimatedCircularProgressBar>
      <div><p className="display text-3xl font-bold">{number(used)}</p><p>of {number(limit)} questions this month</p>
        {percent >= 80 && <p className="mt-1 font-semibold text-bad">{used >= limit ? "Used up. The chat pauses until next month, or until you move to a bigger plan." : "Nearly used up for this month."}</p>}</div>
    </div>
  );
}

export function PortalHead({ title, note, children }: { title: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0"><h1 className="break-words text-4xl font-extrabold sm:text-5xl">{title}</h1>{note && <p className="mt-2 text-lg text-soft">{note}</p>}</div>
      {children}
    </div>
  );
}
