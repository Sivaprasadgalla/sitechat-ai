"use client";
import { CalendarClock, FileText, Package, Pause, Play } from "lucide-react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState } from "react";
import { Marquee } from "@/components/ui/marquee";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Ask, Reply } from "./chat-parts";

const ASKED = [
  ["Is the blue mug in stock?", "en"], ["क्या कैश ऑन डिलीवरी है?", "hi"], ["Kitne din mein deliver hoga?", "hi-Latn"], ["డెలివరీకి ఎన్ని రోజులు పడుతుంది?", "te"],
  ["Can I return a sale item?", "en"], ["கடை எப்போது திறக்கும்?", "ta"], ["¿Hacen envíos fuera de la India?", "es"], ["Do you open on Sundays?", "en"],
] as const;

export function Languages() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="relative">
      <Marquee repeat={3} pauseOnHover className={cn("py-3 [--duration:55s] [--gap:1rem]", paused && "[&>div]:[animation-play-state:paused]")}>
        {ASKED.map(([text, lang], i) => <p key={text} lang={lang} className={cn("whitespace-nowrap rounded-2xl rounded-br-md px-6 py-4 text-xl font-medium sm:text-2xl", i % 3 === 1 ? "bg-sun" : i % 3 === 2 ? "bg-ink text-white" : "bg-paper")}>{text}</p>)}
      </Marquee>
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <button type="button" onClick={() => setPaused(!paused)} className="mt-3 inline-flex min-h-11 items-center gap-2 font-medium underline-offset-4 hover:underline motion-reduce:hidden">
          {paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}{paused ? "Play" : "Pause"} moving questions
        </button>
      </div>
    </div>
  );
}

const SOURCES = [
  { id: "products", icon: Package, label: "Products", note: "WooCommerce, with live price and stock", ask: "How much is the blue mug?", reply: "It’s ₹399 right now, down from ₹499.", source: "Blue Stoneware Mug" },
  { id: "pages", icon: FileText, label: "Pages and posts", note: "Including pages built with Elementor", ask: "Can I exchange a gift?", reply: "Yes, within 14 days of delivery, unused and in its box.", source: "Returns" },
  { id: "fields", icon: CalendarClock, label: "Custom fields", note: "ACF fields, such as opening hours", ask: "Are you open on Sunday?", reply: "Yes, from 11 am to 5 pm.", source: "Visit the shop" },
] as const;

/** Turning a source off changes the answer, which is what the setting does in the plugin. */
export function ChooseSources() {
  const [on, setOn] = useState<Record<string, boolean>>({ products: true, pages: true, fields: false });
  const [last, setLast] = useState<string>("products");
  const now = SOURCES.find((s) => s.id === last)!;
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
      <ul className="divide-y divide-line border-y border-line">
        {SOURCES.map(({ id, icon: Icon, label, note }) => (
          <li key={id} className="flex items-center gap-4 py-6">
            <Icon size={28} strokeWidth={1.75} aria-hidden className="shrink-0" />
            <div className="min-w-0 flex-1"><label htmlFor={`src-${id}`} className="text-xl font-bold">{label}</label><p id={`src-${id}-note`} className="text-soft">{note}</p></div>
            <Switch id={`src-${id}`} aria-describedby={`src-${id}-note`} checked={on[id]} onCheckedChange={(v) => { setOn({ ...on, [id]: v }); setLast(id); }} />
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="flex min-h-64 flex-col justify-center gap-4 rounded-3xl bg-white p-6 text-lg ring-1 ring-line sm:p-8">
        <div key={`${last}${on[last]}`} className="space-y-4">
          <Ask>{now.ask}</Ask>
          {on[last] ? <Reply source={now.source}>{now.reply}</Reply> : <Reply source="Contact the shop">I couldn’t find that on this website. You can ask the shop directly.</Reply>}
        </div>
      </div>
    </div>
  );
}

function Word({ at, of, progress, children }: { at: number; of: number; progress: MotionValue<number>; children: string }) {
  const opacity = useTransform(progress, [at / of, (at + 1) / of], [0.28, 1]);
  return <motion.span style={{ opacity }} className="motion-reduce:!opacity-100">{children} </motion.span>;
}

/** Words light up as the page scrolls past. */
export function ScrollText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] });
  const words = text.split(" ");
  return (
    <p ref={ref} className="display relative text-4xl font-bold sm:text-6xl lg:text-7xl">
      <span className="sr-only">{text}</span>
      <span aria-hidden>{words.map((w, i) => <Word key={i} at={i} of={words.length} progress={scrollYProgress}>{w}</Word>)}</span>
    </p>
  );
}
