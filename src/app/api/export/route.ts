import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getPassCells, PASS_COLUMNS } from "@/lib/backup/sheets";
import { CSV_START, csvLine } from "@/lib/csv";
import { adminDb } from "@/lib/firebase/admin";
import { readExportRange } from "@/lib/outpass/exportRange";
import { STATUS_LABELS } from "@/lib/outpass/statusLabels";
import { coversAllBlocks, hasAnyRole } from "@/lib/roles";
import { keepForWarden } from "@/lib/warden/routing";
import type { Outpass } from "@/lib/types";

// A year of passes is too much to hold at once, or to send as one answer.
const STEP_MS = 7 * 24 * 60 * 60 * 1000;
const STATUS_COLUMN = PASS_COLUMNS.indexOf("Status");

/**
 * The passes leaving between two days, as a CSV file: every block's for the
 * admin and the Chief Warden, and only their own students' for other wardens.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !hasAnyRole(user.roles, ["admin", "head_warden", "chief_warden", "deputy_warden"])) {
    return new Response("Not found", { status: 404 });
  }
  const params = request.nextUrl.searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const range = readExportRange(from, to);
  if (!range.ok) return new Response(range.error, { status: 400 });

  const wardenUid = coversAllBlocks(user) ? null : user.uid;
  const cellsOf = await getPassCells();

  async function readLines(start: string, end: string): Promise<string> {
    const snap = await adminDb
      .collection("outpasses")
      .where("leavingDateTime", ">=", start)
      .where("leavingDateTime", "<", end)
      .orderBy("leavingDateTime")
      .get();
    const passes = snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass);
    return (await keepForWarden(passes, wardenUid))
      .map((outpass) => {
        const cells = cellsOf(outpass);
        cells[STATUS_COLUMN] = STATUS_LABELS[outpass.status] ?? outpass.status;
        return csvLine(cells);
      })
      .join("");
  }

  const encoder = new TextEncoder();
  let next = range.start;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(CSV_START + csvLine(PASS_COLUMNS)));
    },
    async pull(controller) {
      try {
        while (next < range.end) {
          const stepEnd = new Date(Date.parse(next) + STEP_MS).toISOString();
          const end = stepEnd < range.end ? stepEnd : range.end;
          const lines = await readLines(next, end);
          next = end;
          // Nothing more is asked for until something is sent, so skip empty weeks here.
          if (lines) return controller.enqueue(encoder.encode(lines));
        }
        controller.close();
      } catch (err) {
        console.error("export failed", err);
        // Breaks the download, so nobody gets a file with days missing.
        controller.error(err);
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="Outpass_${from}_to_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
