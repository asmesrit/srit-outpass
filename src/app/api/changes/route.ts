import { after, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { syncPassLifecycle } from "@/lib/outpass/lifecycle";

// Tells an open page whether any pass (or, with `?pass=`, that one pass) has
// changed, so it re-reads its data only when there is something new — see
// src/components/AutoRefresh.tsx. Costs at most one read.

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

async function passChange(id: string): Promise<string> {
  if (!/^[\w-]+$/.test(id)) return "";
  const [snap] = await adminDb.getAll(adminDb.collection("outpasses").doc(id), {
    fieldMask: ["updatedAt"],
  });
  return (snap?.data()?.updatedAt as string | undefined) ?? "";
}

export async function GET(request: NextRequest) {
  const session = (await cookies()).get("session")?.value;
  try {
    // Only the signature is checked: the answer is just a change marker, and
    // the page that then reloads does the full check.
    await adminAuth.verifySessionCookie(session ?? "");
  } catch {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  // Pages left open no longer reload by themselves when nothing changes, so
  // keep overdue passes moving from here as well.
  after(syncPassLifecycle);

  const passId = request.nextUrl.searchParams.get("pass");
  const version = passId ? await passChange(passId) : await latestChange();
  return Response.json({ version }, { headers: { "Cache-Control": "no-store" } });
}
