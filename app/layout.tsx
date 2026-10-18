// =====================================================================
//  app/layout.tsx   (ROOT layout — wraps every page in the app)
//
//  Loads the fonts and sets the browser-tab title.
//
//  FONT FIX: globals.css styles all text with  var(--font-sans).
//  The original file loaded Geist under the name "--font-geist-sans",
//  which nothing used, so the browser fell back to its default font.
//  Public Sans is now loaded under the exact name "--font-sans".
//
//  Public Sans was designed for government / public-sector websites —
//  a natural fit for a tender (public procurement) tool. It is a
//  variable font, so every weight (400, 500, 600, 700...) is included.
// =====================================================================

import type { Metadata } from "next";
import { Geist_Mono, Public_Sans } from "next/font/google";
import "./globals.css";

// Main font for all text → fills var(--font-sans)
const publicSans = Public_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap", // show text immediately, swap in the font when loaded
});

// Monospace font for the rare  font-mono  text → fills var(--font-geist-mono)
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // A page can set  export const metadata = { title: "Tenders" }  and the
  // tab will read "Tenders | Tender Manager"
  title: {
    default: "Tender Manager",
    template: "%s | Tender Manager",
  },
  description: "Manage tenders, documents, tasks and deadlines in one place.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${publicSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
