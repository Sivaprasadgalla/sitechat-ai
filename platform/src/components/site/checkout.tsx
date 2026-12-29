"use client";
import { Loader, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { beginCheckout, checkoutActive, finishCheckout } from "@/app/portal/actions";
import { Notice } from "./fields";

type Paid = { razorpay_payment_id: string; razorpay_signature: string };
type Razorpay = new (options: Record<string, unknown>) => { open: () => void };
const razorpay = () => (window as unknown as { Razorpay?: Razorpay }).Razorpay;

function loadWindow() {
  return new Promise<Razorpay>((resolve, reject) => {
    const ready = razorpay();
    if (ready) return resolve(ready);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => { const made = razorpay(); if (made) resolve(made); else reject(new Error("missing")); };
    script.onerror = () => { script.remove(); reject(new Error("blocked")); };
    document.head.append(script);
  });
}

type Step = "ready" | "opening" | "open" | "checking" | "slow";

/** Opens Razorpay's window and waits until the server has confirmed the payment. */
export function Checkout({ planId, planName, price, name, email }: { planId: string; planName: string; price: string; name: string; email: string }) {
  const [step, setStep] = useState<Step>("ready");
  const [error, setError] = useState("");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    // This page's security rules arrive with a full page load, so a link from another page loads it once more.
    const first = performance.getEntriesByType("navigation")[0]?.name;
    if (first && new URL(first).pathname !== location.pathname) location.replace(location.href);
    return () => { live.current = false; };
  }, []);

  const done = () => location.assign("/portal/plan?paid=1");

  async function check(subscriptionId: string, paid: Paid) {
    setStep("checking");
    try {
      const result = await finishCheckout(subscriptionId, paid.razorpay_payment_id, paid.razorpay_signature);
      if (result.active) return done();
      if (result.error) { setError(`${result.error} Reference: ${paid.razorpay_payment_id}`); return setStep("slow"); }
    } catch { /* Offline for a moment. The checks below go on. */ }
    for (let i = 0; i < 20 && live.current; i++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (await checkoutActive(subscriptionId).catch(() => false)) return done();
    }
    setStep("slow");
  }

  async function pay() {
    setError("");
    setStep("opening");
    try {
      const [Window, start] = await Promise.all([loadWindow(), beginCheckout(planId)]);
      if ("error" in start) { setError(start.error); return setStep("ready"); }
      let paid = false;
      new Window({
        key: start.key,
        subscription_id: start.subscriptionId,
        name: "SiteChat AI",
        description: `${planName} plan, ${price} a month`,
        prefill: { name, email },
        theme: { color: "#0a5cf5" },
        handler: (result: Paid) => { paid = true; void check(start.subscriptionId, result); },
        modal: { ondismiss: () => { if (!paid) setStep("ready"); } },
      }).open();
      setStep("open");
    } catch {
      setError("The payment window could not open. Check your connection, turn off any ad blocker for this page, and try again.");
      setStep("ready");
    }
  }

  if (step === "checking") return <div role="status" className="flex items-start gap-3 rounded-xl bg-paper p-5 text-lg font-semibold"><Loader aria-hidden className="mt-0.5 shrink-0 animate-spin motion-reduce:animate-none" />Payment received. Switching on {planName}. Keep this page open.</div>;
  if (step === "slow") return error ? <Notice tone="bad">{error}</Notice> : <Notice tone="good">Your payment is in, and your bank is still confirming it. {planName} switches on by itself, so you don’t need to pay again. You can close this page.</Notice>;
  return (
    <div className="space-y-4">
      {error && <Notice tone="bad">{error}</Notice>}
      <button className="btn btn-main w-full whitespace-normal" disabled={step !== "ready"} onClick={pay}>{step === "ready" ? <><Lock size={19} aria-hidden />Pay {price}</> : step === "opening" ? "Opening payment…" : "Waiting for your payment…"}</button>
    </div>
  );
}
