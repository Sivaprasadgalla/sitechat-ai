import { notFound } from "next/navigation";
import { ClientControls, ClientForm } from "@/components/client-forms";
import { PageHead, StateBadge, UsageMeter, date, dateTime } from "@/components/admin-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UsageChart } from "@/components/usage-chart";
import { getAccount } from "@/lib/accounts";
import { requireAdmin } from "@/lib/auth";
import { clientState, dailyUsage, getClient } from "@/lib/clients";
import { availableModels } from "@/lib/gemini";
import { questionsThisMonth } from "@/lib/limits";

export const metadata = { title: "Client" };
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const client = await getClient((await params).id);
  if (!client || client.removedAt) notFound();
  const [usage, used] = await Promise.all([dailyUsage(30, client.id), questionsThisMonth(client.id)]);
  const account = client.accountId ? await getAccount(client.accountId) : null;
  const facts: [string, React.ReactNode][] = [
    ["This month", <UsageMeter key="m" used={used} limit={client.monthlyLimit} />],
    ["Licence key", <span key="k" className="font-mono">sc_…{client.licenseHint}</span>],
    ["Last seen", dateTime(client.lastSeenAt)],
    ["Website", client.siteUrl ? <a key="w" className="break-all text-brand underline" href={client.siteUrl} target="_blank" rel="noopener noreferrer">{client.siteName || client.siteUrl}</a> : "Not connected yet"],
    ["Versions", client.pluginVersion ? `Plugin ${client.pluginVersion}, WordPress ${client.wpVersion}` : "Unknown"],
    ["Client since", date(client.createdAt)],
    ...(account ? [["Portal account", `${account.email}, ${account.plan.name} plan`] as [string, React.ReactNode]] : []),
  ];
  return (
    <>
      <PageHead title={client.name} note={client.domains.join(", ")}><StateBadge state={clientState(client)} /></PageHead>
      <Tabs defaultValue="overview">
      <TabsList aria-label={client.name}><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="details">Details and limits</TabsTrigger><TabsTrigger value="access">Access</TabsTrigger></TabsList>
      <TabsContent value="overview">
      <dl className="card grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([label, value]) => <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}
      </dl>
      <UsageChart data={usage} />
      </TabsContent>
      <TabsContent value="details">
      <ClientForm models={availableModels()} client={{
        id: client.id, name: client.name, contactEmail: client.contactEmail ?? "", domains: client.domains.join(", "),
        monthlyLimit: client.monthlyLimit, perMinuteLimit: client.perMinuteLimit, model: client.model ?? "",
        expiresOn: client.expiresAt?.toISOString().slice(0, 10) ?? "", notes: client.notes ?? "", hasOwnKey: Boolean(client.geminiKeyEncrypted),
      }} />
      </TabsContent>
      <TabsContent value="access">
      <ClientControls id={client.id} name={client.name} active={client.active} />
      </TabsContent>
      </Tabs>
    </>
  );
}
