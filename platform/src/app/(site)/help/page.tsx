import type { Metadata } from "next";
import Link from "next/link";
import { SetupSteps } from "@/components/site/portal-forms";
import { Faq } from "@/components/site/faq";
import { supportEmail } from "@/lib/email";

export const metadata: Metadata = { title: "Setup guide and help", description: "Install the SiteChat AI WordPress plugin, connect your licence key, and fix common problems." };

const FIXES = [
  ["“This licence is not registered for…”", "The key belongs to another address. Open the website in your portal and add this address under Settings."],
  ["“This licence key is not valid.”", "Part of the key may be missing, or a newer key has replaced it. Make a new key in your portal and paste it again."],
  ["The chat gives the wrong answer", "Check what your page says first, because the chat repeats it. After a big change, open SiteChat AI → Content and read the site again."],
  ["The chat says it couldn’t find something", "Make sure that page type is ticked under SiteChat AI → Content, and that the page is public."],
  ["I can’t see the chat on my site", "It shows only to you until you turn it on from SiteChat AI → Overview. If you use a caching plugin, clear its cache."],
] as const;

export default function Help() {
  const contact = supportEmail();
  return (
    <div className="mx-auto max-w-7xl px-5 py-14 sm:py-20 lg:px-8">
      <h1 className="text-5xl font-extrabold sm:text-7xl">Setup guide</h1>
      <p className="mt-6 max-w-2xl text-xl text-soft">You need a WordPress website you can add plugins to, and a licence key. <Link href="/register" className="link">Get a key</Link> first if you don’t have one.</p>
      <div className="mt-14 max-w-3xl rounded-3xl bg-paper p-6 sm:p-10"><h2 className="mb-8 text-3xl font-bold">Four steps</h2><SetupSteps guide /></div>
      <section className="mt-24 grid gap-8 lg:grid-cols-[1fr_1.8fr]"><h2 className="text-4xl font-bold">If something isn’t working</h2><div><Faq items={FIXES} />{contact && <p className="mt-8 text-lg">Still stuck? Write to <a href={`mailto:${contact}`} className="link">{contact}</a>.</p>}</div></section>
    </div>
  );
}
