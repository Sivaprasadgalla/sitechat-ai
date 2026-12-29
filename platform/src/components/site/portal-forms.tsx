"use client";
import { Check, Copy, Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addWebsite, cancelPayments, changePassword, choosePlan, deleteAccount, editWebsite, newKey, removeWebsite } from "@/app/portal/actions";
import { SubmitForm } from "@/components/submit-form";
import { Confirm } from "./confirm";
import { Notice, TextField } from "./fields";

export const PLUGIN_ZIP = "/downloads/sitechat-ai.zip";

function KeyPanel({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // Moves focus here, so keyboard and screen reader users land on the new key.
  useEffect(() => heading.current?.focus(), [value]);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); toast("Licence key copied. Paste it in WordPress."); }
    catch { toast("Your browser blocked copying. Select the key and copy it."); }
  }
  return (
    <section aria-labelledby="key-title" className="dark-area pop rounded-3xl bg-ink p-6 text-white sm:p-9">
      <h2 id="key-title" ref={heading} tabIndex={-1} className="w-fit text-3xl font-bold">Your licence key is ready</h2>
      <p className="mt-3 max-w-xl text-white/85">Copy it now. For safety we don’t keep a copy, so we can’t show it again. You can always make a new one.</p>
      <div className="mt-6 flex flex-wrap items-stretch gap-3">
        <code className="min-w-0 flex-1 basis-72 break-all rounded-xl bg-white/10 px-5 py-4 font-mono text-lg text-sun">{value}</code>
        <button type="button" className="btn min-h-14 bg-sun text-ink hover:bg-white" onClick={copy}>{copied ? <Check size={20} aria-hidden /> : <Copy size={20} aria-hidden />}{copied ? "Copied" : "Copy key"}</button>
      </div>
    </section>
  );
}

/** The public guide has no download. The file is only for people signed in to the portal. */
export function SetupSteps({ guide = false }: { guide?: boolean }) {
  return (
    <ol>
      <Step n={1} title="Download the plugin">{guide ? <><Link href="/login" className="link">Sign in to your client portal</Link> and open <b>Plugin</b>. The file is there.</> : <a href={PLUGIN_ZIP} download className="btn btn-main mt-3"><Download size={20} aria-hidden />Download plugin</a>}</Step>
      <Step n={2} title="Add it to WordPress">In your WordPress admin, open <b>Plugins → Add New → Upload Plugin</b>. Choose the ZIP file, then select <b>Install Now</b> and <b>Activate</b>.</Step>
      <Step n={3} title="Paste your key">Open <b>SiteChat AI → Connection</b>, paste the licence key and select <b>Save and connect</b>.</Step>
      <Step n={4} title="Choose content and turn it on" last>Under <b>SiteChat AI → Content</b>, tick what the chat may read. Test it on the <b>Overview</b> page, then turn it on.</Step>
    </ol>
  );
}
function Step({ n, title, last, children }: { n: number; title: string; last?: boolean; children: React.ReactNode }) {
  return (
    <li className={`relative flex gap-5 ${last ? "" : "pb-8"}`}>
      {!last && <span aria-hidden className="absolute bottom-0 left-[1.375rem] top-11 w-0.5 bg-ink/15" />}
      <span aria-hidden className="display relative grid size-11 shrink-0 place-items-center rounded-full bg-sun text-lg font-bold">{n}</span>
      <div className="min-w-0 pt-2"><h3 className="text-xl font-bold">{title}</h3><div className="mt-2">{children}</div></div>
    </li>
  );
}

const SiteFields = ({ errors, name, domains }: { errors?: Record<string, string>; name?: string; domains?: string }) => (
  <>
    <TextField name="name" label="Website name" required maxLength={120} defaultValue={name} error={errors?.name} />
    <TextField name="domains" label="Website address" required defaultValue={domains} inputMode="url" autoCapitalize="none" spellCheck={false}
      hint="For example shop.com. To use the key on a test site too, add it after a comma. Up to 3 addresses." error={errors?.domains} />
  </>
);

export function AddWebsiteForm() {
  const [state, action, pending] = useActionState(addWebsite, {});
  if (state.key)
    return (
      <div className="space-y-6">
        <KeyPanel value={state.key.key} />
        <section className="card p-6 sm:p-9"><h2 className="mb-8 text-2xl font-bold">Set it up on your website</h2><SetupSteps /></section>
        <Link href={`/portal/websites/${state.key.id}`} className="btn btn-plain">Go to this website’s page</Link>
      </div>
    );
  return (
    <SubmitForm action={action} noValidate className="card max-w-2xl space-y-6 p-6 sm:p-8">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <SiteFields errors={state.fields} />
      <button className="btn btn-main" disabled={pending}>{pending ? "Creating key…" : "Get my licence key"}</button>
    </SubmitForm>
  );
}

export function EditWebsiteForm({ id, name, domains }: { id: string; name: string; domains: string }) {
  const [state, action, pending] = useActionState(editWebsite.bind(null, id), {});
  return (
    <SubmitForm action={action} noValidate className="space-y-6">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <SiteFields errors={state.fields} name={name} domains={domains} />
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-main" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
        <p role="status" className="font-medium text-good">{pending ? "" : state.done}</p>
      </div>
    </SubmitForm>
  );
}

