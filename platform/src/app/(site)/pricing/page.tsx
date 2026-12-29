import type { Metadata } from "next";
import { Faq } from "@/components/site/faq";
import { PlanPicker } from "@/components/site/plan-picker";
import { canPayOnline } from "@/lib/billing";
import { listPlans, priceLabel } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing", description: "Start free on one WordPress website, then move to a bigger plan when you need more questions or more websites." };
export const dynamic = "force-dynamic";

const questions = (online: boolean) => [
  ["What counts as a question?", "Each message a visitor sends counts as one. If our AI service is down when the message arrives, it is not counted."],
  ["What happens when I reach the limit?", "The chat tells visitors it can’t answer right now, until the next month starts or you move to a bigger plan. You are never charged extra."],
  online
    ? ["How do I pay for a plan?", "Choose a plan, create your account and pay by UPI or card through Razorpay. The plan switches on as soon as the payment goes through, and renews every month until you cancel."]
    : ["How do I pay for a plan?", "Create an account and ask for the plan you want. We write to you about payment, then switch it on. Asking doesn’t charge you."],
  ...(online ? [["Can I cancel?", "Yes, at any time on the Plan page of your portal. Your plan stays on until the month you paid for ends, then you move to Free."]] : []),
  ["Can I use the key on a test site?", "Yes. Each website can have up to three addresses, such as your live site, a staging site and localhost."],
] as [string, string][];

export default async function Pricing() {
  const plans = (await listPlans()).map((p) => ({ id: p.id, name: p.name, tagline: p.tagline, price: priceLabel(p), paid: Boolean(p.priceInr), questions: p.monthlyQuestions, sites: p.maxSites, perMinute: p.perMinuteLimit }));
  return (
    <div className="mx-auto max-w-7xl px-5 py-14 sm:py-20 lg:px-8">
      <div className="mb-12 grid items-end gap-6 lg:grid-cols-[1.4fr_1fr]"><h1 className="text-5xl font-extrabold sm:text-7xl">Pay for the questions you expect</h1><p className="text-xl text-soft">Start free on one website. Every plan has every feature, so the only things that change are how many questions and how many websites.</p></div>
      <PlanPicker plans={plans} />
      <section className="mt-24 grid gap-8 lg:grid-cols-[1fr_1.8fr]"><h2 className="text-4xl font-bold">Common questions</h2><Faq items={questions(await canPayOnline())} /></section>
    </div>
  );
}
