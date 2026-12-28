"use client";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

export const TabsList = ({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) => (
  <TabsPrimitive.List {...props} className={cn("mb-6 flex gap-7 overflow-x-auto border-b border-line px-1 pt-1", className)} />
);

export const TabsTrigger = ({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger {...props} className={cn("relative min-h-12 whitespace-nowrap font-semibold text-soft hover:text-ink data-[state=active]:text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:origin-left after:scale-x-0 after:rounded-full after:bg-sun after:transition-transform after:duration-300 data-[state=active]:after:scale-x-100", className)} />
);

/** Stays in the page while hidden, so a key that was just made is not lost by switching tabs. */
export const TabsContent = ({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) => (
  <TabsPrimitive.Content {...props} forceMount className={cn("space-y-6 data-[state=inactive]:hidden", className)} />
);
