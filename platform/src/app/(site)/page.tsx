import { Check, FileArchive } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChooseSources, Languages, ScrollText } from "@/components/site/home-parts";
import { Stage } from "@/components/site/stage";
import { Highlighter } from "@/components/ui/highlighter";

const description = "A WordPress chat that answers visitors from your own pages and products, and links to the page each answer came from.";
export const metadata: Metadata = { title: { absolute: "SiteChat AI: a WordPress chat that answers from your own pages" }, description, openGraph: { title: "SiteChat AI", description } };

const wrap = "mx-auto max-w-7xl px-5 lg:px-8";

export default function Home() {
  return (
    <>
      <section className={`${wrap} pb-20 pt-12 sm:pt-16`}>
        <div className="grid items-end gap-x-12 gap-y-7 lg:grid-cols-[1.75fr_1fr] lg:pb-32">
          <h1 className="text-[2.75rem] font-extrabold sm:text-7xl xl:text-[5.5rem]">Your website already has <Highlighter color="var(--color-sun)" animationDuration={900} iterations={1} padding={4}>the answer</Highlighter></h1>
          <div>
            <p className="text-xl">SiteChat AI adds a chat to your WordPress site. Visitors ask, it answers from your own pages and products, and it shows them where the answer came from.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Link href="/register" className="btn btn-main">Start free</Link><Link href="/help" className="btn btn-plain">See the setup</Link></div>
          </div>
        </div>
        <div className="mt-12 lg:mt-0"><Stage /></div>
      </section>

      <section className="border-t border-line py-20 sm:py-28">
        <div className={`${wrap} rise mb-10`}><h2 className="max-w-3xl text-4xl font-bold sm:text-6xl">Asked in their words, answered in their language</h2><p className="mt-5 max-w-2xl text-xl text-soft">Your pages can stay in English. The chat replies in the language and script the visitor uses.</p></div>
        <Languages />
      </section>

      <section className="bg-paper py-20 sm:py-28">
        <div className={wrap}>
          <div className="rise mb-12"><h2 className="text-4xl font-bold sm:text-6xl">You decide what it may read</h2><p className="mt-5 max-w-2xl text-xl text-soft">Turn a source on or off here and watch the answer change. It works the same way in the plugin.</p></div>
          <ChooseSources />
        </div>
      </section>

      <section className="dark-area bg-ink py-24 text-white sm:py-36">
        <div className={wrap}>
          <ScrollText text="If your site doesn’t say, the chat doesn’t guess. It tells the visitor so, and offers your contact link." />
          <ul className="mt-16 grid gap-x-10 gap-y-5 text-lg sm:grid-cols-2">
            {["Only you see it until you turn it on", "Limits for each visitor and for the whole site", "Visitor IP addresses are never sent to us", "Chats are not kept unless you turn that on"].map((t) => <li key={t} className="flex gap-4 border-t border-white/25 pt-5"><Check size={24} className="mt-0.5 shrink-0 text-sun" aria-hidden />{t}</li>)}
          </ul>
        </div>
      </section>

      <section className={`${wrap} py-20 sm:py-28`}>
        <h2 className="rise text-4xl font-bold sm:text-6xl">Set up like any other plugin</h2>
        <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
          <Step n={1} title="Create an account" text="Tell us your website address. You get a licence key and the plugin file straight away.">
            <p className="w-full truncate rounded-xl bg-ink px-5 py-4 font-mono text-white">sc_<span className="text-sun">••••••••••••••••</span></p>
          </Step>
          <Step n={2} title="Install and connect" text="Upload the file under Plugins in WordPress, then paste your key.">
            <div className="flex w-full items-center gap-4 rounded-xl bg-white p-4 ring-1 ring-line"><FileArchive size={30} aria-hidden className="shrink-0" /><div className="min-w-0 flex-1"><p className="truncate font-semibold">sitechat-ai.zip</p><div className="mt-2 h-2 rounded-full bg-line"><div className="grow-x h-full rounded-full bg-ink" /></div></div></div>
          </Step>
          <Step n={3} title="Test, then turn it on" text="Ask your own questions first. Visitors see nothing until you switch it on.">
            <div className="flex w-full items-center justify-between rounded-xl bg-white p-4 pl-5 ring-1 ring-line"><p className="font-semibold">Show the chat to visitors</p><span className="flex h-8 w-14 justify-end rounded-full bg-ink p-1"><span className="size-6 rounded-full bg-sun" /></span></div>
          </Step>
        </ol>
      </section>

      <section className="bg-sun">
        <div className={`${wrap} flex flex-wrap items-end justify-between gap-8 py-20 sm:py-28`}>
          <h2 className="max-w-3xl text-5xl font-extrabold sm:text-7xl">Try it on your own site for free</h2>
          <div className="flex flex-wrap gap-3"><Link href="/register" className="btn bg-ink text-white hover:bg-black">Create account</Link><Link href="/pricing" className="btn border border-ink hover:bg-white">Compare plans</Link></div>
        </div>
      </section>
    </>
  );
}

function Step({ n, title, text, children }: { n: number; title: string; text: string; children: React.ReactNode }) {
  return (
    <li className="rise"><div aria-hidden className="flex h-44 items-center rounded-3xl bg-paper px-6">{children}</div>
      <h3 className="mt-6 text-2xl font-bold">{n}. {title}</h3><p className="mt-2 text-lg text-soft">{text}</p></li>
  );
}
