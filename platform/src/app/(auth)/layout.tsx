import { AuthAside } from "@/components/site/auth-aside";
import { Logo, SiteTheme } from "@/components/site/theme";

export const metadata = { robots: { index: false, follow: false } };
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteTheme className="lg:grid lg:grid-cols-[1.15fr_1fr]">
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-16">
        <header><Logo /></header>
        <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</main>
      </div>
      <AuthAside />
    </SiteTheme>
  );
}
