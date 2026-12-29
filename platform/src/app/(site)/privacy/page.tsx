import type { Metadata } from "next";
import { supportEmail } from "@/lib/email";

export const metadata: Metadata = { title: "Privacy", description: "What SiteChat AI stores about account holders and website visitors." };

export default function Privacy() {
  const contact = supportEmail();
  return (
    <div className="mx-auto max-w-3xl space-y-10 px-5 py-14 text-lg sm:py-20 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-6">
      <h1 className="text-5xl font-extrabold sm:text-7xl">Privacy</h1>
      <section><h2>If you have an account</h2><p>We store:</p>
        <ul><li>your name and email address, and a scrambled form of your password that we can’t read back</li><li>your website’s name and address, and its WordPress and plugin versions</li><li>how many questions its visitors asked each day, without the questions themselves</li><li>a list of changes made to your account</li><li>if you pay online, the date, amount and reference of each payment</li></ul></section>
      <section><h2>If you use a chat on someone’s website</h2>
        <p>Your message, up to six earlier messages from the same chat, and matching parts of that website are sent through our service to Google Gemini, which writes the reply. We don’t store your messages. The website owner can choose to keep chats on their own site.</p>
        {/* True while the shared key is on Google's free tier. Remove the second sentence after moving to a paid key. */}
        <p className="mt-3">Google handles this text under its <a className="link" href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a>. On its free service, Google may use the text to improve its products, so please don’t type anything private into a chat.</p></section>
      <section><h2>Paying online</h2><p>Razorpay takes the payment. We send it your name and email address, and it asks you for your card or UPI details. We never see those details. Razorpay handles them under its <a className="link" href="https://razorpay.com/privacy/">privacy policy</a>, and its payment window may set its own cookies.</p></section>
      <section><h2>Cookies</h2><p>We use one cookie to keep you signed in. There is no advertising or tracking on this site. We also keep a scrambled form of your internet address for a short time, to stop repeated sign-in attempts.</p></section>
      <section><h2>Deleting your data</h2><p>Open Account in your portal and choose Delete my account. This removes your account, websites, keys and usage history straight away. The list of changes keeps your email address until we clear it, and so do our records of payments you made.{contact && <> To have that removed too, write to <a className="link" href={`mailto:${contact}`}>{contact}</a>.</>}</p></section>
    </div>
  );
}
