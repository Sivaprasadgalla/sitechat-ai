"use client";
import { useTransition } from "react";

/** Keeps typed values after a validation error. React resets a plain form after its action. */
export function SubmitForm({ action, ...props }: { action: (form: FormData) => void } & Omit<React.ComponentProps<"form">, "action">) {
  const [, start] = useTransition();
  return <form {...props} onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); start(() => action(form)); }} />;
}
