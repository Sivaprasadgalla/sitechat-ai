import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/site/fields";
import { currentAccount } from "@/lib/account-auth";
import { LoginForm } from "../forms";

export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ changed?: string; deleted?: string }> }) {
  if (await currentAccount()) redirect("/portal");
  const { changed, deleted } = await searchParams;
  return (
    <>
      <h1 className="text-5xl font-extrabold">Sign in</h1>
      <p className="mt-4 text-lg text-soft">New here? <Link href="/register" className="link">Create a free account</Link></p>
      {changed && <div className="mt-6"><Notice tone="good">Password changed. Sign in with the new one.</Notice></div>}
      {deleted && <div className="mt-6"><Notice tone="good">Your account and its licence keys are deleted.</Notice></div>}
      <div className="mt-8"><LoginForm /></div>
    </>
  );
}
