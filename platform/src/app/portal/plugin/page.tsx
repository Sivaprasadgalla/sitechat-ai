import Link from "next/link";
import { PortalHead } from "@/components/site/portal-ui";
import { SetupSteps } from "@/components/site/portal-forms";
import { requireAccount } from "@/lib/account-auth";
import release from "@/plugin-release.json";

export const metadata = { title: "Plugin" };
export default async function Plugin() {
  await requireAccount();
  return (
    <>
      <PortalHead title="WordPress plugin" note={`Version ${release.version}. Works with WordPress ${release.requires} or newer and PHP ${release.requires_php} or newer.`} />
      <section className="card p-6 sm:p-8"><h2 className="mb-6 text-2xl font-bold">Install it</h2><SetupSteps /></section>
      <section className="card mt-6 p-6 sm:p-8">
        <h2 className="text-2xl font-bold">Updates</h2>
        <p className="mt-3">New versions appear on the <b>Plugins</b> page in WordPress, like any other plugin. Your settings stay as they are.</p>
        <p className="mt-3">Need more detail? <Link href="/help" className="link">Read the setup guide</Link>.</p>
      </section>
    </>
  );
}
