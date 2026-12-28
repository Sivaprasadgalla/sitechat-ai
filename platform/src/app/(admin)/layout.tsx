import { Nav } from "@/components/nav";
import { requireAdmin } from "@/lib/auth";
import { logout } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="md:grid md:min-h-screen md:grid-cols-[232px_1fr]">
      <aside className="flex flex-col gap-3 bg-side p-3 text-white md:sticky md:top-0 md:h-screen md:gap-6 md:p-4">
        <p className="px-3 pt-1 text-base font-semibold md:pt-2">SiteChat AI</p>
        <Nav />
        <div className="flex items-center justify-between gap-2 px-3 text-xs text-white/70 md:mt-auto md:block md:pb-2">
          <p className="truncate" title={admin.email}>{admin.email}</p>
          <form action={logout}><button className="min-h-9 text-white underline-offset-4 hover:underline">Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-10 md:py-9"><div className="mx-auto max-w-5xl">{children}</div></main>
    </div>
  );
}
