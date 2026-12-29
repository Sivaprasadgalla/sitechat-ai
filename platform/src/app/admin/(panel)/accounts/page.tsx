import { AccountControls } from "@/components/account-forms";
import { PageHead, date } from "@/components/admin-ui";
import type { Subscription } from "@/db/schema";
import { LIVE, listAccounts } from "@/lib/accounts";
import { requireAdmin } from "@/lib/auth";
import { listPlans, priceLabel, rupees } from "@/lib/plans";

function payingText(row: Subscription | null) {
  if (!row) return "";
  const until = row.paidUntil ? date(row.paidUntil) : "the month ends";
  const text = row.cancelAtEnd ? `Cancelled. Paid until ${until}` : row.status === "pending" ? "Last online payment failed. Razorpay is trying again" : `Pays ${rupees(row.priceInr)} online every month. Next on ${until}`;
  return `${text}${row.test ? " (test)" : ""}`;
}

export const metadata = { title: "Sign-ups" };
export default async function Accounts({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = String((await searchParams).q ?? "").trim().toLowerCase();
  const [all, plans] = await Promise.all([listAccounts(), listPlans(true)]);
  const rows = all.filter((a) => !q || a.name.toLowerCase().includes(q) || a.email.includes(q)).slice(0, 100);
  const options = plans.map((p) => ({ id: p.id, name: p.name }));
  return (
    <>
      <PageHead title="Sign-ups" note="People who registered on your website. Plan requests come first." />
      <form className="mb-4 flex gap-2"><input name="q" defaultValue={q} placeholder="Name or email" aria-label="Search sign-ups" className="field max-w-xs" /><button className="btn btn-plain">Search</button></form>
      {rows.length === 0 ? <p className="card p-8 text-center text-sm text-soft">{all.length ? "No one matches this search." : "No one has signed up yet."}</p> : (
        <ul className="space-y-4">
          {rows.map((a) => (
            <li key={a.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-side font-semibold text-sun">{a.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><h2 className="break-words font-semibold">{a.name}</h2><p className="break-words text-sm text-soft">{a.email}{a.emailVerifiedAt ? ", confirmed" : ""}</p></div></div>
                <p className="text-sm text-soft">{a.active ? "" : <b className="text-bad">Paused. </b>}{a.plan.name} ({priceLabel(a.plan)}), {a.sites} {a.sites === 1 ? "website" : "websites"}, joined {date(a.createdAt)}</p>
              </div>
              <AccountControls id={a.id} email={a.email} active={a.active} paying={payingText(a.paying)} canStop={Boolean(a.paying && !a.paying.cancelAtEnd && LIVE.includes(a.paying.status))} planId={a.planId} requested={options.find((p) => p.id === a.requestedPlanId) ?? null} plans={options} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
