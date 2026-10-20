// =====================================================================
//  lib/pdf/fonts.ts                        *** SERVER ONLY ***  Step 7.3
//  The font for PDF exports: Public Sans, the same font as the app.
//
//  Why not PDF's built-in Helvetica? It can't show many European
//  letters (ł ń ś č ř ě ő ...), so a client like "Gdańsk Port" would
//  print wrongly. Public Sans covers all of them.
//
//  The two font files live in the project (assets/fonts/, with their
//  licence, OFL.txt — free to use and ship). They are read with fixed
//  paths so Next.js / Vercel bundle them with the export routes.
//
//  If the files are ever missing, PDFs still work with Helvetica (a
//  warning goes to the server log) instead of failing.
// =====================================================================

import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

const FAMILY = "PublicSans";
let family: string | null = null; // set on first use, then reused

// Font bytes → "data:" address, which react-pdf reads directly
const dataUrl = (bytes: Buffer) => `data:font/ttf;base64,${bytes.toString("base64")}`;

/** Registers the PDF font once and returns the family name to use. */
export function pdfFontFamily(): string {
  if (family) return family;

  try {
    // Fixed file paths (no variables) so the build can see and include them
    const regular = readFileSync(path.join(process.cwd(), "assets/fonts/PublicSans-Regular.ttf"));
    const semibold = readFileSync(path.join(process.cwd(), "assets/fonts/PublicSans-SemiBold.ttf"));
    Font.register({
      family: FAMILY,
      fonts: [
        { src: dataUrl(regular), fontWeight: 400 },
        { src: dataUrl(semibold), fontWeight: 600 },
      ],
    });
    family = FAMILY;
  } catch (error) {
    console.error("PDF font files missing in assets/fonts — using Helvetica instead:", error);
    family = "Helvetica";
  }

  // Never split words with hyphens (react-pdf does by default, which
  // breaks names like "Nordic Freight" into "Nor-dic")
  Font.registerHyphenationCallback((word) => [word]);
  return family;
}
