import { notFound } from "next/navigation";
import { ClientControls, ClientForm } from "@/components/client-forms";
import { PageHead, StateBadge, UsageMeter, date, dateTime } from "@/components/ui";
import { UsageChart } from "@/components/usage-chart";
import { requireAdmin } from "@/lib/auth";
import { clientState, dailyUsage, getClient } from "@/lib/clients";
import { availableModels } from "@/lib/gemini";
import { questionsThisMonth } from "@/lib/limits";

export const metadata = { title: "Client" };
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const client = await getClient((await params).id);
  if (!client) notFound();
  const [usage, used] = await Promise.all([dailyUsage(30, client.id), questionsThisMonth(client.id)]);
  const facts: [string, React.ReactNode][] = [
    ["This month", <UsageMeter key="m" used={used} limit={client.monthlyLimit} />],
    ["Licence key", <span key="k" className="font-mono">sc_…{client.licenseHint}</span>],
    ["Last seen", dateTime(client.lastSeenAt)],
    ["Website", client.siteUrl ? <a key="w" className="break-all text-brand underline" href={client.siteUrl} target="_blank" rel="noopener noreferrer">{client.siteName || client.siteUrl}</a> : "Not connected yet"],
    ["Versions", client.pluginVersion ? `Plugin ${client.pluginVersion}, WordPress ${client.wpVersion}` : "Unknown"],
    ["Client since", date(client.createdAt)],
  ];
  return (
    <>
      <PageHead title={client.name} note={client.domains.join(", ")}><StateBadge state={clientState(client)} /></PageHead>
      <dl className="card mb-6 grid gap-x-6 gap-y-5 p-5 sm:grid-cols-3">
        {facts.map(([label, value]) => <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}
      </dl>
      <UsageChart data={usage} />
      <h2 className="mb-3 mt-8 font-medium">Details and limits</h2>
      <ClientForm models={availableModels()} client={{
        id: client.id, name: client.name, contactEmail: client.contactEmail ?? "", domains: client.domains.join(", "),
        monthlyLimit: client.monthlyLimit, perMinuteLimit: client.perMinuteLimit, model: client.model ?? "",
        expiresOn: client.expiresAt?.toISOString().slice(0, 10) ?? "", notes: client.notes ?? "", hasOwnKey: Boolean(client.geminiKeyEncrypted),
      }} />
      <h2 className="mb-3 mt-8 font-medium">Access</h2>
      <ClientControls id={client.id} name={client.name} active={client.active} />
    </>
  );
}
