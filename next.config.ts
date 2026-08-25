import type { NextConfig } from "next";

// Fully static site (all data is local JSON) — exported to out/ and hosted
// on GitHub Pages as a project site under /japan-trip.
const basePath = "/japan-trip";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  // Absolute paths hardcoded outside Next's URL rewriting (MapLibre worker,
  // image paths in places.json) read this; see TripMap.tsx and lib/data.ts.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
