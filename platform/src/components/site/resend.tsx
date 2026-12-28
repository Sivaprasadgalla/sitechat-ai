"use client";
import { useActionState } from "react";
import { resendVerification } from "@/app/(auth)/actions";
import { Notice } from "./fields";

export function VerifyBanner({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resendVerification, {});
  return (
    <section aria-label="Confirm your email" className="mb-8 rounded-2xl bg-sun p-6">
      <h2 className="text-xl font-bold">Confirm your email to get a key</h2>
      <p className="mt-1">We sent a link to <b>{email}</b>. Open it, then come back here.</p>
      <form action={action} className="mt-4"><button className="btn bg-ink text-white" disabled={pending}>{pending ? "Sending…" : "Send the link again"}</button></form>
      {(state.done || state.error) && <div className="mt-4"><Notice tone={state.done ? "good" : "bad"}>{state.done ?? state.error}</Notice></div>}
    </section>
  );
}
