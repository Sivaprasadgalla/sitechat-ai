"use client";
import { Check, CirclePause, CirclePlay, CircleX, Copy, Ellipsis, KeyRound } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { dismissRequest, makeResetLink, savePlan, setAccountActive, setAccountPlan, stopAccountPayments } from "@/app/admin/(panel)/actions";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "./client-forms";
import { SubmitForm } from "./submit-form";

type PlanOption = { id: string; name: string };

export function AccountControls({ id, email, active, paying, canStop, planId, requested, plans }: { id: string; email: string; active: boolean; paying: string; canStop: boolean; planId: string; requested: PlanOption | null; plans: PlanOption[] }) {
  const [state, action, pending] = useActionState(setAccountPlan.bind(null, id), {});
  const [link, setLink] = useState("");
  const [busy, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const more = useRef<HTMLButtonElement>(null);
  return (
    <div className="mt-4 space-y-3">
      {requested && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-sun/40 p-3 pl-4">
          <p className="mr-auto font-semibold">Asked for the {requested.name} plan</p>
          <form action={action}><input type="hidden" name="plan" value={requested.id} /><button className="btn btn-main" disabled={pending}>Switch to {requested.name}</button></form>
          <button className="btn btn-plain" disabled={busy} onClick={() => start(() => dismissRequest(id))}>Dismiss</button>
        </div>
      )}
      {paying && <p className="text-sm font-medium">{paying}{!active && canStop && ". The account is paused, but it is still charged"}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <SubmitForm action={action} className="flex gap-2">
          <select key={planId} name="plan" defaultValue={planId} aria-label={`Plan for ${email}`} className="field w-auto">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button className="btn btn-plain" disabled={pending}>{pending ? "Saving…" : "Set plan"}</button>
        </SubmitForm>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger ref={more} disabled={busy} aria-label={`More for ${email}`} className="btn btn-plain px-3"><Ellipsis size={18} aria-hidden /></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60 p-1.5">
            <DropdownMenuItem className="min-h-10" onSelect={() => start(async () => { const made = await makeResetLink(id, {}); setCopied(false); setLink(made.link ?? ""); })}><KeyRound aria-hidden />Make password reset link</DropdownMenuItem>
            <DropdownMenuItem className="min-h-10" onSelect={() => start(() => setAccountActive(id, !active))}>{active ? <CirclePause aria-hidden /> : <CirclePlay aria-hidden />}{active ? "Pause account" : "Reactivate account"}</DropdownMenuItem>
            {canStop && <DropdownMenuItem className="min-h-10" onSelect={() => { setProblem(""); setAsking(true); }}><CircleX aria-hidden />Stop monthly payments</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
        <p role="status" className={`text-sm ${state.error ? "text-bad" : "text-brand-dark"}`}>{state.error ?? (state.saved && !pending ? "Plan changed. The new limits apply now." : "")}</p>
      </div>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="gap-5 rounded-2xl p-6" onCloseAutoFocus={(e) => { e.preventDefault(); more.current?.focus(); }}>
          <DialogHeader className="pr-10 text-left"><DialogTitle className="text-xl">Stop monthly payments?</DialogTitle><DialogDescription>{email} won’t be charged again. A month already paid for stays on until it ends, then the account moves to Free. They would have to pay again to restart.</DialogDescription></DialogHeader>
          {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
          <div className="flex flex-wrap gap-2"><button className="btn btn-bad" disabled={busy} onClick={() => start(async () => { const { error } = await stopAccountPayments(id); if (error) setProblem(error); else setAsking(false); })}>{busy ? "Stopping…" : "Stop payments"}</button><button className="btn btn-plain" onClick={() => setAsking(false)}>Keep them</button></div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(link)} onOpenChange={(open) => { if (!open) setLink(""); }}>
        <DialogContent className="gap-5 rounded-2xl p-6" onCloseAutoFocus={(e) => { e.preventDefault(); more.current?.focus(); }}>
          <DialogHeader className="pr-10 text-left"><DialogTitle className="text-xl">Password reset link</DialogTitle><DialogDescription>Send it to {email}. It works once, for one hour.</DialogDescription></DialogHeader>
          <code className="break-all rounded-lg bg-paper p-3 font-mono text-sm">{link}</code>
          <button className="btn btn-main w-fit" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? "Copied" : "Copy link"}</button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type PlanValues = { id: string; name: string; tagline: string; priceInr: number | null; monthlyQuestions: number; perMinuteLimit: number; maxSites: number; visible: boolean };

export function PlanForm({ plan }: { plan: PlanValues }) {
  const [state, action, pending] = useActionState(savePlan.bind(null, plan.id), {});
  const e = state.fields ?? {};
  const free = plan.id === "free";
  return (
    <SubmitForm action={action} className="card space-y-5 p-5">
      <h2 className="text-xl font-semibold">{plan.name}</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Name" defaultValue={plan.name} error={e.name} required />
        <Field name="tagline" label="Short description" defaultValue={plan.tagline} error={e.tagline} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field name="priceInr" label="Price a month (₹)" type="number" min={0} defaultValue={plan.priceInr ?? ""} readOnly={free} error={e.priceInr} hint={free ? "Always free" : "Blank shows “Ask us”"} />
        <Field name="monthlyQuestions" label="Questions a month" type="number" min={0} defaultValue={plan.monthlyQuestions} error={e.monthlyQuestions} hint="For each website" />
        <Field name="maxSites" label="Websites" type="number" min={1} defaultValue={plan.maxSites} error={e.maxSites} />
        <Field name="perMinuteLimit" label="Questions a minute" type="number" min={1} defaultValue={plan.perMinuteLimit} error={e.perMinuteLimit} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-main" disabled={pending}>{pending ? "Saving…" : "Save plan"}</button>
        {!free && <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-6" name="visible" defaultChecked={plan.visible} /> Show on the website</label>}
        <p role="status" className={`text-sm ${state.error ? "text-bad" : "text-brand-dark"}`}>{state.error ?? (state.saved && !pending ? "Plan saved." : "")}</p>
      </div>
    </SubmitForm>
  );
}
