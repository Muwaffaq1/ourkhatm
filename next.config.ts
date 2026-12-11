import type { NextConfig } from "next";

// PostHog's region (us or eu), for the /ingest proxy that keeps ad blockers from dropping analytics.
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_REGION === 'eu' ? 'eu' : 'us';

const nextConfig: NextConfig = {
  // Analytics goes to PostHog through our own domain: /ingest/* is passed straight on.
  async rewrites() {
    return [
      { source: '/ingest/static/:path*', destination: `https://${posthogHost}-assets.i.posthog.com/static/:path*` },
      { source: '/ingest/array/:path*', destination: `https://${posthogHost}-assets.i.posthog.com/array/:path*` },
      { source: '/ingest/:path*', destination: `https://${posthogHost}.i.posthog.com/:path*` },
    ];
  },
  // PostHog's endpoints end in a slash; don't redirect them.
  skipTrailingSlashRedirect: true,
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
