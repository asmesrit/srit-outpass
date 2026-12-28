import type { NextRequest } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { BACKUP_SHEETS } from "@/lib/backup/sheets";
import { backupRef, hasBackupKey, type BackupState } from "@/lib/backup/state";
import { deleteOldNotifications } from "@/lib/backup/tidy";

// Used only by the backup program on the server PC (backup-program/backup.ps1),
// which signs in with the backup key instead of a session.
//   GET                          the list of sheets and the server's time
//   GET ?sheet=NAME&since=&after=  one page of a sheet
//   POST {action}                "saved", "failed" or "tidy"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const refused = () => json({ error: "The backup key is wrong or was replaced." }, 401);

function failed(err: unknown) {
  console.error("Backup request failed", err);
  return json({ error: "The database could not be read just now." }, 503);
}

const isTime = (value: string) => !Number.isNaN(Date.parse(value));

export async function GET(request: NextRequest) {
  try {
    if (!(await hasBackupKey(request))) return refused();
    const params = request.nextUrl.searchParams;
    const name = params.get("sheet");
    if (!name) {
      return json({
        now: new Date().toISOString(),
        sheets: BACKUP_SHEETS.map(({ name, title, keepOld, columns }) => ({
          name,
          title,
          keepOld,
          columns,
        })),
      });
    }

    const sheet = BACKUP_SHEETS.find((s) => s.name === name);
    const since = params.get("since") ?? "";
    if (!sheet || (since && !isTime(since))) return json({ error: "Unknown request." }, 400);
    return json(await sheet.read(since, params.get("after") || null));
  } catch (err) {
    return failed(err);
  }
}

const report = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("saved"),
    file: z.string().max(200),
    passes: z.number().int().nonnegative(),
    coveredTo: z.string().refine(isTime),
    computer: z.string().max(100),
    warning: z.string().max(500).optional(),
  }),
  z.object({ action: z.literal("failed"), error: z.string().max(500) }),
  z.object({ action: z.literal("tidy") }),
]);

export async function POST(request: NextRequest) {
  try {
    if (!(await hasBackupKey(request))) return refused();
    const parsed = report.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "Unknown request." }, 400);
    const body = parsed.data;
    const now = new Date().toISOString();

    if (body.action === "tidy") return json(await deleteOldNotifications());

    if (body.action === "failed") {
      await backupRef().set({ lastError: body.error, lastErrorAt: now }, { merge: true });
      return json({ ok: true });
    }

    await adminDb.runTransaction(async (tx) => {
      const before = ((await tx.get(backupRef())).data() as BackupState | undefined) ?? {};
      // Passes are never taken out of the file, so fewer means the PC lost its copy.
      const lost =
        before.passes !== undefined && body.passes < before.passes
          ? `The file holds ${body.passes} passes, but the one before held ${before.passes}. Keep the older files: passes removed from the database are only in those.`
          : null;
      tx.set(
        backupRef(),
        {
          lastSuccessAt: now,
          coveredTo: body.coveredTo < now ? body.coveredTo : now,
          file: body.file,
          passes: body.passes,
          computer: body.computer,
          warning: [lost, body.warning].filter(Boolean).join(" ") || null,
          lastError: null,
          lastErrorAt: null,
          warnedAt: null,
        } satisfies BackupState,
        { merge: true }
      );
    });
    return json({ ok: true });
  } catch (err) {
    return failed(err);
  }
}
