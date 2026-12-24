import { z } from "zod";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- intentional "no extra fields" default
export type ActionResult<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

/** Turns an error into a message for the admin. See the note in actions.ts. */
export function toActionResult(err: unknown): { ok: false; error: string } {
  if (err instanceof z.ZodError) {
    return { ok: false, error: err.issues[0]?.message ?? "Invalid input." };
  }
  // Firestore's own errors carry a numeric code, and mean nothing to a user.
  if (typeof (err as { code?: unknown })?.code === "number") {
    console.error(err);
    return { ok: false, error: "Could not save just now. Please try again." };
  }
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}