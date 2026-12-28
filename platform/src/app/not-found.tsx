import Link from "next/link";
import { Logo, SiteTheme } from "@/components/site/theme";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <SiteTheme className="flex flex-col px-5 py-6 lg:px-8">
      <header><Logo /></header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center py-16">
        <h1 className="text-5xl font-extrabold sm:text-7xl">We couldn’t find <span className="bg-sun px-2">that page</span></h1>
        <p className="mt-6 text-xl text-soft">It may have moved, or the address is wrong.</p>
        <div className="mt-8"><Link href="/" className="btn btn-main">Go to the start page</Link></div>
      </main>
    </SiteTheme>
  );
}
