import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { PageHead, StateBadge, UsageMeter, number } from "@/components/admin-ui";
import { NumberTicker } from "@/components/ui/number-ticker";
import { UsageChart } from "@/components/usage-chart";
import { requireAdmin } from "@/lib/auth";
import { listAccounts } from "@/lib/accounts";
import { dailyUsage, listClients } from "@/lib/clients";

export const metadata = { title: "Overview" };

export default async function Overview() {
  await requireAdmin();
  const [clients, usage, accounts] = await Promise.all([listClients(), dailyUsage(30), listAccounts()]);
  const requests = accounts.filter((a) => a.requestedPlanId).length;
  const sum = (key: "questions" | "answered" | "errors" | "inputTokens" | "outputTokens") => usage.reduce((n, d) => n + d[key], 0);
  const questions = sum("questions");
  const stats = [
    { label: "Active clients", value: clients.filter((c) => c.state === "active").length, note: `${number(clients.length)} in total` },
    { label: "Sign-ups", value: accounts.length, note: requests ? `${number(requests)} waiting for a paid plan` : "No plan requests waiting" },
    { label: "Questions, 30 days", value: questions, note: questions ? `${Math.round((sum("answered") / questions) * 100)}% answered from the site` : "None yet" },
    { label: "AI tokens, 30 days", value: sum("inputTokens") + sum("outputTokens"), note: `${number(sum("errors"))} failed AI requests` },
  ];
  const attention = clients.filter((c) => c.state !== "active" || c.used >= c.monthlyLimit * 0.8);
  return (
    <>
      <PageHead title="Overview"><Link href="/admin/clients/new" className="btn btn-main">Add client</Link></PageHead>
      {requests > 0 && (
        <Link href="/admin/accounts" className="group mb-6 flex min-h-14 items-center justify-between gap-4 rounded-xl bg-sun px-5 py-3 font-semibold">
          {requests === 1 ? "1 person has asked for a paid plan" : `${number(requests)} people have asked for a paid plan`}<span className="flex items-center gap-2 text-sm">Review<ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
        </Link>
      )}
      <dl className="card mb-6 grid overflow-hidden sm:grid-cols-2 xl:grid-cols-4 [&>div]:border-line max-sm:[&>div+div]:border-t sm:[&>div:nth-child(even)]:border-l sm:max-xl:[&>div:nth-child(n+3)]:border-t xl:[&>div+div]:border-l">
        {stats.map((s) => (
          <div key={s.label} className="p-5">
            <dt className="text-sm text-soft">{s.label}</dt>
            <dd className="mt-2 text-4xl font-semibold tracking-tight"><NumberTicker value={s.value} /></dd>
            <dd className="mt-1 text-sm text-soft">{s.note}</dd>
          </div>
        ))}
      </dl>
      <UsageChart data={usage} />
      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold">Needs attention</h2>
        {attention.length === 0 ? (
          <p className="card p-5 text-sm text-soft">{clients.length ? "Every client is connected and within its limit." : "Add your first client to get a licence key for their site."}</p>
        ) : (
          <ul className="card divide-y divide-line">
            {attention.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-paper">
                <Link href={`/admin/clients/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                <div className="flex flex-wrap items-center gap-4"><StateBadge state={c.state} /><UsageMeter used={c.used} limit={c.monthlyLimit} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
