"use client";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/** A large switch: 56 by 32 px, with a border that shows in high contrast mode. */
export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root {...props} className={cn("relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-transparent p-0.5 transition-colors after:absolute after:-inset-2 data-[state=checked]:bg-ink data-[state=unchecked]:bg-edge", className)}>
      <SwitchPrimitive.Thumb className="block size-6.5 rounded-full bg-white transition-transform duration-200 data-[state=checked]:translate-x-6 data-[state=checked]:bg-sun" />
    </SwitchPrimitive.Root>
  );
}
