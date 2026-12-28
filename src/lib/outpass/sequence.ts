import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { runBusyTransaction } from "@/lib/firebase/retry";
import { generatePassCode } from "@/lib/outpass/stateMachine";

const COUNTER_DOC_PATH = ["counters", "outpassSequence"] as const;

/** Atomically moves the global outpass counter on by `count` and returns the first new value. */
async function takeNumbers(count: number): Promise<number> {
  const ref = adminDb.collection(COUNTER_DOC_PATH[0]).doc(COUNTER_DOC_PATH[1]);
  return runBusyTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = (snap.data()?.value as number | undefined) ?? 0;
    tx.set(ref, { value: current + count }, { merge: true });
    return current + 1;
  });
}

// Every new pass changes the same counter. Many students submitting together
// used to collide there and half of them got an error, so whoever arrives while
// the counter is busy waits and gets a number from the next group's single turn.
interface Waiting {
  resolve: (number: number) => void;
  reject: (reason: unknown) => void;
}
let waiting: Waiting[] = [];
let handingOut = false;

async function handOutNumbers(): Promise<void> {
  if (handingOut) return;
  handingOut = true;
  while (waiting.length > 0) {
    const group = waiting;
    waiting = [];
    try {
      const first = await takeNumbers(group.length);
      group.forEach((w, i) => w.resolve(first + i));
    } catch (err) {
      group.forEach((w) => w.reject(err));
    }
  }
  handingOut = false;
}

/** Reserves the next sequence number and returns a ready-to-use passCode, e.g. "SRIT-2026-000482". */
export async function reserveNextPassCode(): Promise<string> {
  const number = new Promise<number>((resolve, reject) => waiting.push({ resolve, reject }));
  void handOutNumbers();
  return generatePassCode(await number);
}
