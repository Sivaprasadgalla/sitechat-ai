"use client";
import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { LINKS } from "./links";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="btn btn-plain md:hidden"><Menu size={20} aria-hidden />Menu</SheetTrigger>
      <SheetContent className="w-full gap-0 px-6 py-5 sm:max-w-sm" aria-describedby={undefined}>
        <SheetTitle className="flex min-h-11 items-center text-lg font-bold">Menu</SheetTitle>
        <nav aria-label="Main" className="mt-6">
          {[["/", "Home"] as const, ...LINKS].map(([href, label]) => <Link key={href} href={href} onClick={close} className="display flex min-h-16 items-center border-b border-line text-3xl font-bold">{label}</Link>)}
        </nav>
        <div className="mt-auto grid gap-3 pb-4"><Link href="/register" onClick={close} className="btn btn-main">Start free</Link><Link href="/login" onClick={close} className="btn btn-plain">Sign in</Link></div>
      </SheetContent>
    </Sheet>
  );
}
