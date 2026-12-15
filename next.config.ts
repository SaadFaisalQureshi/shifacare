import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // App is fully session-driven (cookies on every page) -> classic dynamic rendering, no Cache Components.
  cacheComponents: false,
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
