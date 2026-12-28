import Link from "next/link";
import { PageHead, StateBadge, UsageMeter, number } from "@/components/ui";
import { UsageChart } from "@/components/usage-chart";
import { requireAdmin } from "@/lib/auth";
import { dailyUsage, listClients } from "@/lib/clients";

export const metadata = { title: "Overview" };

export default async function Overview() {
  await requireAdmin();
  const [clients, usage] = await Promise.all([listClients(), dailyUsage(30)]);
  const sum = (key: "questions" | "answered" | "errors" | "inputTokens" | "outputTokens") => usage.reduce((n, d) => n + d[key], 0);
  const questions = sum("questions");
  const stats = [
    { label: "Active clients", value: number(clients.filter((c) => c.state === "active").length), note: `${number(clients.length)} in total` },
    { label: "Questions, 30 days", value: number(questions), note: questions ? `${Math.round((sum("answered") / questions) * 100)}% answered from the site` : "None yet" },
    { label: "AI tokens, 30 days", value: number(sum("inputTokens") + sum("outputTokens")), note: `${number(sum("errors"))} failed AI requests` },
  ];
  const attention = clients.filter((c) => c.state !== "active" || c.used >= c.monthlyLimit * 0.8);
  return (
    <>
      <PageHead title="Overview"><Link href="/clients/new" className="btn btn-main">Add client</Link></PageHead>
      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card p-5">
            <dt className="text-sm text-soft">{s.label}</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight">{s.value}</dd>
            <dd className="mt-1 text-sm text-soft">{s.note}</dd>
          </div>
        ))}
      </dl>
      <UsageChart data={usage} />
      <section className="mt-6">
        <h2 className="mb-3 font-medium">Needs attention</h2>
        {attention.length === 0 ? (
          <p className="card p-5 text-sm text-soft">{clients.length ? "Every client is connected and within its limit." : "Add your first client to get a licence key for their site."}</p>
        ) : (
          <ul className="card divide-y divide-line">
            {attention.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                <div className="flex flex-wrap items-center gap-4"><StateBadge state={c.state} /><UsageMeter used={c.used} limit={c.monthlyLimit} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
