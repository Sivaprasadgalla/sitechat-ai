import Link from "next/link";
import { Notice } from "@/components/site/fields";
import { PlanFacts, PlanPrice } from "@/components/site/plan-card";
import { CancelPayments, PlanButton } from "@/components/site/portal-forms";
import { PortalHead } from "@/components/site/portal-ui";
import { requireAccount } from "@/lib/account-auth";
import { LIVE, getAccount, listSites } from "@/lib/accounts";
import { canPayOnline, getSubscription, listPayments, refreshOverdue } from "@/lib/billing";
import { listPlans, rupees } from "@/lib/plans";
import { date } from "@/components/admin-ui";

export const metadata = { title: "Plan" };
export default async function Plan({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { id, subscriptionId } = await requireAccount();
  await refreshOverdue(await getSubscription(subscriptionId));
  const account = (await getAccount(id))!;
  const [all, row, bills, online, sites, { paid }] = await Promise.all([listPlans(), getSubscription(account.subscriptionId), listPayments(account.id), canPayOnline(), listSites(account.id), searchParams]);
  const paying = row && (row.cancelAtEnd || LIVE.includes(row.status)) ? row : null;
  const others = all.filter((p) => p.id !== account.planId && !(paying && p.id === "free"));
  const wanted = others.find((p) => p.id === account.requestedPlanId);
  const until = paying?.paidUntil ? date(paying.paidUntil) : null;
  return (
    <>
      <PortalHead title="Your plan" />
      <div role="status" className="space-y-4 [&:not(:empty)]:mb-6">
        {paid && paying && <Notice tone="good">Payment received. {account.plan.name} is on, and {sites.length ? "your licence keys have the new limits already." : "you can add your website now."}{!sites.length && <> <Link href="/portal/websites/new" className="underline underline-offset-4">Add your website</Link></>}</Notice>}
        {wanted && <Notice tone="good">You asked for {wanted.name}. We will write to {account.email} about payment, then switch it on. Nothing has been charged.</Notice>}
      </div>
      {paying?.status === "pending" && <div className="mb-6"><Notice tone="bad">Your last monthly payment did not go through. Razorpay tries again for a few days. If it keeps failing, your account moves to Free.{paying.payUrl?.startsWith("https://") && <> <a href={paying.payUrl} className="underline underline-offset-4">Pay or change your card</a></>}</Notice></div>}
      <section className="grid gap-x-10 rounded-3xl bg-sun p-7 sm:grid-cols-2 sm:p-9">
        <div><h2 className="text-3xl font-bold">{account.plan.name}</h2><p className="mt-1">Your current plan</p>{account.plan.priceInr !== 0 && <PlanPrice plan={{ ...account.plan, priceInr: paying?.priceInr ?? account.plan.priceInr }} />}</div>
        <PlanFacts plan={account.plan} />
        {paying && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-ink/20 pt-6 sm:col-span-2">
            <p className="text-lg font-semibold">{paying.cancelAtEnd ? `Payments cancelled. ${account.plan.name} stays on until ${until ?? "the paid month ends"}, then you move to Free.` : paying.status === "pending" ? "Payment overdue" : until && `Next payment on ${until}`}</p>
            {!paying.cancelAtEnd && <CancelPayments planName={account.plan.name} until={paying.status === "active" ? until : null} />}
          </div>
        )}
        {!paying && online && Boolean(account.plan.priceInr) && <div className="mt-6 border-t border-ink/20 pt-6 sm:col-span-2"><Link href={`/portal/checkout?plan=${account.planId}`} className="btn btn-plain bg-white">Pay online every month</Link></div>}
      </section>
      {others.length > 0 && <h2 className="mb-4 mt-10 text-2xl font-bold">Other plans</h2>}
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {others.map((plan) => {
          const smaller = paying && plan.priceInr !== null && plan.priceInr < paying.priceInr;
          const crowded = sites.length > plan.maxSites;
          return (
            <li key={plan.id} className="card flex flex-col p-7"><h3 className="text-2xl font-bold">{plan.name}</h3><p className="text-soft">{plan.tagline}</p><PlanPrice plan={plan} /><PlanFacts plan={plan} />
              <div className="mt-auto pt-6">
                {smaller ? <p className="text-soft">{paying.cancelAtEnd ? `You can choose this after ${until}.` : "To move here, cancel your monthly payments first. You can choose this when your paid month ends."}</p>
                  : crowded ? <p className="text-soft">You have {sites.length} websites. Remove one or more to choose this plan.</p>
                  : online && plan.priceInr ? <Link href={`/portal/checkout?plan=${plan.id}`} className="btn btn-main w-full">Get {plan.name}</Link>
                  : plan.id === "free" ? null
                  : <PlanButton planId={plan.id} name={plan.name} requested={plan.id === account.requestedPlanId} />}
              </div></li>
          );
        })}
      </ul>
      {!online && <p className="mt-6 text-soft">Asking for a plan does not charge you. We write to you about payment first.</p>}
      {bills.length > 0 && (
        <section className="mt-10"><h2 className="mb-4 text-2xl font-bold">Payments</h2>
          <ul className="card divide-y divide-line">
            {bills.map((b) => <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4"><div><p className="font-semibold">{b.planName}, {date(b.paidAt)}</p><p className="break-all text-soft">Reference {b.id}{b.test && ", test payment"}</p></div><p className="display text-xl font-bold">{rupees(b.amountPaise / 100)}</p></li>)}
          </ul></section>
      )}
    </>
  );
}
