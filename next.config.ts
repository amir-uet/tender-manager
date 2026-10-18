// =====================================================================
//  next.config.ts   (project ROOT, next to package.json)
//
//  Tailwind CSS v4 setup for Next.js 16 + Turbopack.
//
//  Every .css file (e.g. app/globals.css) is passed through Tailwind's
//  official Turbopack loader, which turns  @import "tailwindcss";
//  and the class names used in your components into real CSS.
//
//  Package required: @tailwindcss/turbopack  (devDependency)
//  No postcss.config.mjs is needed with this setup.
// =====================================================================

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      // Run all CSS files through the Tailwind loader, output stays CSS
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
