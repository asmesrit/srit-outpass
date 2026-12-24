// Address of the SRIT Apps portal, the page that lists every campus app.
// `||` rather than `??` so an empty value in the hosting settings also falls
// back to the default.
export const PORTAL_URL =
  process.env.NEXT_PUBLIC_PORTAL_URL || "https://apps.asmesrit.com";
