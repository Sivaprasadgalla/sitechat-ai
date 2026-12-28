"use client";
import { useActionState } from "react";
import { changePassword } from "@/app/admin/(panel)/actions";
import { Field } from "./client-forms";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {});
  return (
    <form action={action} className="card max-w-md space-y-5 p-5">
      <Field name="current" label="Current password" type="password" autoComplete="current-password" required error={state.fields?.current} />
      <Field name="next" label="New password" type="password" autoComplete="new-password" required minLength={12} error={state.fields?.next} hint="12 characters or more. You will sign in again on every device." />
      <button className="btn btn-main" disabled={pending}>Change password</button>
    </form>
  );
}
