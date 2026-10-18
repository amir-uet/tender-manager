// =====================================================================
//  lib/utils.ts
//
//  Re-exports cn() from shadcn's "cn" package, so code can import it
//  from "@/lib/utils" (older shadcn style) or from "cn" directly (what
//  your shadcn components do). Both give the same function.
//
//  What cn() does:
//    - joins class names, skipping false/undefined ones
//          cn("p-2", isActive && "bg-primary")
//    - resolves Tailwind conflicts so the LAST one wins
//          cn("p-2", "p-4")  →  "p-4"
//
//  Package required: cn  (replaces the older clsx + tailwind-merge pair)
// =====================================================================

export { cn } from "cn";
