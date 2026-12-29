"use client";
import { ChevronDown, CircleHelp, CreditCard, Download, Globe, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/portal", label: "Websites", icon: Globe },
  { href: "/portal/plugin", label: "Plugin", icon: Download },
  { href: "/portal/plan", label: "Plan", icon: CreditCard },
  { href: "/portal/account", label: "Account", icon: UserRound },
  { href: "/help", label: "Help", icon: CircleHelp },
];

/** A side menu on wide screens and a bottom bar on phones, always with words beside the icons. */
export function PortalNav() {
  const here = usePathname();
  const path = here === "/portal/checkout" ? "/portal/plan" : here;
  return (
    <nav aria-label="Portal" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:static lg:border-0 lg:bg-transparent">
      <ul className="flex justify-around lg:flex-col lg:gap-1">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const on = href === "/portal" ? path === "/portal" || path.startsWith("/portal/websites") : path.startsWith(href);
          return (
            <li key={href} className="flex-1 lg:flex-none">
              <Link href={href} aria-current={on ? "page" : undefined}
                className={cn("flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-sm transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-4 lg:text-base", on ? "font-bold lg:bg-ink lg:text-white" : "font-medium text-soft hover:text-ink lg:hover:bg-line/60")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors lg:w-auto", on && "bg-sun lg:bg-transparent lg:text-sun")}><Icon size={21} aria-hidden /></span>{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AccountMenu({ name, email }: { name: string; email: string }) {
  const [, start] = useTransition();
  const item = "min-h-11 gap-3 rounded-lg px-3 text-base [&_svg]:!size-5";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="flex min-h-12 items-center gap-2 rounded-full border border-line py-1 pl-1.5 pr-3 font-semibold hover:border-ink">
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-sun font-bold">{name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden max-w-40 truncate sm:block">{name}</span><span className="sr-only sm:hidden">Account menu</span><ChevronDown size={18} aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl p-2">
        <DropdownMenuLabel className="truncate px-3 py-2 text-base font-normal text-soft">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className={item}><Link href="/portal/account"><UserRound aria-hidden />Account</Link></DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => start(() => logout())}><LogOut aria-hidden />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
