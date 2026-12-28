import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import { Allowance, PortalHead, SiteBadge } from "@/components/site/portal-ui";
import { Notice } from "@/components/site/fields";
import { requireAccount } from "@/lib/account-auth";
import { listSites } from "@/lib/accounts";
import { clientState } from "@/lib/clients";
import { questionsThisMonth } from "@/lib/limits";

export const metadata = { title: "Your websites" };
export default async function Portal({ searchParams }: { searchParams: Promise<{ removed?: string }> }) {
  const account = await requireAccount();
  const sites = await listSites(account.id);
  const { removed } = await searchParams;
  // A page of its own, because this one would switch to the list and hide a key that was just made.
  if (!sites.length) redirect(`/portal/websites/new${removed ? "?removed=1" : ""}`);
  const used = await Promise.all(sites.map((s) => questionsThisMonth(s.id)));
  return (
    <>
      {removed && <div className="mb-6"><Notice tone="good">Website removed. Its key no longer works.</Notice></div>}
      <PortalHead title="Your websites" note={`${account.plan.name} plan: ${sites.length} of ${account.plan.maxSites} ${account.plan.maxSites === 1 ? "website" : "websites"} used`}>
        {sites.length < account.plan.maxSites
          ? <Link href="/portal/websites/new" className="btn btn-main"><Plus size={20} aria-hidden />Add website</Link>
          : <Link href="/portal/plan" className="btn btn-plain">Get more websites</Link>}
      </PortalHead>
      <ul className="grid gap-5 xl:grid-cols-2">
        {sites.map((site, i) => {
          const state = clientState(site);
          return (
            <li key={site.id} className="card group relative flex flex-col overflow-hidden transition-shadow hover:shadow-[0_18px_40px_-22px_rgb(20_22_29/0.5)]">
              <div className="flex items-center gap-2 border-b border-line bg-paper px-5 py-3"><span aria-hidden className="flex gap-1.5">{[0, 1, 2].map((d) => <span key={d} className="size-2.5 rounded-full bg-edge/50" />)}</span><p className="min-w-0 truncate rounded-full bg-white px-4 py-1 text-soft">{site.domains[0]}</p></div>
              <div className="flex flex-1 flex-col p-6">
                <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="min-w-0 break-words text-2xl font-bold">{site.name}</h2><SiteBadge state={state} /></div>
                <div className="my-7"><Allowance used={used[i]!} limit={site.monthlyLimit} /></div>
                <Link href={`/portal/websites/${site.id}`} className="btn btn-plain mt-auto w-full after:absolute after:inset-0">{state === "waiting" ? "Finish setup" : "Manage"}<span className="sr-only"> {site.name}</span><ArrowRight size={20} aria-hidden className="transition-transform group-hover:translate-x-1" /></Link>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
