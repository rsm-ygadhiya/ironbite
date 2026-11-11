import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page here is per-request personal data, so the simpler fully dynamic model is used
  // instead of Cache Components.
  // PGlite ships WebAssembly + data files; keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
