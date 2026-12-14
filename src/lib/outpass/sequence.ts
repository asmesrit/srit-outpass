import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { generatePassCode } from "@/lib/outpass/stateMachine";

const COUNTER_DOC_PATH = ["counters", "outpassSequence"] as const;

/** Atomically increments the global outpass counter and returns the new value. */
async function getNextSequenceNumber(): Promise<number> {
  const ref = adminDb.collection(COUNTER_DOC_PATH[0]).doc(COUNTER_DOC_PATH[1]);
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = (snap.data()?.value as number | undefined) ?? 0;
    const next = current + 1;
    tx.set(ref, { value: next }, { merge: true });
    return next;
  });
}

/** Reserves the next sequence number and returns a ready-to-use passCode, e.g. "SRIT-2026-000482". */
export async function reserveNextPassCode(): Promise<string> {
  const seq = await getNextSequenceNumber();
  return generatePassCode(seq);
}
