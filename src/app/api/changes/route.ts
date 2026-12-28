import { createHash } from "crypto";
import { after, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { getLatestNotificationId } from "@/lib/notifications";
import { syncPassLifecycle } from "@/lib/outpass/lifecycle";
import { getQueuedPasses, getRecentGatePasses } from "@/lib/outpass/livePasses";
import { REFRESH_VIEWS, type RefreshView } from "@/lib/refreshViews";
import { getTodaysOutpasses } from "@/lib/security/todayRoster";
import { getClassesForTutor } from "@/lib/tutor/routing";
import type { Outpass } from "@/lib/types";
import { getPassesConcerningWarden } from "@/lib/warden/routing";

// Tells an open page whether anything it shows has changed, so it re-reads its
// data only when there is something new (see src/components/AutoRefresh.tsx).
//   ?pass=ID    that one pass
//   ?view=NAME  one of the lists below, for the signed-in person
//   (neither)   any pass at all
// The views answer from lists kept in memory, so 30 wardens with a page open
// cost hardly more than one.

// Everyone watching a shared list asks the same question; answer them from
// one read.
const SHARED_ANSWER_MS = 10 * 1000;
let latest: { version: string; at: number } | null = null;

async function latestChange(): Promise<string> {
  if (latest && Date.now() - latest.at < SHARED_ANSWER_MS) return latest.version;
  const at = Date.now();
  const snap = await adminDb
    .collection("outpasses")
    .orderBy("updatedAt", "desc")
    .limit(1)
    .select("updatedAt")
    .get();
  const doc = snap.docs[0];
  latest = { version: doc ? `${doc.id} ${doc.data().updatedAt}` : "", at };
  return latest.version;
}

// How old the lists in memory may be when answering a check.
const VIEW_MAX_AGE_MS = 25 * 1000;

async function passChange(id: string): Promise<string> {
  if (!/^[\w-]+$/.test(id)) return "";
  // Students mostly watch a pass that is still in the approval queue.
  const queued = (await getQueuedPasses(VIEW_MAX_AGE_MS)).find((o) => o.id === id);
  if (queued) return queued.updatedAt;
  const [snap] = await adminDb.getAll(adminDb.collection("outpasses").doc(id), {
    fieldMask: ["updatedAt"],
  });
  return (snap?.data()?.updatedAt as string | undefined) ?? "";
}

const CLASSES_MAX_AGE_MS = 10 * 60 * 1000;
const tutorClasses = new Map<string, { at: number; classes: Set<string> }>();

const classKey = (c: { className: string; year: string }) => `${c.className}|${c.year}`;

async function classesOf(uid: string): Promise<Set<string>> {
  const known = tutorClasses.get(uid);
  if (known && Date.now() - known.at < CLASSES_MAX_AGE_MS) return known.classes;
  const classes = new Set((await getClassesForTutor(uid)).map(classKey));
  tutorClasses.set(uid, { at: Date.now(), classes });
  return classes;
}

function fingerprint(passes: Outpass[]): string {
  const parts = passes.map((o) => `${o.id} ${o.updatedAt}`).sort();
  return createHash("sha256").update(parts.join("\n")).digest("base64url");
}

async function viewChange(view: RefreshView, uid: string): Promise<string> {
  switch (view) {
    case "warden":
      return fingerprint(await getPassesConcerningWarden(uid, VIEW_MAX_AGE_MS));
    case "tutor": {
      const classes = await classesOf(uid);
      const queued = await getQueuedPasses(VIEW_MAX_AGE_MS);
      return fingerprint(queued.filter((o) => classes.has(classKey(o.studentSnapshot))));
    }
    case "queue":
      return fingerprint(await getQueuedPasses(VIEW_MAX_AGE_MS));
    case "gate": {
      const lists = await Promise.all([
        getTodaysOutpasses(VIEW_MAX_AGE_MS),
        getRecentGatePasses(VIEW_MAX_AGE_MS),
      ]);
      return fingerprint(lists.flat());
    }
    case "notifications":
      return getLatestNotificationId(uid);
  }
}

export async function GET(request: NextRequest) {
  const session = (await cookies()).get("session")?.value;
  let uid: string;
  try {
    // Only the signature is checked: the answer is just a change marker, and
    // the page that then reloads does the full check.
    uid = (await adminAuth.verifySessionCookie(session ?? "")).uid;
  } catch {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  // Pages left open no longer reload by themselves when nothing changes, so
  // keep overdue passes moving from here as well.
  after(syncPassLifecycle);

  const passId = request.nextUrl.searchParams.get("pass");
  const view = REFRESH_VIEWS.find((name) => name === request.nextUrl.searchParams.get("view"));
  const version = passId
    ? await passChange(passId)
    : view
      ? await viewChange(view, uid)
      : await latestChange();
  return Response.json({ version }, { headers: { "Cache-Control": "no-store" } });
}
