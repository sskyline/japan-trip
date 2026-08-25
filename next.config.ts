import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully static site (all data is local JSON) — exported to out/ and hosted
  // on GitHub Pages at the account root domain, so no basePath is needed.
  output: "export",
};

export default nextConfig;
