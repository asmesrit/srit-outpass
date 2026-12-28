import "server-only";

import type { Transaction } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";

const MAX_TRIES = 6;
const FIRESTORE_ABORTED = 10;

/**
 * Runs a transaction on a document many people change at once, trying again
 * after a random pause if another server got in the way.
 */
export async function runBusyTransaction<T>(change: (tx: Transaction) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await adminDb.runTransaction(change);
    } catch (err) {
      const collided = (err as { code?: unknown }).code === FIRESTORE_ABORTED;
      if (!collided || attempt === MAX_TRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 250 * attempt));
    }
  }
}
