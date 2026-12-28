import { Ask, Reply } from "./chat-parts";
import { Marquee } from "@/components/ui/marquee";

const TALK = [
  ["Is the blue mug in stock?", "Yes, and it’s on sale for ₹399.", "Blue Stoneware Mug"],
  ["Kitne din mein deliver hoga?", "Metro cities mein 2 se 4 working days.", "Shipping"],
  ["Are you open on Sunday?", "Yes, from 11 am to 5 pm.", "Visit the shop"],
  ["Can I exchange a gift?", "Yes, within 14 days, unused and in its box.", "Returns"],
] as const;

/** Example conversations drifting past beside the form. Decoration only, and it stops when pointed at. */
export function AuthAside() {
  return (
    <aside aria-hidden className="sticky top-0 hidden h-screen overflow-hidden bg-sun lg:block">
      <Marquee vertical repeat={3} pauseOnHover className="mx-auto h-full max-w-md px-8 [--duration:60s] [--gap:2.5rem]">
        {TALK.map(([ask, reply, source]) => <div key={ask} className="space-y-3 rounded-3xl bg-white p-5 text-lg"><Ask>{ask}</Ask><Reply source={source}>{reply}</Reply></div>)}
      </Marquee>
    </aside>
  );
}
