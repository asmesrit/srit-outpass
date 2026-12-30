"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { thisYear } from "@/lib/formatDate";
import { findOutpassByCode } from "@/lib/outpass/findPass";
import { getPassesLeavingToday, getQueuedPasses, getRecentGatePasses, PASS_LIST_FIELDS } from "@/lib/outpass/livePasses";
import { getPassAccess } from "@/lib/outpass/passAccess";
import { STAFF_ROLES } from "@/lib/roles";
import type { Outpass, OutpassStatus } from "@/lib/types";

// Scanning or searching for a pass. Both lead to /staff/pass/[id], which shows
// everything about it and whatever this person can do next.

export type LocateOutpassResult =
  | { ok: true; redirectUrl: string; message: string }
  | { ok: false; error: string };

function failure(err: unknown): { ok: false; error: string } {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

/** Finds the pass in a scanned QR code. */
export async function locateOutpassForStaff(code: string): Promise<LocateOutpassResult> {
  const user = await requireRole(STAFF_ROLES);
  try {
    const trimmed = code.trim();
    if (!trimmed) throw new Error("No code scanned.");
    const outpass = await findOutpassByCode(trimmed);
    const { refusal } = await getPassAccess(user, outpass);
    if (refusal) throw new Error(refusal);
    return {
      ok: true,
      redirectUrl: `/staff/pass/${outpass.id}`,
      message: `Opening ${outpass.studentSnapshot.name}'s pass.`,
    };
  } catch (err) {
    return failure(err);
  }
}

export interface FoundPass {
  id: string;
  name: string;
  passCode: string;
  status: OutpassStatus;
  leavingDateTime: string;
}

export type SearchPassesResult = { ok: true; passes: FoundPass[] } | { ok: false; error: string };

const MAX_RESULTS = 10;

/**
 * Finds passes by pass code (or just its last digits), register number, or
 * part of a student's name. Names are looked up among current passes only,
 * which are already in memory.
 */
export async function searchPasses(text: string): Promise<SearchPassesResult> {
  const user = await requireRole(STAFF_ROLES);
  try {
    const term = text.trim().replace(/\s+/g, " ");
    if (term.length < 2) throw new Error("Type a pass code, register number or name.");
    const passes = adminDb.collection("outpasses");
    const found = new Map<string, Outpass>();
    const add = (docs: { id: string; data(): object | undefined }[]) =>
      docs.forEach((doc) => found.set(doc.id, { ...doc.data(), id: doc.id } as Outpass));

    // The last digits alone. Numbers don't start again each year, so the same
    // digits can't mean two passes, and one from before New Year is found too.
    const codes = /^\d{1,6}$/.test(term)
      ? [thisYear(), thisYear() - 1].map((year) => `SRIT-${year}-${term.padStart(6, "0")}`)
      : [term.toUpperCase()];
    if (codes[0]!.startsWith("SRIT-")) {
      add((await passes.where("passCode", "in", codes).select(...PASS_LIST_FIELDS).get()).docs);
    }
    const students = await adminDb
      .collection("users")
      .where("registerNumber", "==", term.toUpperCase())
      .limit(1)
      .select()
      .get();
    const student = students.docs[0];
    if (student) {
      const latest = await passes
        .where("studentId", "==", student.id)
        .orderBy("createdAt", "desc")
        .limit(5)
        .select(...PASS_LIST_FIELDS)
        .get();
      add(latest.docs);
    }
    if (found.size === 0 && term.length >= 3 && !/^\d+$/.test(term)) {
      const lists = await Promise.all([
        getQueuedPasses(),
        getPassesLeavingToday(),
        getRecentGatePasses(),
      ]);
      for (const outpass of lists.flat()) {
        if (outpass.studentSnapshot.name.toLowerCase().includes(term.toLowerCase())) {
          found.set(outpass.id, outpass);
        }
      }
    }

    const allowed: FoundPass[] = [];
    let refusal: string | null = null;
    for (const outpass of found.values()) {
      if (allowed.length === MAX_RESULTS) break;
      const access = await getPassAccess(user, outpass);
      if (access.refusal) {
        refusal = access.refusal;
        continue;
      }
      allowed.push({
        id: outpass.id,
        name: outpass.studentSnapshot.name,
        passCode: outpass.passCode,
        status: outpass.status,
        leavingDateTime: outpass.leavingDateTime,
      });
    }
    if (allowed.length === 0) throw new Error(refusal ?? "No pass found. Check the spelling or number.");
    return { ok: true, passes: allowed };
  } catch (err) {
    return failure(err);
  }
}
