"use client";
import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useState, useTransition } from "react";
import { createClient, deleteClient, replaceLicense, setClientActive, updateClient, type FormState } from "@/app/admin/(panel)/actions";
import { Confirm } from "./site/confirm";
import { PasswordInput } from "./password-input";
import { SubmitForm } from "./submit-form";

export type ClientValues = {
  id: string; name: string; contactEmail: string; domains: string; monthlyLimit: number; perMinuteLimit: number;
  model: string; expiresOn: string; notes: string; hasOwnKey: boolean;
};

type FieldProps = { name: string; label: string; hint?: string; error?: string; children?: React.ReactNode } & React.ComponentProps<"input">;
export function Field({ name, label, hint, error, children, ...input }: FieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children ? (
        <select id={id} name={name} defaultValue={input.defaultValue} aria-invalid={Boolean(error)} className="field">{children}</select>
      ) : input.type === "password" ? (
        <PasswordInput id={id} name={name} label={label} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} {...input} />
      ) : (
        <input id={id} name={name} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} className="field" {...input} />
      )}
      <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "text-bad" : "text-soft"}`}>{error ?? hint}</p>
    </div>
  );
}

export function LicenseReveal({ license, action }: { license: NonNullable<FormState["license"]>; action?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <section role="status" className="dark-area pop rounded-xl bg-side p-6 text-white">
      <h2 className="text-xl font-semibold">Licence key for {license.name}</h2>
      <p className="mt-1 text-white/80">Copy it now. Only a fingerprint is stored, so it can’t be shown again.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-white/10 px-4 py-3 font-mono text-sun">{license.key}</code>
        <button type="button" className="btn min-h-12 bg-sun text-ink hover:bg-white" onClick={async () => { await navigator.clipboard.writeText(license.key); setCopied(true); }}>
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Copied" : "Copy key"}
        </button>
      </div>
      {action}
    </section>
  );
}

export function ClientForm({ client, models }: { client?: ClientValues; models: string[] }) {
  const [state, action, pending] = useActionState(client ? updateClient.bind(null, client.id) : createClient, {});
  const errors = state.fields ?? {};
  if (state.license)
    return (
      <LicenseReveal license={state.license} action={
        <div className="mt-6 border-t border-white/20 pt-5">
          <p className="font-medium">Set up the website</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-white/85">
            <li>Download the plugin from the client portal, then upload it under Plugins → Add New in WordPress.</li>
            <li>Open SiteChat AI → Connection and paste this key.</li>
            <li>Choose the content under SiteChat AI → Content, then turn the chat on.</li>
          </ol>
          <Link href={`/admin/clients/${state.license.clientId}`} className="btn mt-5 bg-white text-ink hover:bg-sun">Open client page</Link>
        </div>
      } />
    );
  return (
    // onSubmit keeps typed values after a validation error; React resets uncontrolled forms after an action.
    <SubmitForm action={action} className="card space-y-6 p-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Client name" defaultValue={client?.name} error={errors.name} required maxLength={120} />
        <Field name="contactEmail" label="Contact email" type="email" defaultValue={client?.contactEmail} error={errors.contactEmail} hint="Optional" />
      </div>
      <Field name="domains" label="Website domains" defaultValue={client?.domains} error={errors.domains} required placeholder="example.com, staging.example.com" hint="The key works only on these. Separate several with commas; www is not needed." />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field name="monthlyLimit" label="Questions per month" type="number" min={0} defaultValue={client?.monthlyLimit ?? 1000} error={errors.monthlyLimit} />
        <Field name="perMinuteLimit" label="Questions per minute" type="number" min={1} defaultValue={client?.perMinuteLimit ?? 10} error={errors.perMinuteLimit} />
        <Field name="expiresOn" label="Licence ends on" type="date" defaultValue={client?.expiresOn} error={errors.expiresOn} hint="Blank means no end date" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="model" label="Gemini model" defaultValue={client?.model} error={errors.model} hint="If it is busy, the next model is tried.">
          <option value="">Platform default</option>{models.map((m) => <option key={m}>{m}</option>)}
        </Field>
        <div>
          <Field name="geminiKey" label="Client’s own Gemini key" type="password" autoComplete="off" error={errors.geminiKey} placeholder={client?.hasOwnKey ? "Saved. Type to replace" : ""} hint={client?.hasOwnKey ? "Stored encrypted. This client’s usage goes to their own Google account." : "Optional. Without it, usage goes to your shared key."} />
          {client?.hasOwnKey && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="size-5" name="removeKey" value="1" /> Remove the saved key</label>}
        </div>
      </div>
      <Field name="notes" label="Private notes" defaultValue={client?.notes} error={errors.notes} maxLength={2000} />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-main" disabled={pending}>{pending ? "Saving…" : client ? "Save changes" : "Add client"}</button>
        <p role="status" className={`text-sm ${state.error ? "text-bad" : "text-brand-dark"}`}>{state.error ?? (state.saved && !pending ? "Changes saved." : "")}</p>
      </div>
    </SubmitForm>
  );
}

export function ClientControls({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [license, replace, replacing] = useActionState(replaceLicense.bind(null, id), {});
  const [removal, remove, removing] = useActionState(deleteClient.bind(null, id), {});
  const [open, setOpen] = useState<"replace" | "delete" | null>(null);
  const confirmId = useId();
  return (
    <div className="space-y-4">
      {license.license && <LicenseReveal license={license.license} />}
      <section className="card divide-y divide-line">
        <Row title={active ? "Suspend this client" : "Reactivate this client"} note={active ? "The chat stops answering on their site at once. Nothing is deleted." : "The chat starts answering again with the same key."}>
          <button className="btn btn-plain" disabled={pending} onClick={() => start(() => setClientActive(id, !active))}>{active ? "Suspend" : "Reactivate"}</button>
        </Row>
        <Row title="Replace licence key" note="Use this if the key was lost or leaked. The current key stops working at once.">
          <Confirm open={open === "replace"} onOpenChange={(v) => setOpen(v ? "replace" : null)} title="Replace the licence key?" note="The current key stops working at once. The chat pauses until the new key is pasted in WordPress." cancel="Keep current key" trigger={<button className="btn btn-plain">Replace key…</button>}>
            <form action={() => { replace(); setOpen(null); }}><button className="btn btn-main" disabled={replacing}>Replace key now</button></form>
          </Confirm>
        </Row>
        <Row title="Delete this client" note="Removes the licence and all usage history. This can’t be undone.">
          <Confirm open={open === "delete"} onOpenChange={(v) => setOpen(v ? "delete" : null)} title={`Delete ${name}?`} note="This removes the licence and all usage history. It can’t be undone." cancel="Cancel" trigger={<button className="btn btn-plain text-bad">Delete…</button>}>
            <SubmitForm action={remove} className="w-full space-y-4">
              <div><label htmlFor={confirmId} className="mb-1.5 block text-sm">Type <b>{name}</b> to confirm</label><input id={confirmId} name="confirm" autoComplete="off" className="field" />
              {removal.error && <p role="alert" className="mt-1 text-sm text-bad">{removal.error}</p>}</div>
              <button className="btn btn-bad" disabled={removing}>Delete client</button>
            </SubmitForm>
          </Confirm>
        </Row>
      </section>
    </div>
  );
}

function Row({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="max-w-md"><h2 className="font-medium">{title}</h2><p className="mt-0.5 text-sm text-soft">{note}</p></div>
      {children}
    </div>
  );
}
