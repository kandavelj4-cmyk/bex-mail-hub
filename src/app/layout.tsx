import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BEX Mail Hub — Multi-Mailbox Admin",
  description:
    "Unified multi-mailbox Gmail admin hub for managing up to 10 accounts, permanent mail archival, filtering, and PDF/Excel export.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full bg-white text-[#0A0A0A] antialiased selection:bg-[#FF3B6B]/15 selection:text-[#0A0A0A]">
        {children}
      </body>
    </html>
  );
}
