"use client";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export type PlanView = { id: string; name: string; tagline: string; price: string; paid: boolean; questions: number; sites: number; perMinute: number };
const VOLUMES = [50, 100, 250, 500, 1000, 1500, 2000, 3000, 5000, 10000];
const n = (v: number) => new Intl.NumberFormat("en-IN").format(v);

/** The marker moves to the smallest plan that covers what you set. */
export function PlanPicker({ plans }: { plans: PlanView[] }) {
  const still = useReducedMotion();
  const [volume, setVolume] = useState(4);
  const [sites, setSites] = useState(1);
  const need = VOLUMES[volume]!;
  const fit = plans.find((p) => p.questions >= need && p.sites >= sites);
  return (
    <>
      <div className="grid gap-x-14 gap-y-8 rounded-3xl bg-paper p-6 sm:p-9 md:grid-cols-2">
        <div><p className="text-lg">Questions a month, for each website</p><p className="display mt-1 text-4xl font-bold">{n(need)}</p>
          <Slider label="Questions a month, for each website" value={volume} min={0} max={VOLUMES.length - 1} onChange={setVolume} valueText={`${n(need)} questions`} /></div>
        <div><p className="text-lg">Websites</p><p className="display mt-1 text-4xl font-bold">{sites}</p>
          <Slider label="Websites" value={sites} min={1} max={12} onChange={setSites} valueText={`${sites} ${sites === 1 ? "website" : "websites"}`} /></div>
        <p role="status" className="text-lg font-semibold md:col-span-2">{fit ? `${fit.name} covers this.` : "This is more than our plans cover. Choose the largest one and tell us what you need."}</p>
      </div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const on = p.id === fit?.id;
          return (
            <li key={p.id} className={cn("relative isolate flex flex-col rounded-3xl p-7", !on && "ring-1 ring-line")}>
              {on && <motion.span layoutId="fit" aria-hidden className="absolute inset-0 -z-10 rounded-3xl bg-sun" transition={still ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 30 }} />}
              <h2 className="text-2xl font-bold">{p.name}</h2>
              <p className={cn("mt-1 min-h-14", !on && "text-soft")}>{p.tagline}</p>
              <p className="mt-5"><span className="display text-5xl font-extrabold">{p.price}</span>{p.paid && <span> a month</span>}</p>
              <ul className="mt-6 space-y-2.5">
                {[p.sites === 1 ? "1 website" : `${n(p.sites)} websites`, `${n(p.questions)} questions a month${p.sites === 1 ? "" : " for each"}`, `Up to ${n(p.perMinute)} questions a minute`].map((f) => <li key={f} className="flex gap-2.5"><Check size={20} className="mt-0.5 shrink-0" aria-hidden />{f}</li>)}
              </ul>
              <div className="mt-auto pt-8"><Link href={p.id === "free" ? "/register" : `/register?plan=${p.id}`} className={cn("btn w-full", on ? "bg-ink text-white hover:bg-black" : "btn-plain")}>{p.id === "free" ? "Start free" : `Choose ${p.name}`}</Link></div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
