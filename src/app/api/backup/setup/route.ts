import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";

const readPart = (name: string) =>
  readFile(path.join(process.cwd(), "backup-program", name), "utf8");

/** The one file the admin runs on the server PC, with this site's address filled in. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user?.roles.includes("admin")) return new Response("Not found", { status: 404 });

  const [start, setup, program] = await Promise.all([
    readPart("start.cmd"),
    readPart("setup.ps1"),
    readPart("backup.ps1"),
  ]);
  const file = [
    start,
    "#---SETUP---",
    setup.replace("__SITE__", request.nextUrl.origin),
    "#---PROGRAM---",
    program,
  ]
    .join("\n")
    .replace(/\r?\n/g, "\r\n");

  return new Response(file, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="Outpass-Backup-Setup.cmd"',
      "Cache-Control": "no-store",
    },
  });
}
