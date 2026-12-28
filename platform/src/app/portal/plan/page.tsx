import { PlanButton } from "@/components/site/portal-forms";
import { PortalHead } from "@/components/site/portal-ui";
import { Notice } from "@/components/site/fields";
import { PlanFacts, PlanPrice } from "@/components/site/plan-card";
import { requireAccount } from "@/lib/account-auth";
import { listPlans } from "@/lib/plans";

export const metadata = { title: "Plan" };
export default async function Plan() {
  const account = await requireAccount();
  const others = (await listPlans()).filter((p) => p.id !== account.planId);
  const wanted = others.find((p) => p.id === account.requestedPlanId);
  return (
    <>
      <PortalHead title="Your plan" />
      <div role="status">{wanted && <div className="mb-6"><Notice tone="good">You asked for {wanted.name}. We will write to {account.email} about payment, then switch it on. Nothing has been charged.</Notice></div>}</div>
      <section className="grid gap-x-10 rounded-3xl bg-sun p-7 sm:grid-cols-2 sm:p-9"><div><h2 className="text-3xl font-bold">{account.plan.name}</h2><p className="mt-1">Your current plan</p>{account.plan.priceInr !== 0 && <PlanPrice plan={account.plan} />}</div><PlanFacts plan={account.plan} /></section>
      <h2 className="mb-4 mt-10 text-2xl font-bold">Other plans</h2>
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {others.map((plan) => (
          <li key={plan.id} className="card flex flex-col p-7"><h3 className="text-2xl font-bold">{plan.name}</h3><p className="text-soft">{plan.tagline}</p><PlanPrice plan={plan} /><PlanFacts plan={plan} />
            <div className="mt-auto pt-6"><PlanButton planId={plan.id} name={plan.name} requested={plan.id === account.requestedPlanId} /></div></li>
        ))}
      </ul>
      <p className="mt-6 text-soft">There is no online payment yet. Asking for a plan does not charge you.</p>
    </>
  );
}
