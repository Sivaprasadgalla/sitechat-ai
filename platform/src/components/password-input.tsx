"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

/** A hidden text box with a button to show what was typed. */
export function PasswordInput({ label, ...input }: { label: string } & Omit<React.ComponentProps<"input">, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...input} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} className="field pr-12" />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-soft hover:text-ink">
        <Icon size={18} aria-hidden />
      </button>
    </div>
  );
}
