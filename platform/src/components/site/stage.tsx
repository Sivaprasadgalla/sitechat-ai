"use client";
import { Pause, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { cn } from "@/lib/utils";
import { Ask, ChatFrame, Reply, Thinking } from "./chat-parts";

const SCENES = [
  { tab: "Price and stock", ask: "Is the blue mug in stock?", path: "/product/blue-mug", reply: "Yes, it’s in stock, and on sale for ₹399, down from ₹499.", source: "Blue Stoneware Mug" },
  { tab: "Delivery", ask: "How long does delivery take?", path: "/shipping", reply: "2 to 4 working days in metro cities, and 5 to 8 elsewhere.", source: "Shipping" },
  { tab: "In Hinglish", ask: "Exchange kitne din tak hai?", path: "/returns", reply: "Delivery ke 14 din tak. Product unused ho aur original box saath ho.", source: "Returns" },
  { tab: "Not on the site", ask: "Do you sell laptops?", path: "", reply: "I couldn’t find that on this website. You can ask the shop directly.", source: "Contact the shop" },
] as const;

type Phase = "type" | "read" | "done";

export function Stage() {
  const still = useReducedMotion();
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState<Phase>("done");
  const [typed, setTyped] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [spoken, setSpoken] = useState("");
  const box = useRef<HTMLDivElement>(null), from = useRef<HTMLSpanElement>(null), to = useRef<HTMLSpanElement>(null);
  const now = SCENES[scene]!;

  useEffect(() => {
    if (phase === "type") {
      const t = setTimeout(() => (typed < now.ask.length ? setTyped(typed + 1) : setPhase("read")), typed < now.ask.length ? 34 : 260);
      return () => clearTimeout(t);
    }
    if (phase === "read") {
      const t = setTimeout(() => setPhase("done"), 1300);
      return () => clearTimeout(t);
    }
    if (!playing || still) return;
    const t = setTimeout(() => { setScene((scene + 1) % SCENES.length); setTyped(0); setPhase("type"); }, 5200);
    return () => clearTimeout(t);
  }, [phase, typed, playing, still, scene, now.ask.length]);

  function pick(i: number) {
    const s = SCENES[i]!;
    setPlaying(false);
    setScene(i);
    setTyped(0);
    setPhase(still ? "done" : "type");
    setSpoken(`Visitor asks: ${s.ask} The chat answers: ${s.reply} Source: ${s.source}.`);
  }

  const on = phase !== "type";
  return (
    <div>
      <div ref={box} aria-hidden className="relative isolate grid gap-5 rounded-[2rem] bg-sun p-4 sm:p-8 lg:grid-cols-[1.55fr_1fr] lg:gap-14 lg:p-12">
        <div className="min-w-0 overflow-hidden rounded-2xl bg-white ring-1 ring-ink/10">
          <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
            {[0, 1, 2].map((i) => <span key={i} className="size-2.5 rounded-full bg-line" />)}
            <span className="ml-3 truncate rounded-full bg-paper px-4 py-1 text-sm text-soft">your-shop.com{now.path}</span>
          </div>
          <div key={scene} className="min-h-60 p-5 sm:min-h-[23rem] sm:p-9">{<Page scene={scene} on={on} anchor={from} />}</div>
        </div>
        <div className="relative min-w-0 lg:-mt-24 lg:self-start">
          <span ref={to} className="absolute -left-1 bottom-36" />
          <ChatFrame draft={phase === "type" ? now.ask.slice(0, typed) : ""} className="min-h-72 lg:min-h-[27rem]">
            {on && <Ask>{now.ask}</Ask>}
            {phase === "read" && <Thinking />}
            {phase === "done" && <Reply source={now.source}>{now.reply}</Reply>}
          </ChatFrame>
        </div>
        {on && now.path && (
          <AnimatedBeam key={scene} containerRef={box} fromRef={from} toRef={to} curvature={-26} delay={0.75} duration={0.6} pathColor="var(--color-ink)" pathWidth={3} className="hidden lg:block" />
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setPlaying(!playing)} className="grid size-12 place-items-center rounded-full border border-ink/70 hover:bg-paper motion-reduce:hidden" aria-label={playing ? "Pause the example" : "Play the example"}>
          {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
        <div role="group" aria-label="Example questions" className="flex flex-wrap gap-2">
          {SCENES.map((s, i) => (
            <button key={s.tab} type="button" aria-pressed={i === scene} onClick={() => pick(i)} className={cn("min-h-12 rounded-full px-5 font-medium transition-colors", i === scene ? "bg-ink text-white" : "bg-paper hover:bg-line")}>{s.tab}</button>
          ))}
        </div>
        <p className="w-full text-soft lg:ml-auto lg:w-auto">An example shop with example answers.</p>
      </div>
      <p role="status" className="sr-only">{spoken}</p>
    </div>
  );
}

function Page({ scene, on, anchor }: { scene: number; on: boolean; anchor: React.RefObject<HTMLSpanElement | null> }) {
  // The marker starts empty and fills once the chat starts reading.
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(on), 150); return () => clearTimeout(t); }, [on]);
  const mark = (children: React.ReactNode) => <><mark className="marked -ml-1" data-on={ready}>{children}</mark><span ref={anchor} className="absolute -right-2 top-1/2" /></>;
  if (scene === 0)
    return (
      <div className="grid items-center gap-6 sm:grid-cols-[0.9fr_1fr] sm:gap-8">
        <Mug />
        <div><p className="display text-2xl font-bold sm:text-3xl">Blue Stoneware Mug</p>
          <p className="relative mt-3 w-fit text-lg font-semibold sm:text-xl">{mark(<><s className="font-normal">₹499</s> ₹399, in stock</>)}</p>
          <p className="mt-3 text-soft">Hand-thrown, with a deep blue glaze. Holds 350 ml. Dishwasher safe.</p>
          <span className="mt-5 inline-block rounded-md bg-[#2f4a7d] px-5 py-2.5 font-medium text-white">Add to cart</span></div>
      </div>
    );
  if (scene === 3)
    return (
      <div><p className="display text-2xl font-bold sm:text-3xl">Nothing here mentions laptops</p>
        <ul className="mt-6 space-y-3 text-lg text-soft">{["Mugs and cups", "Plates and bowls", "Shipping", "Returns", "About the studio"].map((t) => <li key={t} className="border-b border-line pb-3">{t}</li>)}</ul></div>
    );
  const [title, before, line, after] = scene === 1
    ? ["Shipping", "We pack every order by hand within one working day.", "Metro cities get their order in 2 to 4 working days. Other places take 5 to 8.", "Shipping is free above ₹999. Below that it costs ₹79."]
    : ["Returns", "Changed your mind? That’s fine.", "You can exchange an unused item in its original box within 14 days of delivery.", "If something arrives broken, send us a photo and we will replace it."];
  return <div className="text-lg sm:text-xl"><p className="display text-3xl font-bold sm:text-4xl">{title}</p><p className="mt-6">{before}</p><p className="relative mt-4 w-fit">{mark(line)}</p><p className="mt-4">{after}</p></div>;
}

const Mug = () => (
  <svg viewBox="0 0 240 220" className="mx-auto w-44 rounded-xl bg-[#e9edf3] sm:w-full">
    <ellipse cx="112" cy="188" rx="74" ry="9" fill="#cfd6e1" />
    <path d="M160 82h16a28 28 0 0 1 0 62h-18" fill="none" stroke="#2f4a7d" strokeWidth="13" />
    <path d="M52 58h118l-8 112a16 16 0 0 1-16 15H76a16 16 0 0 1-16-15Z" fill="#2f4a7d" />
    <path d="M52 58h118l-3 46c-22 14-34-4-56 6s-38 6-55-4Z" fill="#48689f" />
    <ellipse cx="111" cy="58" rx="59" ry="11" fill="#23395f" /><ellipse cx="111" cy="60" rx="50" ry="7.500" fill="#5b3a26" />
    <path d="M70 84l5 74" stroke="#7d9acb" strokeWidth="6" strokeLinecap="round" opacity=".7" />
  </svg>
);
