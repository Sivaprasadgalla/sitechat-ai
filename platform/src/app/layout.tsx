import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { Poppins } from "next/font/google";
import { appUrl } from "@/lib/email";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-poppins", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "SiteChat AI", template: "%s · SiteChat AI" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistMono.variable} ${poppins.variable}`}>
      <body>{children}</body>
    </html>
  );
}
