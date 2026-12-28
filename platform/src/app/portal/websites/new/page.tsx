import Link from "next/link";
import { AddWebsiteForm } from "@/components/site/portal-forms";
import { PortalHead } from "@/components/site/portal-ui";
import { Notice } from "@/components/site/fields";
import { requireAccount } from "@/lib/account-auth";
import { listSites } from "@/lib/accounts";

export const metadata = { title: "Add a website" };
export default async function NewWebsite({ searchParams }: { searchParams: Promise<{ removed?: string }> }) {
  const account = await requireAccount();
  const first = !(await listSites(account.id)).length;
  const { removed } = await searchParams;
  return (
    <>
      <div>
        {!first && <p className="mb-4"><Link href="/portal" className="link">Back to your websites</Link></p>}
        {first && removed && <div className="mb-6"><Notice tone="good">Website removed. Its key no longer works.</Notice></div>}
      </div>
      <PortalHead title={first && !removed ? `Welcome, ${account.name}` : "Add a website"} note="Tell us which website the chat is for, and you get its licence key." />
      <AddWebsiteForm />
    </>
  );
}
