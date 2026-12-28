"use client";
import { useActionState } from "react";
import { PasswordInput } from "@/components/password-input";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="card mt-6 space-y-5 p-6">
      <div><label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label><input id="email" name="email" type="email" required autoComplete="username" defaultValue={state.email} className="field" /></div>
      <div><label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label><PasswordInput id="password" name="password" label="password" required autoComplete="current-password" /></div>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
