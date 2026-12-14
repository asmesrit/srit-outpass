import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  /* config options here */
  // This app is entirely auth-gated, per-user dynamic content (dashboards,
  // queues, account data) — there is nothing to statically prerender, so
  // cacheComponents/PPR's extra Suspense/"use cache" requirements add
  // friction with no benefit here.
  //
  // firebase-admin pulls in jwks-rsa, which does `require('jose')` — but
  // jose v6 is pure ESM (no CommonJS build at all). Turbopack's production
  // build handles this via its own runtime `externalImport` shim, which
  // throws ERR_REQUIRE_ESM where a plain Node `require()` would succeed
  // (Node 22+ supports synchronously requiring real ESM). This never shows
  // up in `next dev` (different, non-bundled module resolution) — it only
  // breaks once deployed. The actual fix is forcing the production build
  // to use webpack instead of Turbopack (see the `build` script in
  // package.json: `next build --webpack`), which bundles this chain
  // correctly. serverExternalPackages is kept alongside it so firebase-admin
  // still resolves via plain Node `require()` at runtime rather than being
  // pre-bundled, which is the more robust combination either way.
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
