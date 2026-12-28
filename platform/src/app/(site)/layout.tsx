import { SiteFooter, SiteHeader } from "@/components/site/site-header";
import { SiteTheme } from "@/components/site/theme";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteTheme><SiteHeader /><main id="main">{children}</main><SiteFooter /></SiteTheme>;
}
