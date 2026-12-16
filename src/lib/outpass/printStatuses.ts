import type { OutpassStatus } from "@/lib/types";

// Statuses an outpass must be in for a print request to be created or
// fulfilled. Shared between src/lib/outpass/studentActions.ts
// (requestPrint), src/lib/outpass/printShopActions.ts (markPrinted), and
// the print-shop queue page — pulled out of studentActions.ts because that
// file has a top-level "use server" directive, which requires every one of
// its exports to be an async function (a plain array export breaks the
// build).
export const PRINTABLE_STATUSES: OutpassStatus[] = ["PASS_ISSUED", "OUT"];
