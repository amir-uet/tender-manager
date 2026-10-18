// =====================================================================
//  lib/tender-input.ts
//  The rules for what a tender form may contain. Used by the server
//  action (the real check) and shared with the form for its options.
//  Step 2.3's "Edit tender" form reuses exactly the same rules.
// =====================================================================

import { z } from "zod";

// Currencies offered in the dropdown. The app's default currency
// (app_settings → default_currency) is added if it isn't listed.
export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "AED", "SAR", "PKR"];

export const PRIORITY_LABELS = { low: "Low", medium: "Medium", high: "High" } as const;
export type Priority = keyof typeof PRIORITY_LABELS;

// Empty text box → null in the database
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((v) => (v === "" ? null : v));

export const TenderInputSchema = z.object({
  referenceNo: z
    .string()
    .trim()
    .min(3, "Enter a reference number.")
    .max(30, "Keep the reference under 30 characters.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9\-/_.]*$/, "Use letters, numbers and - / _ . only (no spaces)."),
  title: z
    .string()
    .trim()
    .min(3, "Enter a title.")
    .max(200, "Keep the title under 200 characters."),
  clientName: z
    .string()
    .trim()
    .min(2, "Enter the client.")
    .max(150, "Keep the client name under 150 characters."),
  category: optionalText(80, "Keep the category under 80 characters."),
  description: optionalText(5000, "Keep the description under 5,000 characters."),
  priority: z.enum(["low", "medium", "high"]),
  estimatedValue: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v.replace(/[\s,]/g, ""))))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Enter a positive amount, e.g. 120000."),
  currency: z.string().regex(/^[A-Z]{3}$/, "Choose a currency."),
  deadlineDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date."),
  deadlineTime: z
    .string()
    .refine((v) => v === "" || /^\d{2}:\d{2}$/.test(v), "Enter a valid time."),
  ownerId: z.uuid().nullable(),
});

// What the form sends (all strings except owner, before cleaning)
export type TenderInput = z.input<typeof TenderInputSchema>;

// Result returned to the form. fieldErrors puts each message next to
// the field it belongs to.
export type TenderActionResult =
  | { ok: true; id: string; message: string }
  | { ok: false; error: string; fieldErrors?: Partial<Record<keyof TenderInput, string>> };

// Zod issues → { title: "Enter a title.", ... } (first message per field)
export function toFieldErrors(error: z.ZodError): Partial<Record<keyof TenderInput, string>> {
  const out: Partial<Record<keyof TenderInput, string>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof TenderInput;
    if (field && !out[field]) out[field] = issue.message;
  }
  return out;
}
