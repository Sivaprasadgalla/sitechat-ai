"use client";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useId } from "react";
import { PasswordInput } from "@/components/password-input";

type Props = { name: string; label: string; hint?: string; error?: string } & Omit<React.ComponentProps<"input">, "id" | "className">;

/** Label, help, input and error, joined for screen readers. Help sits above the box so it stays visible while typing. */
export function TextField({ name, label, hint, error, type, ...input }: Props) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = { ...input, id, name, "aria-invalid": Boolean(error), "aria-describedby": described };
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {hint && <p id={`${id}-hint`} className="mt-0.5 text-soft">{hint}</p>}
      <div className="mt-2">
        {type === "password" ? <PasswordInput {...common} label={label} /> : <input {...common} type={type} className="field" />}
      </div>
      {error && <p id={`${id}-error`} className="mt-2 flex items-start gap-2 font-medium text-bad"><CircleAlert size={20} className="mt-0.5 shrink-0" aria-hidden />{error}</p>}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "good" | "bad"; children: React.ReactNode }) {
  const Icon = tone === "good" ? CircleCheck : CircleAlert;
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl p-4 font-medium ${tone === "good" ? "bg-good-tint text-good" : "bg-bad-tint text-bad"}`}>
      <Icon size={22} className="mt-0.5 shrink-0" aria-hidden /><div>{children}</div>
    </div>
  );
}
