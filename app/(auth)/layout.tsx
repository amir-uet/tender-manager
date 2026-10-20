// =====================================================================
//  app/(auth)/layout.tsx
//  Layout for every page inside the (auth) group: login, reset-password,
//  set-password. Centres the content on a plain background.
//  (The folder name in brackets is a "route group": it does NOT appear
//   in the URL, so the page is still /login.)
//
//  STEP 8.5 CHANGE: a "Privacy notice" link under the card, so people
//  can read how their data is used BEFORE they sign in or set a password.
// =====================================================================

import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      {children}

      <footer>
        <Link
          href="/privacy"
          className="inline-block px-2 py-2 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Privacy notice
        </Link>
      </footer>
    </main>
  );
}
