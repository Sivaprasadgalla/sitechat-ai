"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Notice, TextField } from "@/components/site/fields";
import { SubmitForm } from "@/components/submit-form";
import { forgot, login, register, reset } from "./actions";

export function RegisterForm({ plan }: { plan?: string }) {
  const [state, action, pending] = useActionState(register, {});
  return (
    <SubmitForm action={action} noValidate className="space-y-5">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <TextField name="name" label="Your name or business" autoComplete="organization" required maxLength={120} error={state.fields?.name} />
      <TextField name="email" label="Email" type="email" autoComplete="email" required error={state.fields?.email} />
      <TextField name="password" label="Password" type="password" autoComplete="new-password" required hint="10 characters or more." error={state.fields?.password} />
      <div hidden><label>Leave this empty<input name="company_website" tabIndex={-1} autoComplete="off" /></label></div>
      {plan && <input type="hidden" name="plan" value={plan} />}
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Creating your account…" : "Create account"}</button>
      <p className="text-soft">See <Link href="/privacy" className="link">what we store and why</Link>.</p>
    </SubmitForm>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <SubmitForm action={action} className="space-y-5">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <TextField name="email" label="Email" type="email" autoComplete="username" required />
      <TextField name="password" label="Password" type="password" autoComplete="current-password" required />
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      <p><Link href="/forgot" className="link">Forgot your password?</Link></p>
    </SubmitForm>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgot, {});
  if (state.done) return <Notice tone="good">{state.done}</Notice>;
  return (
    <SubmitForm action={action} noValidate className="space-y-5">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <TextField name="email" label="Email" type="email" autoComplete="username" required error={state.fields?.email} />
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
    </SubmitForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(reset.bind(null, token), {});
  return (
    <SubmitForm action={action} noValidate className="space-y-5">
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <TextField name="password" label="New password" type="password" autoComplete="new-password" required hint="10 characters or more. You will be signed out on every device." error={state.fields?.password} />
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
    </SubmitForm>
  );
}
