import Link from "next/link";
import { Toaster } from "@/components/ui/sonner";

/** Wraps the public site, sign-in pages and client portal. The admin panel has its own look. */
export function SiteTheme({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`site min-h-screen ${className}`}>
      <a href="#main" className="skip">Skip to main content</a>
      {children}
      <Toaster />
    </div>
  );
}

export function Mark({ size = 32, light = false }: { size?: number; light?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <path d="M5 3h22a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H13l-7 6v-6H5a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z" fill={light ? "#fff" : "var(--color-ink)"} />
      <path d="M7 9.5h18" stroke={light ? "var(--color-side)" : "#fff"} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M7 16.5h12" stroke="var(--color-sun)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return <Link href={href} className="display inline-flex min-h-11 items-center gap-2.5 text-xl font-bold"><Mark />SiteChat AI</Link>;
}
