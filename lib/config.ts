// =====================================================================
//  lib/config.ts
//  App-wide settings that come from environment variables.
//
//  APP_TIMEZONE
//    Every date and deadline in the app is shown in ONE company time
//    zone, so "Due today" means the same thing on the server (Vercel
//    runs in UTC) and for every person on the team.
//    Set NEXT_PUBLIC_APP_TIMEZONE in .env.local and in Vercel, e.g.
//      NEXT_PUBLIC_APP_TIMEZONE=Europe/Berlin
//      NEXT_PUBLIC_APP_TIMEZONE=Asia/Karachi
//    Full list: https://en.wikipedia.org/wiki/List_of_tz_database_time_zones
// =====================================================================

export const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Europe/Berlin";

// Number and date formats: day-month-year, as used in Europe
export const APP_LOCALE = "en-GB";
