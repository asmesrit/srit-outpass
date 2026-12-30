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
  // Read from disk by the routes that build the backup setup file and the leave form.
  outputFileTracingIncludes: {
    "/api/backup/setup": ["./backup-program/**"],
    "/api/leave-form/*": ["./public/logos/srit.png"],
  },
  experimental: {
    // A page opened again within this many seconds is shown as it was, without
    // reading the database. AutoRefresh then reloads it if something changed.
    staleTimes: { dynamic: 120 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Firebase Auth's signInWithPopup (Google sign-in) needs to poll the
  // popup window's `closed` property to detect cancellation. The default
  // Cross-Origin-Opener-Policy ("same-origin") blocks that cross-window
  // access even though it's not a security issue here — this relaxed value
  // is Google's own documented fix for exactly this warning/breakage.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          // Other sites can't show the app inside their own page, where a warden
          // could be tricked into pressing Approve.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  // `/` here is a pure auth-state redirect (to a role's dashboard or
  // /login), not stable content, so a cached fallback copy of it is
  // actively wrong to ever serve. cacheStartUrl: false alone doesn't
  // actually stop this: the plugin's "dynamicStartUrl" feature (default
  // on) unconditionally registers a NetworkFirst route for the start URL
  // using `nextConfig.basePath` — directly, not the plugin's own
  // normalized "basePath || '/'" fallback used everywhere else — so with
  // no basePath configured (our case), that registration's urlPattern is
  // literally `undefined`, which Workbox then resolves to the URL
  // ".../undefined". That's exactly the 404 the installed app hit on
  // every launch. Turning the whole feature off removes the bad
  // registration entirely; we don't need any start-url rewriting anyway.
  cacheStartUrl: false,
  dynamicStartUrl: false,
  // On by default: it reloads the page whenever the phone gets its connection
  // back, which would clear a half-filled leave form.
  reloadOnOnline: false,
  // Custom runtimeCaching rules are checked in registration order and run
  // ALONGSIDE the plugin's defaults (extendDefaultRuntimeCaching: true,
  // a top-level option, NOT nested under workboxOptions) rather than
  // replacing them — without it, the rule below would become the ONLY
  // runtime-caching rule in the whole service worker.
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    runtimeCaching: [
      {
        // The default `/api/*` rule is NetworkFirst with a 10s timeout,
        // which falls back to a cached response (for up to 24h) if a slow
        // cold-start PDF render exceeds that — serving a stale/outdated
        // pass PDF is worse than a failed request here, so this route
        // always hits the network, never the cache. The same goes for the
        // change marker (a cached answer would hide new changes), and for
        // signatures, leave forms and exports (which must not outlive the session on
        // a shared phone).
        urlPattern: /\/api\/(pdf\/|leave-form\/|signature\/|changes|backup|export).*/,
        handler: "NetworkOnly",
      },
    ],
  },
});

export default withPWA(nextConfig);
