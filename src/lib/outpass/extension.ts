import type { Outpass } from "@/lib/types";

// A new extension request can't be made once we're this close to (or
// past) the current expected return time. Plain constants/functions
// live outside extensionActions.ts since a "use server" file may only
// export async functions.
export const EXTENSION_CUTOFF_HOURS = 6;

/**
 * The latest moment a student may still submit an extension request for
 * this outpass, given its CURRENT expected return time. Used both by
 * requestExtension() to validate server-side and by the student pass page
 * to decide whether to show the request form at all.
 */
export function extensionRequestDeadline(outpass: Outpass): Date {
  return new Date(
    new Date(outpass.enteringDateTimeExpected).getTime() - EXTENSION_CUTOFF_HOURS * 60 * 60 * 1000
  );
}
