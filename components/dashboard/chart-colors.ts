// =====================================================================
//  components/dashboard/chart-colors.ts                      Step 6.2
//  The ONLY colours the Dashboard charts use. Each was checked with a
//  colour-blindness / contrast validator against the white card
//  (#ffffff) — don't swap them by eye; re-run the checks if you do.
//
//    SERIES  #0b8466  brand green, saturated enough to read as a
//                     colour (chroma ≥ 0.10), 3:1+ on white.
//    MUTED   #9aa5a1  grey for the "context" series (Lost) next to
//                     the green: clearly different for everyone
//                     (ΔE 19 normal vision, 14 colour-blind). It is
//                     below 3:1 on white, so every chart also has a
//                     Table view showing the same numbers.
//    STAGES  five greens, light → dark, for the ordered stages
//            Identified → Submitted (each step clearly darker;
//            the lightest still 2.2:1 on white).
//
//  Red and amber are NOT used in charts: in this app they mean
//  "deadline urgent / soon" and nothing else.
// =====================================================================

export const CHART = {
  series: "#0b8466",
  muted: "#9aa5a1",
  // Identified, Qualifying, In progress, Under review, Submitted
  stages: ["#7dbba6", "#5ea38c", "#3f8a74", "#2a7360", "#1c5d4e"],
  // Chart furniture (not data)
  grid: "#e6ebe9",     // hairline gridlines
  baseline: "#c9d2ce", // the zero line
  band: "#f1f5f3",     // shading for months inside the chosen period
} as const;
