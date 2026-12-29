import { PlanForm } from "@/components/account-forms";
import { PageHead } from "@/components/admin-ui";
import { requireAdmin } from "@/lib/auth";
import { listPlans } from "@/lib/plans";

export const metadata = { title: "Plans" };
export default async function Plans() {
  await requireAdmin();
  return (
    <>
      <PageHead title="Plans" note="Shown on your pricing page. New limits apply when you next set someone’s plan, not to people already on it. People paying online keep their old price." />
      <div className="space-y-5">{(await listPlans(true)).map((plan) => <PlanForm key={plan.id} plan={plan} />)}</div>
    </>
  );
}
