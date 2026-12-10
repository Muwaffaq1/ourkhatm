import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components hang on Cloudflare Workers for now (OpenNext support is in progress), so they stay off.
  // Lets a second local address (separate storage) act as another visitor in development.
  allowedDevOrigins: ["127.0.0.1", "ourkhatm.localhost", "192.168.0.120"],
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
