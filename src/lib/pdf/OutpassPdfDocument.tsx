import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDateTime } from "@/lib/formatDate";
import type { ApprovalRecord, Outpass } from "@/lib/types";

// Printable 3-copy outpass PDF, mirroring the original paper form's layout:
// one "DEPUTY WARDEN COPY" and two identical "SECURITY GATE COPY" blocks
// (leaving / entering), each carrying the same student details and a
// four-box signature row (Student, Tutor, Deputy Warden, Associate/Chief
// Warden). Rendered server-side via `renderToStream` in
// `src/app/api/pdf/[outpassId]/route.ts`.

const BRAND = "#0f5c42";

const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 28,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  copyBlock: {
    paddingVertical: 8,
  },
  divider: {
    borderBottomStyle: "dashed",
    borderBottomWidth: 1,
    borderBottomColor: "#888888",
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  copyLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: BRAND,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  passCode: {
    fontSize: 8,
    color: "#555555",
    textAlign: "right",
  },
  qrImage: {
    width: 40,
    height: 40,
    marginLeft: "auto",
    marginBottom: 2,
  },
  orgLine: {
    fontSize: 8,
    color: "#555555",
    marginBottom: 4,
  },
  fieldGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  field: {
    width: "50%",
    marginBottom: 4,
    paddingRight: 6,
  },
  fieldFull: {
    width: "100%",
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 7.5,
    color: "#666666",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  fieldValue: {
    fontSize: 9.5,
    color: "#111111",
    marginTop: 1,
  },
  verifiedLine: {
    marginTop: 4,
    marginBottom: 6,
    fontSize: 8.5,
    color: "#333333",
  },
  signRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  signBox: {
    width: "23.5%",
    alignItems: "center",
  },
  signImageWrap: {
    width: "100%",
    height: 32,
    borderBottomWidth: 1,
    borderBottomColor: "#999999",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  signImage: {
    maxWidth: "100%",
    maxHeight: 30,
    objectFit: "contain",
  },
  signPlaceholder: {
    fontSize: 7,
    color: "#aaaaaa",
    marginBottom: 2,
  },
  signCaptionRole: {
    marginTop: 3,
    fontSize: 7.5,
    fontWeight: 700,
    color: "#333333",
  },
  signCaptionDetail: {
    fontSize: 6.5,
    color: "#777777",
    marginTop: 1,
    textAlign: "center",
  },
});


function Field({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <View style={full ? styles.fieldFull : styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

function SignatureBox({
  role,
  name,
  approval,
}: {
  role: string;
  name?: string;
  approval: { signatureUrl?: string | null; at?: string | null } | null;
}) {
  const signatureUrl = approval?.signatureUrl ?? null;
  return (
    <View style={styles.signBox}>
      <View style={styles.signImageWrap}>
        {signatureUrl ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image src={signatureUrl} style={styles.signImage} />
        ) : (
          <Text style={styles.signPlaceholder}>Not yet signed</Text>
        )}
      </View>
      <Text style={styles.signCaptionRole}>{role}</Text>
      <Text style={styles.signCaptionDetail}>
        {signatureUrl
          ? `Signed by ${name ?? role} — ${formatDateTime(approval?.at ?? null)}`
          : "Pending"}
      </Text>
    </View>
  );
}

function CopyBlock({
  label,
  outpass,
  qrDataUrl,
}: {
  label: string;
  outpass: Outpass;
  qrDataUrl: string;
}) {
  const s = outpass.studentSnapshot;
  const verifiedAt = outpass.verification?.verifiedAt;

  const tutor: ApprovalRecord | null = outpass.tutorApproval;
  const deputy: ApprovalRecord | null = outpass.deputyWardenApproval;
  const chief: ApprovalRecord | null = outpass.chiefWardenApproval;

  return (
    <View style={styles.copyBlock} wrap={false}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.copyLabel}>{label}</Text>
          <Text style={styles.orgLine}>SRIT Hostel Outpass</Text>
        </View>
        <View>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={qrDataUrl} style={styles.qrImage} />
          <Text style={styles.passCode}>{outpass.passCode}</Text>
        </View>
      </View>

      <View style={styles.fieldGrid}>
        <Field label="Name" value={s.name} />
        <Field label="Register No" value={s.registerNumber} />
        <Field label="Hostel" value={s.hostelName} />
        <Field label="Class / Year" value={`${s.className} / Year ${s.year}`} />
        <Field label="Room No" value={s.roomNo} />
        <Field label="Floor" value={s.floor} />
        <Field label="Leaving Date & Time" value={formatDateTime(outpass.leavingDateTime)} />
        <Field
          label="Entering Date & Time (Expected)"
          value={formatDateTime(outpass.enteringDateTimeExpected)}
        />
        <Field label="Reason for Leaving" value={outpass.reason} full />
      </View>

      <Text style={styles.verifiedLine}>
        Verified with Parent/Guardian ({s.parentPhone}) on {formatDateTime(verifiedAt)}
      </Text>

      <View style={styles.signRow}>
        <SignatureBox
          role="Student"
          name={s.name}
          approval={{ signatureUrl: s.signatureUrl, at: outpass.createdAt }}
        />
        <SignatureBox role="Tutor" approval={tutor} />
        <SignatureBox role="Deputy Warden" approval={deputy} />
        <SignatureBox role="Assoc./Chief Warden" approval={chief} />
      </View>
    </View>
  );
}

export function OutpassPdfDocument({
  outpass,
  qrDataUrl,
}: {
  outpass: Outpass;
  qrDataUrl: string;
}) {
  return (
    <Document title={`Outpass ${outpass.passCode}`}>
      <Page size="A4" style={styles.page}>
        <CopyBlock label="Deputy Warden Copy" outpass={outpass} qrDataUrl={qrDataUrl} />
        <View style={styles.divider} />
        <CopyBlock
          label="Security Gate Copy — Leaving Hostel"
          outpass={outpass}
          qrDataUrl={qrDataUrl}
        />
        <View style={styles.divider} />
        <CopyBlock
          label="Security Gate Copy — Entering Hostel"
          outpass={outpass}
          qrDataUrl={qrDataUrl}
        />
      </Page>
    </Document>
  );
}
