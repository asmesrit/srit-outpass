import type { ReactNode } from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, formatDateTime, formatDay } from "@/lib/formatDate";
import { signerOf } from "@/lib/roles";
import type { ApprovalRecord, Outpass, OutpassStatus } from "@/lib/types";

// The college's paper form HL2, "Application for leave from hostel on working
// day", with the same parts in the same order. The paper has no boxes for the
// Academic Coordinator and the HOD, so they are added under the tutor's.

const LINE = "#444444";

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#111111" },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  logo: { width: 52, height: 52, objectFit: "contain" },
  college: { flex: 1, textAlign: "center", paddingHorizontal: 6 },
  collegeName: { fontSize: 12.5, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  small: { fontSize: 7.5, color: "#444444", marginBottom: 1 },
  corner: { width: 74, textAlign: "right", fontSize: 8 },
  title: { textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 6 },
  stopped: {
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    color: "#b42318",
    borderWidth: 1,
    borderColor: "#b42318",
    padding: 4,
    marginBottom: 6,
  },
  section: { borderWidth: 1, borderColor: LINE, borderBottomWidth: 0, marginBottom: 7 },
  heading: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    backgroundColor: "#eeeeee",
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderBottomWidth: 1,
    borderBottomColor: LINE,
  },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: LINE },
  cell: { flex: 1, paddingVertical: 3, paddingHorizontal: 5 },
  nextCell: { borderLeftWidth: 1, borderLeftColor: LINE },
  label: { fontSize: 7, color: "#555555", marginBottom: 1 },
  signature: { height: 24, maxWidth: 110, objectFit: "contain", objectPosition: "left" },
  noSignature: { height: 24, paddingTop: 9, fontSize: 7.5, color: "#888888" },
});

function Row({ children }: { children: ReactNode[] | ReactNode }) {
  const cells = Array.isArray(children) ? children : [children];
  return (
    <View style={styles.row} wrap={false}>
      {cells.map((cell, i) => (
        <View key={i} style={i ? [styles.cell, styles.nextCell] : styles.cell}>
          {cell}
        </View>
      ))}
    </View>
  );
}

function Item({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <Text>{value === "" || value == null ? "—" : String(value)}</Text>
    </>
  );
}

function Signature({
  label,
  signature,
}: {
  label: string;
  signature: { image: string; name: string; at: string } | null;
}) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      {signature?.image ? (
        // eslint-disable-next-line jsx-a11y/alt-text
        <Image src={signature.image} style={styles.signature} />
      ) : (
        <Text style={styles.noSignature}>{signature ? "" : "Not yet signed"}</Text>
      )}
      <Text style={{ fontSize: 8 }}>{signature?.name ?? " "}</Text>
      <Text style={styles.label}>{signature ? formatDateTime(signature.at) : " "}</Text>
    </>
  );
}

const signed = (approval: ApprovalRecord | null | undefined) =>
  approval?.decision === "approved"
    ? { image: approval.signatureUrl, name: signerOf(approval), at: approval.at }
    : null;

/** A leave that was stopped must not pass for an approved one on paper. */
const STOPPED: Partial<Record<OutpassStatus, string>> = {
  CANCELLED: "CANCELLED BY THE STUDENT",
  CLOSED_REJECTED: "REJECTED",
  CLOSED_DECLINED: "NOT APPROVED BY THE PARENT",
};

const timeOf = (iso: string) => formatDateTime(iso).split(", ").slice(1).join(", ");
const day = (date: string) => formatDate(`${date}T12:00:00+05:30`);

