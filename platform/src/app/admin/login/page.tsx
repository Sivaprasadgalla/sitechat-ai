import Link from "next/link";
import { redirect } from "next/navigation";
import { Mark } from "@/components/site/theme";
import { currentAdmin } from "@/lib/auth";
import { LoginForm } from "./form";

export const metadata = { title: "Admin sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  if (await currentAdmin()) redirect("/admin");
  const { changed } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between bg-side p-12 text-white lg:flex">
        <p className="flex items-center gap-3 text-xl font-semibold"><Mark light />SiteChat AI</p>
        <p className="max-w-lg text-6xl font-semibold leading-[1.05] tracking-tight">Clients, plans and usage in <span className="whitespace-nowrap bg-sun px-2 text-ink">one place</span></p>
        <p className="text-white/75">For the team that runs SiteChat AI.</p>
      </div>
      <div className="flex flex-col justify-center bg-white px-5 py-12"><div className="mx-auto w-full max-w-sm">
        <span className="lg:hidden"><Mark size={40} /></span>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight lg:mt-0">Admin sign in</h1>
        <p className="mt-2 text-soft">Looking for your websites? <Link href="/login" className="font-medium text-brand underline underline-offset-4">Go to the client portal</Link></p>
        {changed && <p role="status" className="mt-4 rounded-lg bg-brand-tint p-3 text-sm text-brand-dark">Password changed. Sign in with the new one.</p>}
        <LoginForm />
      </div></div>
    </main>
  );
}
