import Link from "next/link";
import { redirect } from "next/navigation";
import { Checkout } from "@/components/site/checkout";
import { Notice } from "@/components/site/fields";
import { PlanFacts } from "@/components/site/plan-card";
import { PortalHead } from "@/components/site/portal-ui";
import { requireAccount } from "@/lib/account-auth";
import { LIVE } from "@/lib/accounts";
import { canPayOnline, checkoutProblem, getSubscription, testMode } from "@/lib/billing";
import { getPlan, rupees } from "@/lib/plans";

export const metadata = { title: "Pay for your plan" };
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const account = await requireAccount();
  const plan = await getPlan(String((await searchParams).plan ?? ""));
  if (!plan?.visible || !plan.priceInr || !(await canPayOnline())) redirect("/portal/plan");
  const [current, problem] = await Promise.all([getSubscription(account.subscriptionId), checkoutProblem(account, plan)]);
  const paying = current && LIVE.includes(current.status);
  if (paying && current.planId === plan.id) redirect("/portal/plan");
  const price = rupees(plan.priceInr);
  return (
    <>
      <p className="mb-4"><Link href="/portal/plan" className="link">Back to plans</Link></p>
      <PortalHead title={`Get ${plan.name}`} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="rounded-3xl bg-sun p-7"><h2 className="text-2xl font-bold">{plan.name} plan</h2><PlanFacts plan={plan} /><p className="mt-5 border-t border-ink/20 pt-5">Your licence key stays the same. The new limits apply as soon as the payment goes through.</p></section>
        <section className="card p-7">
          <h2 className="text-2xl font-bold">Your payment</h2>
          <dl className="my-5 space-y-3 text-lg"><div className="flex justify-between gap-4"><dt>Today</dt><dd className="font-bold">{price}</dd></div><div className="flex justify-between gap-4"><dt>Then every month</dt><dd className="font-bold">{price}</dd></div></dl>
          {problem ? <Notice tone="bad">{problem}</Notice> : (
            <>
              <ul className="mb-6 list-disc space-y-2 pl-5 text-soft">
                <li>It renews by itself each month until you cancel. Cancel any time on the Plan page.</li>
                <li>After you cancel, the plan stays on until the month you paid for ends.</li>
                {paying && <li className="font-semibold text-ink">Your {account.plan.name} plan ends today and its monthly payments stop. The days left on it are not refunded.</li>}
                <li>Razorpay takes the payment by UPI or card. We never see your card or bank details.</li>
              </ul>
              {testMode() && <p className="mb-4 rounded-xl bg-sun p-4 font-semibold">Test mode. No real money is taken.</p>}
              <Checkout planId={plan.id} planName={plan.name} price={price} name={account.name} email={account.email} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
