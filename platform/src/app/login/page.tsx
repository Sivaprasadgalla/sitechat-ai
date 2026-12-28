import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { LoginForm } from "./form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  if (await currentAdmin()) redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-5 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in to SiteChat AI</h1>
      {(await searchParams).changed && <p role="status" className="mt-2 text-sm text-brand-dark">Password changed. Sign in with the new one.</p>}
      <LoginForm />
    </main>
  );
}
