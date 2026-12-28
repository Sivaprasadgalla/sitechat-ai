import { Check } from "lucide-react";
import { number } from "@/components/admin-ui";
import type { Plan } from "@/db/schema";
import { priceLabel } from "@/lib/plans";

export const PlanPrice = ({ plan }: { plan: Plan }) => (
  <p className="mt-4"><span className="display text-4xl font-bold">{priceLabel(plan)}</span>{Boolean(plan.priceInr) && <span className="text-soft"> a month</span>}</p>
);

export function PlanFacts({ plan }: { plan: Plan }) {
  const facts = [
    plan.maxSites === 1 ? "1 website" : `${number(plan.maxSites)} websites`,
    `${number(plan.monthlyQuestions)} questions a month${plan.maxSites === 1 ? "" : " for each website"}`,
    `Up to ${number(plan.perMinuteLimit)} questions a minute`,
  ];
  return <ul className="mt-4 space-y-2">{facts.map((f) => <li key={f} className="flex gap-2.5"><Check size={20} className="mt-0.5 shrink-0" aria-hidden />{f}</li>)}</ul>;
}
