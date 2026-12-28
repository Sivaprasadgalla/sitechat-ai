import Link from "next/link";
import { Notice } from "@/components/site/fields";
import { verifyEmail } from "@/lib/accounts";

export const metadata = { title: "Confirm your email", referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const ok = await verifyEmail((await params).token);
  return (
    <>
      <h1 className="text-5xl font-extrabold">Confirm your email</h1>
      <div className="mt-6"><Notice tone={ok ? "good" : "bad"}>{ok ? "Your email address is confirmed. You can now get your licence key." : "This link has expired or was already used. You can ask for a new one in your portal."}</Notice></div>
      <Link href="/portal" className="btn btn-main mt-6">Open my portal</Link>
    </>
  );
}
