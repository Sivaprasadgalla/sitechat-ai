"use client";
import { Building2, ChevronDown, CreditCard, ExternalLink, History, LayoutDashboard, IndianRupee, LogOut, Menu, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { logout } from "@/app/admin/(panel)/actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const GROUPS = [
  { title: "", links: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }] },
  { title: "Customers", links: [{ href: "/admin/clients", label: "Clients", icon: Building2 }, { href: "/admin/accounts", label: "Sign-ups", icon: Users }, { href: "/admin/plans", label: "Plans", icon: CreditCard }, { href: "/admin/payments", label: "Payments", icon: IndianRupee }] },
  { title: "System", links: [{ href: "/admin/activity", label: "Activity", icon: History }, { href: "/admin/settings", label: "Settings", icon: Settings }] },
];

export function Nav({ requests, onPick }: { requests: number; onPick?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="space-y-6">
      {GROUPS.map(({ title, links }) => (
        <div key={title}>
          {title && <p className="mb-1.5 px-3 text-sm text-white/60">{title}</p>}
          <ul className="space-y-0.5">
            {links.map(({ href, label, icon: Icon }) => {
              const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link href={href} onClick={onPick} aria-current={on ? "page" : undefined}
                    className={cn("relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] transition-colors", on ? "bg-white/10 font-semibold text-white" : "text-white/75 hover:bg-white/5 hover:text-white")}>
                    <Icon size={18} aria-hidden className={on ? "text-sun" : ""} />{label}
                    {href === "/admin/accounts" && requests > 0 && <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-sun px-1.5 text-xs font-bold text-ink">{requests}<span className="sr-only"> plan requests</span></span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function MobileNav({ requests }: { requests: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Menu" className="grid size-11 place-items-center rounded-lg border border-line lg:hidden"><Menu size={20} aria-hidden /></SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined} className="dark-area gap-6 border-0 bg-side p-4 text-white"><SheetTitle className="flex min-h-11 items-center px-3 text-lg font-semibold text-white">SiteChat AI</SheetTitle><Nav requests={requests} onPick={() => setOpen(false)} /></SheetContent>
    </Sheet>
  );
}

export function AdminMenu({ email }: { email: string }) {
  const [, start] = useTransition();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="Account menu" className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-paper"><span aria-hidden className="grid size-8 place-items-center rounded-full bg-side font-semibold text-sun">{email[0]?.toUpperCase()}</span><ChevronDown size={16} aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-1.5">
        <DropdownMenuLabel className="truncate font-normal text-soft">{email}</DropdownMenuLabel><DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10"><Link href="/" target="_blank"><ExternalLink aria-hidden />Open the public site</Link></DropdownMenuItem>
        <DropdownMenuItem asChild className="min-h-10"><Link href="/admin/settings"><Settings aria-hidden />Settings</Link></DropdownMenuItem>
        <DropdownMenuItem className="min-h-10" onSelect={() => start(() => logout())}><LogOut aria-hidden />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