/** Looks for the website every few seconds while the page is open, and says so once it connects. */
export function ConnectionWatch({ connected }: { connected: boolean }) {
  const router = useRouter();
  const before = useRef(connected);
  useEffect(() => {
    if (connected && !before.current) toast.success("Your website is connected.");
    before.current = connected;
    if (connected) return;
    let left = 120;
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); if (--left <= 0) clearInterval(t); }, 8000);
    return () => clearInterval(t);
  }, [connected, router]);
  if (connected) return null;
  return (
    <p className="flex items-center gap-4 rounded-2xl bg-sun/35 p-5 font-medium">
      <span aria-hidden className="relative flex size-3 shrink-0"><span className="absolute inset-0 rounded-full bg-ink motion-safe:animate-ping" /><span className="size-3 rounded-full bg-ink" /></span>
      Waiting for your website. This page updates by itself once you save the key in WordPress.
    </p>
  );
}

export function KeyControls({ id, hint, connected }: { id: string; hint: string; connected: boolean }) {
  const [state, action, pending] = useActionState(newKey.bind(null, id), {});
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-6">
      {state.key ? <KeyPanel key={state.key.key} value={state.key.key} /> : (
        <div className="card p-6 sm:p-8"><p className="font-mono text-2xl font-semibold tracking-wide"><span aria-hidden>sc_••••••••••••</span><span className="sr-only">Key ending in </span><span className="bg-sun px-1">{hint}</span></p>
          <p className="mt-4 max-w-xl">For safety we can’t show the whole key again. If you lost it, make a new one.</p></div>
      )}
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <Confirm open={open} onOpenChange={setOpen} cancel="Keep the old key" title="Make a new key?" note={connected ? "The chat on your website stops until you paste the new key in WordPress." : "The old key stops working."}
        trigger={<button type="button" className="btn btn-plain" disabled={pending}>{pending ? "Making a key…" : "Make a new key"}</button>}>
        <form action={() => { action(); setOpen(false); }}><button className="btn btn-main" disabled={pending}>Make a new key</button></form>
      </Confirm>
    </div>
  );
}

export function RemoveWebsite({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  return (
    <Confirm open={open} onOpenChange={setOpen} cancel="Keep it" title={`Remove ${name}?`} note="Its key stops working and the chat stops answering. This can’t be undone."
      trigger={<button type="button" className="btn btn-plain text-bad">Remove this website</button>}>
      <button type="button" className="btn btn-bad" disabled={pending} onClick={() => start(() => removeWebsite(id))}>{pending ? "Removing…" : "Remove website"}</button>
    </Confirm>
  );
}

export function PlanButton({ planId, name, requested }: { planId: string; name: string; requested: boolean }) {
  const [state, action, pending] = useActionState(choosePlan.bind(null, requested ? null : planId), {});
  return (
    <form action={action}>
      {state.error && <div className="mb-3"><Notice tone="bad">{state.error}</Notice></div>}
      <button className={`btn w-full ${requested ? "btn-plain" : "btn-main"}`} disabled={pending}>{pending ? "Sending…" : requested ? "Cancel request" : `Ask for ${name}`}</button>
    </form>
  );
}

export function CancelPayments({ planName, until }: { planName: string; until: string | null }) {
  const [state, action, pending] = useActionState(cancelPayments, {});
  const [open, setOpen] = useState(false);
  return (
    <Confirm open={open} onOpenChange={setOpen} cancel="Keep my plan" title="Cancel monthly payments?" trigger={<button className="btn btn-plain bg-white">Cancel monthly payments</button>}
      note={until ? `You won’t be charged again. ${planName} stays on until ${until}, then your account moves to Free.` : "You won’t be charged again. Your account moves to Free now, because the last payment did not go through."}>
      <form action={action}>{state.error && <div className="mb-3"><Notice tone="bad">{state.error}</Notice></div>}<button className="btn btn-bad" disabled={pending}>{pending ? "Cancelling…" : "Cancel payments"}</button></form>
    </Confirm>
  );
}

export function PasswordChange() {
  const [state, action, pending] = useActionState(changePassword, {});
  return (
    <SubmitForm action={action} noValidate className="space-y-6">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <TextField name="current" label="Current password" type="password" autoComplete="current-password" required error={state.fields?.current} />
      <TextField name="next" label="New password" type="password" autoComplete="new-password" required hint="10 characters or more. You will sign in again on every device." error={state.fields?.next} />
      <button className="btn btn-main" disabled={pending}>{pending ? "Saving…" : "Change password"}</button>
    </SubmitForm>
  );
}

export function DeleteAccount() {
  const [state, action, pending] = useActionState(deleteAccount, {});
  const [open, setOpen] = useState(false);
  return (
    <Confirm open={open} onOpenChange={setOpen} cancel="Keep my account" title="Delete your account?" note="This deletes your account, websites, licence keys and usage history. The chat stops on all your websites. Any monthly payment is cancelled, without a refund for the days left. It can’t be undone."
      trigger={<button type="button" className="btn btn-plain text-bad">Delete my account</button>}>
      <SubmitForm action={action} noValidate className="w-full space-y-5">
        {state.error && <Notice tone="bad">{state.error}</Notice>}
        <TextField name="current" label="Your password" type="password" autoComplete="current-password" required error={state.fields?.current} />
        <button className="btn btn-bad" disabled={pending}>{pending ? "Deleting…" : "Delete my account"}</button>
      </SubmitForm>
    </Confirm>
  );
}
