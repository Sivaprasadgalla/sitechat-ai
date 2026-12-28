import { Download } from "lucide-react";
import Link from "next/link";
import { AccountMenu, PortalNav } from "@/components/site/portal-nav";
import { VerifyBanner } from "@/components/site/resend";
import { Logo, SiteTheme } from "@/components/site/theme";
import { requireAccount } from "@/lib/account-auth";
import { listSites } from "@/lib/accounts";
import { emailReady } from "@/lib/email";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const account = await requireAccount();
  const sites = (await listSites(account.id)).length;
  const { plan } = account;
  return (
    <SiteTheme className="bg-paper pb-24 lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="flex items-center justify-between gap-4 px-5 py-2.5 lg:px-8">
          <Logo href="/portal" />
          <div className="flex items-center gap-3">
            <a href="/downloads/sitechat-ai.zip" download className="btn btn-plain max-sm:hidden"><Download size={19} aria-hidden />Download plugin</a>
            <AccountMenu name={account.name} email={account.email} />
          </div>
        </div>
      </header>
      <div className="lg:grid lg:grid-cols-[264px_1fr]">
        <aside className="lg:sticky lg:top-[69px] lg:flex lg:h-[calc(100vh-69px)] lg:flex-col lg:border-r lg:border-line lg:bg-white lg:p-4">
          <PortalNav />
          <div className="mt-auto hidden rounded-2xl bg-sun p-5 lg:block">
            <p className="display text-xl font-bold">{plan.name} plan</p>
            <p className="mt-1">{sites} of {plan.maxSites} {plan.maxSites === 1 ? "website" : "websites"} used</p>
            <Link href="/portal/plan" className="mt-3 flex min-h-11 items-center font-semibold underline underline-offset-4">See all plans</Link>
          </div>
        </aside>
        <main id="main" className="min-w-0 px-5 py-8 lg:px-12 lg:py-12"><div className="mx-auto max-w-5xl">
          {emailReady() && !account.emailVerifiedAt && <VerifyBanner email={account.email} />}
          {children}
        </div></main>
      </div>
    </SiteTheme>
  );
}
