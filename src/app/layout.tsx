import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { readSiteUrl } from "@/server/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Absolute base for canonical, Open Graph and X URLs (SITE_URL, else Vercel's production domain).
const siteUrl = readSiteUrl(process.env) ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "TokenWise — LLM cost optimizer",
  description: "See what your LLM workload costs and where you could save.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
