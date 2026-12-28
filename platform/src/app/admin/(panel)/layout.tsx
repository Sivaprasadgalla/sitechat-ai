import { Search } from "lucide-react";
import Link from "next/link";
import { AdminMenu, MobileNav, Nav } from "@/components/nav";
import { Mark } from "@/components/site/theme";
import { Toaster } from "@/components/ui/sonner";
import { listAccounts } from "@/lib/accounts";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const requests = (await listAccounts()).filter((a) => a.requestedPlanId).length;
  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[248px_1fr]">
      <a href="#main" className="skip">Skip to main content</a>
      <aside className="dark-area sticky top-0 hidden h-screen flex-col gap-7 overflow-y-auto bg-side p-4 text-white lg:flex">
        <Link href="/admin" className="flex min-h-11 items-center gap-2.5 px-2 text-lg font-semibold"><Mark size={28} light />SiteChat AI</Link>
        <Nav requests={requests} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white px-4 py-2.5 lg:px-8">
          <MobileNav requests={requests} />
          <form action="/admin/clients" role="search" className="relative max-w-md flex-1">
            <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
            <input name="q" placeholder="Search clients" aria-label="Search clients" className="field min-h-11 !pl-9" />
          </form>
          <div className="ml-auto"><AdminMenu email={admin.email} /></div>
        </header>
        <main id="main" className="px-4 py-7 lg:px-8 lg:py-9"><div className="mx-auto max-w-6xl">{children}</div></main>
      </div>
      <Toaster />
    </div>
  );
}
