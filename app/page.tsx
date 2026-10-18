// =====================================================================
//  app/page.tsx
//  The site root "/" has no content of its own — send everyone to the
//  dashboard. (proxy.ts will bounce them to /login first if needed.)
// =====================================================================

import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}
