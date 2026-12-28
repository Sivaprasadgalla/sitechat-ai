import type { Metadata } from "next";
import Link from "next/link";
import { Highlighter } from "@/components/ui/highlighter";

export const metadata: Metadata = { title: "Features", description: "What SiteChat AI reads, how it answers, and the limits you control on your WordPress site." };

const GROUPS = [
  ["Answers", [
    ["Links to the source", "Each answer names the page or product it used, so visitors can check it."],
    ["Says when it doesn’t know", "If your site doesn’t cover a question, the chat says so and shows your contact link."],
    ["The visitor’s language", "It replies in the language and script the visitor uses, even when your pages are in English."],
    ["Follow-up questions", "Visitors can ask “and in blue?” without starting again."],
  ]],
  ["Your content", [
    ["Pages, posts and custom post types", "Choose which types it reads. Leave out any single page from its edit screen."],
    ["Elementor and other builders", "It reads the finished page, so builder content is included."],
    ["Live WooCommerce details", "Prices, sale prices and stock are looked up for every answer."],
    ["ACF fields", "Tick the fields it may use. Password fields are never offered."],
  ]],
  ["Control", [
    ["Limits", "Set how many questions one visitor, or the whole site, can ask."],
    ["Your colours and name", "Pick the chat’s name, colour, side of the screen and first message."],
    ["Test before launch", "Only you see the chat until you turn it on."],
    ["Privacy", "Visitor IP addresses are not sent to us. Chats are not kept unless you turn that on."],
  ]],
  ["Accessibility", [
    ["Keyboard and screen readers", "The chat window can be opened, used and closed without a mouse, and new answers are read out."],
    ["Your theme can’t break it", "The chat keeps its own styles, so it looks the same in any theme."],
  ]],
] as const;

export default function Features() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-14 sm:py-20 lg:px-8">
      <h1 className="max-w-4xl text-5xl font-extrabold sm:text-7xl">What the chat does, and what <Highlighter color="var(--color-sun)" animationDuration={900} iterations={1} padding={4}>you control</Highlighter></h1>
      <div className="mt-20 space-y-24">
        {GROUPS.map(([group, items]) => (
          <section key={group} className="grid gap-8 lg:grid-cols-[1fr_2.2fr]">
            <h2 className="self-start text-4xl font-bold sm:text-5xl lg:sticky lg:top-28">{group}</h2>
            <dl className="border-t border-ink">{items.map(([term, text]) => <div key={term} className="rise grid gap-x-10 gap-y-1 border-b border-line py-7 sm:grid-cols-[1fr_1.4fr]"><dt className="text-xl font-bold">{term}</dt><dd className="text-lg text-soft">{text}</dd></div>)}</dl>
          </section>
        ))}
      </div>
      <div className="mt-24 flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-sun p-8 sm:p-12"><div><h2 className="text-3xl font-bold sm:text-4xl">See it answer from your own site</h2><p className="mt-3 text-lg">Needs WordPress 6.5 or newer and PHP 7.4 or newer.</p></div>
        <div className="flex flex-wrap gap-3"><Link href="/register" className="btn bg-ink text-white hover:bg-black">Start free</Link><Link href="/pricing" className="btn border border-ink hover:bg-white">Compare plans</Link></div></div>
    </div>
  );
}