export function LeaveFormPdfDocument({ outpass, logo }: { outpass: Outpass; logo: string }) {
  const s = outpass.studentSnapshot;
  const form = outpass.leaveForm!;
  const informedAt = outpass.verification?.verifiedAt;
  const associate = outpass.chiefWardenApproval;
  const stopped = STOPPED[outpass.status];

  return (
    <Document title={`Leave form ${outpass.passCode}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={logo} style={styles.logo} />
          <View style={styles.college}>
            <Text style={styles.collegeName}>SRI RAMAKRISHNA INSTITUTE OF TECHNOLOGY</Text>
            <Text style={styles.small}>Pachapalayam, Perur Chettipalayam, Coimbatore - 641 010</Text>
            <Text style={styles.small}>Phone: 0422-2605577   E-mail: principal@srit.org</Text>
          </View>
          <View style={styles.corner}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>Form: HL2</Text>
            <Text style={[styles.small, { marginTop: 3 }]}>{outpass.passCode}</Text>
          </View>
        </View>
        <Text style={styles.title}>APPLICATION FOR LEAVE FROM HOSTEL ON WORKING DAY</Text>
        {stopped && <Text style={styles.stopped}>{stopped}</Text>}

        <View style={styles.section}>
          <Text style={styles.heading}>(A) ACADEMIC WING (PIC. Tutor)</Text>
          <Row>
            <Item label="Name of Student" value={s.name} />
            <Item label="Roll No." value={s.registerNumber} />
          </Row>
          <Row>
            <Item label="Department" value={form.department} />
            <Item label="Class" value={`${s.className}, Year ${s.year}`} />
          </Row>
          <Row>
            <Item label="Leave period from" value={day(form.fromDate)} />
            <Item label="To" value={day(form.toDate)} />
            <Item label="No. of days" value={form.days} />
          </Row>
          <Row>
            <Item label="Reason" value={outpass.reason} />
          </Row>
          <Row>
            <Item label="No. of days classes will be missed" value={form.classDaysMissed} />
            <Item label="No. of lectures missed" value={form.lecturesMissed} />
            <Item label="No. of labs missed" value={form.labsMissed} />
          </Row>
          <Row>
            <Item label="Subjects" value={form.subjects} />
          </Row>
          <Row>
            <Item label="Leave taken earlier during the semester" value={form.earlierLeave} />
            <Item
              label="Percentage of attendance till date"
              value={form.attendancePercent === null ? "" : `${form.attendancePercent}%`}
            />
          </Row>
          <Row>
            <Item label="Student Mobile No." value={form.studentPhone} />
            <Item label="Parent Mobile No." value={s.parentPhone} />
          </Row>
          <Row>
            <Item label="Tutor's Recommendation / Remarks" value={outpass.tutorRemarks} />
          </Row>
          <Row>
            <Signature
              label="Signature of the Student"
              signature={{ image: s.signatureUrl, name: s.name, at: outpass.createdAt }}
            />
            <Signature label="Tutor" signature={signed(outpass.tutorApproval)} />
            <Signature label="Academic Coordinator" signature={signed(outpass.acApproval)} />
            <Signature label="Head of the Department" signature={signed(outpass.hodApproval)} />
          </Row>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading}>(B) HOSTEL WING (PIC. Deputy Warden)</Text>
          <Row>
            <Item label="Name of Parent" value={form.parentName} />
            <Item label="Phone No." value={s.parentPhone} />
          </Row>
          <Row>
            <Item label="Informed parent on" value={informedAt ? formatDate(informedAt) : ""} />
            <Item label="Informed time" value={informedAt ? timeOf(informedAt) : ""} />
          </Row>
          <Row>
            <Item label="Address during the leave" value={form.address} />
          </Row>
          <Row>
            <Item label="Emergency Contact Person" value={form.emergencyName} />
            <Item label="Phone No." value={form.emergencyPhone} />
          </Row>
          <Row>
            <Item
              label="Proposed date & day of departure"
              value={formatDay(outpass.leavingDateTime)}
            />
            <Item label="Time of departure" value={timeOf(outpass.leavingDateTime)} />
          </Row>
          <Row>
            <Item label="Mode of transport from campus to city" value={form.transportToCity} />
            <Item label="From city to destination" value={form.transportToDestination} />
          </Row>
          <Row>
            <Item
              label="Proposed date & day of arrival back"
              value={formatDay(outpass.enteringDateTimeExpected)}
            />
            <Item label="Time of arrival" value={timeOf(outpass.enteringDateTimeExpected)} />
          </Row>
          <Row>
            <Item
              label="Deputy Warden's Recommendation / Remarks"
              value={outpass.deputyWardenRemarks}
            />
            <Signature
              label="Name and signature of the Deputy Warden"
              signature={signed(outpass.deputyWardenApproval)}
            />
          </Row>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading}>(C) GATE PASS ISSUE</Text>
          <Row>
            <Item
              label="Approval of Associate Warden"
              value={!associate ? "" : associate.decision === "approved" ? "YES" : "NO"}
            />
            <Signature label="Signature of the Associate Warden" signature={signed(associate)} />
          </Row>
        </View>
      </Page>
    </Document>
  );
}
