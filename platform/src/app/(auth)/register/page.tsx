import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account-auth";
import { canPayOnline } from "@/lib/billing";
import { getPlan, priceLabel } from "@/lib/plans";
import { RegisterForm } from "../forms";

export const metadata = { title: "Create your account" };
export default async function Register({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  if (await currentAccount()) redirect("/portal");
  const [free, wanted] = await Promise.all([getPlan("free"), getPlan(String((await searchParams).plan ?? ""))]);
  const paid = wanted?.visible && wanted.id !== "free" ? wanted : null;
  const online = Boolean(paid?.priceInr) && (await canPayOnline());
  return (
    <>
      <h1 className="text-5xl font-extrabold">Create your account</h1>
      <p className="mt-4 text-lg text-soft">
        {paid && online
          ? `Next you pay for ${paid.name}, ${priceLabel(paid)} a month. You can also stop there and stay on the Free plan.`
          : paid
          ? `You start on the Free plan right away. We then contact you to set up ${paid.name}${paid.priceInr ? ` (${priceLabel(paid)} a month)` : ""}.`
          : `Get a licence key and the WordPress plugin straight away. ${free ? `Free for ${free.monthlyQuestions} questions a month.` : ""}`}
      </p>
      <div className="mt-8"><RegisterForm plan={paid?.id} /></div>
      <p className="mt-6">Already have an account? <Link href="/login" className="link">Sign in</Link></p>
    </>
  );
}
