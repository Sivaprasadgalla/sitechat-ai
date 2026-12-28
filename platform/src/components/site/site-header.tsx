import Link from "next/link";
import { supportEmail } from "@/lib/email";
import { MobileMenu } from "./mobile-menu";
import { LINKS } from "./links";
import { Logo } from "./theme";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-2.5 lg:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="group flex min-h-12 items-center px-4 font-medium">
              <span className="marked group-hover:bg-[length:100%_100%]">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className="flex min-h-12 items-center px-4 font-medium hover:underline hover:underline-offset-4">Sign in</Link>
          <Link href="/register" className="btn btn-main">Start free</Link>
        </div>
        <MobileMenu />
      </div>
    </header>
  );
}

export function SiteFooter() {
  const contact = supportEmail();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-4 px-5 py-10 lg:px-8">
        <Logo />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7">
          {[...LINKS, ["/privacy", "Privacy"] as const, ["/login", "Sign in"] as const].map(([href, label]) => <Link key={href} href={href} className="flex min-h-11 items-center underline-offset-4 hover:underline">{label}</Link>)}
          {contact && <a href={`mailto:${contact}`} className="flex min-h-11 items-center underline-offset-4 hover:underline">Contact</a>}
        </nav>
      </div>
    </footer>
  );
}
