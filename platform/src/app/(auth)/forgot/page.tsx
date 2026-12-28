import Link from "next/link";
import { emailReady, supportEmail } from "@/lib/email";
import { ForgotForm } from "../forms";

export const metadata = { title: "Reset your password" };
export const dynamic = "force-dynamic";
export default function Forgot() {
  const contact = supportEmail();
  return (
    <>
      <h1 className="text-5xl font-extrabold">Reset your password</h1>
      {emailReady() ? (
        <><p className="mt-4 text-lg text-soft">Enter your email and we will send you a link.</p><div className="mt-8"><ForgotForm /></div></>
      ) : (
        <p className="card mt-6 p-6 text-lg">{contact ? <>Write to <a className="link" href={`mailto:${contact}`}>{contact}</a> from the email address on your account. We will send you a reset link.</> : "Contact the person who gave you SiteChat AI. They can make a reset link for you."}</p>
      )}
      <p className="mt-6"><Link href="/login" className="link">Back to sign in</Link></p>
    </>
  );
}
