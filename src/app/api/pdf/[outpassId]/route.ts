import { createElement } from "react";
import type { ReactElement } from "react";
import { NextResponse } from "next/server";
import { renderToStream } from "@react-pdf/renderer";
import type { DocumentProps } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { OutpassPdfDocument } from "@/lib/pdf/OutpassPdfDocument";
import { withSignatureImages } from "@/lib/signatures";
import type { Outpass, OutpassStatus } from "@/lib/types";

// @react-pdf/renderer needs Node.js APIs (streams, fonts) that don't exist on
// the Edge runtime. Route Handlers already default to the Node.js runtime
// (Edge is opt-in), and an explicit `runtime` export conflicts with this
// project's `cacheComponents` flag, so it's intentionally left unset.

const DOWNLOADABLE_STATUSES: OutpassStatus[] = [
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
  "RETURNED",
  "CLOSED_COMPLETED",
];

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ outpassId: string }> }
) {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);

  const { outpassId } = await params;

  const snap = await adminDb.collection("outpasses").doc(outpassId).get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Outpass not found" }, { status: 404 });
  }

  const outpass = { id: snap.id, ...snap.data() } as Outpass;

  if (user.roles.includes("student") && outpass.studentId !== user.uid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!DOWNLOADABLE_STATUSES.includes(outpass.status)) {
    return NextResponse.json({ error: "Pass not yet issued" }, { status: 400 });
  }

  const [qrDataUrl, printable] = await Promise.all([
    QRCode.toDataURL(outpass.passCode, { margin: 1, width: 160 }),
    withSignatureImages(outpass),
  ]);

  const stream = await renderToStream(
    createElement(OutpassPdfDocument, { outpass: printable, qrDataUrl }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(stream as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="outpass-${outpass.passCode}.pdf"`,
    },
  });
}
