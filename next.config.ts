import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  /* config options here */
  // This app is entirely auth-gated, per-user dynamic content (dashboards,
  // queues, account data) — there is nothing to statically prerender, so
  // cacheComponents/PPR's extra Suspense/"use cache" requirements add
  // friction with no benefit here.
  //
  // firebase-admin pulls in jwks-rsa -> jose, and jose's ESM build breaks
  // when Turbopack bundles it into the serverless function chunk (works
  // fine in `next dev`, which doesn't bundle this way, but fails at
  // runtime on Vercel with "ERR_REQUIRE_ESM"). Marking firebase-admin as
  // external leaves it to be resolved normally from node_modules at
  // runtime instead of being pre-bundled.
  serverExternalPackages: ["firebase-admin"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
});

export default withPWA(nextConfig);
