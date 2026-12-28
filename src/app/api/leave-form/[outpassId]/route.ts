import { readFile } from "node:fs/promises";
import path from "node:path";
import { createElement } from "react";
import type { ReactElement } from "react";
import { NextResponse } from "next/server";
import { renderToStream } from "@react-pdf/renderer";
import type { DocumentProps } from "@react-pdf/renderer";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { isLeaveFormApproved } from "@/lib/outpass/leave";
import { getPassAccess } from "@/lib/outpass/passAccess";
import { LeaveFormPdfDocument } from "@/lib/pdf/LeaveFormPdfDocument";
import { ALL_ROLES } from "@/lib/roles";
import { withSignatureImages } from "@/lib/signatures";
import type { Outpass } from "@/lib/types";

/** The college's HL2 leave form, filled in and signed, as a PDF. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ outpassId: string }> }
) {
  const user = await requireRole(ALL_ROLES);
  const { outpassId } = await params;

  const snap = await adminDb.collection("outpasses").doc(outpassId).get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Leave form not found" }, { status: 404 });
  }
  const outpass = { ...snap.data(), id: snap.id } as Outpass;

  // The form has the family's address and phone numbers, which the gate and
  // the print shop don't need.
  const access = outpass.studentId === user.uid ? null : await getPassAccess(user, outpass);
  if (access && (access.refusal || !access.showParentPhone)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isLeaveFormApproved(outpass)) {
    return NextResponse.json({ error: "The HOD hasn't approved this leave yet" }, { status: 400 });
  }

  const [logo, printable] = await Promise.all([
    readFile(path.join(process.cwd(), "public", "logos", "srit.png")),
    withSignatureImages(outpass),
  ]);
  const stream = await renderToStream(
    createElement(LeaveFormPdfDocument, {
      outpass: printable,
      logo: `data:image/png;base64,${logo.toString("base64")}`,
    }) as unknown as ReactElement<DocumentProps>
  );

  return new NextResponse(stream as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="leave-form-${outpass.passCode}.pdf"`,
    },
  });
}
