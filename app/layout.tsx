import type { Metadata, Viewport } from "next";
import { Outfit, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Self-hosted at build time by next/font: Outfit for display, Geist for text, Geist Mono for SQL.
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://supa-secure.vercel.app"),
  title: "SupaSecure",
  description: "Hack a Supabase app. Then fix it. Play solo, no signup.",
};

export const viewport: Viewport = { themeColor: "#f3f3ef", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full scroll-smooth ${outfit.variable} ${geist.variable} ${geistMono.variable}`}>
      <body className="flex min-h-full flex-col">
        {children}
        {/* Broadcast finish: film grain + faint scanlines over every page. Decorative only. */}
        <div aria-hidden className="tv-grain" />
        <div aria-hidden className="tv-lines" />
      </body>
    </html>
  );
}
