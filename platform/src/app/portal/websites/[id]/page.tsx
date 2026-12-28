import Link from "next/link";
import { notFound } from "next/navigation";
import { ConnectionWatch, EditWebsiteForm, KeyControls, RemoveWebsite, SetupSteps } from "@/components/site/portal-forms";
import { Allowance, PortalHead, SiteBadge } from "@/components/site/portal-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UsageChart } from "@/components/usage-chart";
import { dateTime } from "@/components/admin-ui";
import { requireAccount } from "@/lib/account-auth";
import { getSite } from "@/lib/accounts";
import { clientState, dailyUsage } from "@/lib/clients";
import { questionsThisMonth } from "@/lib/limits";

export const metadata = { title: "Website" };
export default async function Website({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAccount();
  const site = await getSite(account.id, (await params).id);
  if (!site) notFound();
  const [used, usage] = await Promise.all([questionsThisMonth(site.id), dailyUsage(30, site.id)]);
  const state = clientState(site);
  return (
    <>
      <p className="mb-4"><Link href="/portal" className="link">Back to your websites</Link></p>
      <PortalHead title={site.name} note={site.domains.join(", ")}><SiteBadge state={state} /></PortalHead>
      <Tabs defaultValue="overview">
        <TabsList aria-label={site.name}><TabsTrigger value="overview">{state === "waiting" ? "Setup" : "Overview"}</TabsTrigger><TabsTrigger value="key">Licence key</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger></TabsList>
        <TabsContent value="overview">
          <ConnectionWatch connected={state !== "waiting"} />
          {state === "waiting" ? <Panel title="Finish setting up"><SetupSteps /></Panel> : (
            <>
              <Panel title="This month"><Allowance used={used} limit={site.monthlyLimit} />
                <p className="mt-6 border-t border-line pt-5 text-soft">Last seen {dateTime(site.lastSeenAt)}{site.pluginVersion && `, plugin ${site.pluginVersion} on WordPress ${site.wpVersion}`}.</p></Panel>
              <UsageChart data={usage} />
            </>
          )}
        </TabsContent>
        <TabsContent value="key"><KeyControls id={site.id} hint={site.licenseHint} connected={state === "active"} /></TabsContent>
        <TabsContent value="settings">
          <Panel title="Name and address"><EditWebsiteForm id={site.id} name={site.name} domains={site.domains.join(", ")} /></Panel>
          {site.active && <Panel title="Remove this website"><p className="mb-5">The key stops working and the chat stops answering.</p><RemoveWebsite id={site.id} name={site.name} /></Panel>}
        </TabsContent>
      </Tabs>
    </>
  );
}
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card p-6 sm:p-8"><h2 className="mb-5 text-2xl font-bold">{title}</h2>{children}</section>;
}
