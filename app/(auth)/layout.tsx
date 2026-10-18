// =====================================================================
//  app/(auth)/layout.tsx
//  Layout for every page inside the (auth) group: login, reset-password.
//  Just centres the content on a plain background.
//  (The folder name in brackets is a "route group": it does NOT appear
//   in the URL, so the page is still /login.)
// =====================================================================

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      {children}
    </main>
  );
}
