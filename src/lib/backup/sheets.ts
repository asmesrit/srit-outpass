import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import type { DocumentData, Query, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { toInputValue } from "@/lib/formatDate";
import { requestTypeLabel } from "@/lib/outpass/leave";
import { ROLE_LABELS, signerOf, STAFF_ROLES } from "@/lib/roles";
import type { ImportedStudent } from "@/lib/studentImport";
import type {
  ApprovalRecord,
  Department,
  Hostel,
  Outpass,
  StaffInvite,
  TutorAssignment,
  UserProfile,
  WardenAssignment,
  WardenLeave,
} from "@/lib/types";

// What goes into the nightly Excel and JSON files, one entry per sheet. Passes only ever
// grow, so each night asks for those changed since the last backup; the other
// sheets are small and are read whole.

const PAGE_SIZE = 200;

export interface SheetPage {
  rows: { id: string; cells: string[]; raw: string }[];
  /** Pass this back as `after` for the next page. Null on the last one. */
  next: string | null;
}

interface SheetDefinition {
  name: string;
  title: string;
  /** Keep rows from earlier backups, replacing only those sent again. */
  keepOld: boolean;
  columns: string[];
  read: (since: string, after: string | null) => Promise<SheetPage>;
}

const text = (value: unknown): string =>
  // Control characters aren't allowed in an Excel file.
  value === null || value === undefined
    ? ""
    : String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, "");

/** "2026-12-29 17:00", which sorts correctly in Excel. */
const time = (iso: string | null | undefined): string =>
  iso && !Number.isNaN(Date.parse(iso)) ? toInputValue(new Date(iso)).replace("T", " ") : "";

const yesNo = (value: boolean) => (value ? "Yes" : "No");

/** The whole record, for rebuilding the database, without images or device tokens. */
function rawOf(doc: QueryDocumentSnapshot): string {
  const data = doc.data();
  delete data.fcmTokens;
  return JSON.stringify({ id: doc.id, ...data }, (_key, value) =>
    typeof value === "string" && value.startsWith("data:") ? "(image)" : value
  );
}

function toPage<T>(
  docs: QueryDocumentSnapshot[],
  cells: (item: T) => unknown[],
  next: (last: QueryDocumentSnapshot) => string
): SheetPage {
  return {
    rows: docs.map((doc) => ({
      id: doc.id,
      cells: cells({ id: doc.id, ...doc.data() } as T).map(text),
      raw: rawOf(doc),
    })),
    next: docs.length === PAGE_SIZE ? next(docs[docs.length - 1]!) : null,
  };
}

/** A page of a small collection, in document order. */
async function readById<T>(
  query: Query<DocumentData>,
  after: string | null,
  cells: (item: T) => unknown[]
): Promise<SheetPage> {
  let page = query.orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
  if (after) page = page.startAfter(after);
  return toPage((await page.get()).docs, cells, (last) => last.id);
}

const NAMES_MAX_AGE_MS = 10 * 60 * 1000;
let staffNames: { at: number; names: Promise<Map<string, string>> } | null = null;

/** Names of staff and hostels by id, kept for the few minutes one backup takes. */
function getNames(): Promise<Map<string, string>> {
  if (staffNames && Date.now() - staffNames.at < NAMES_MAX_AGE_MS) return staffNames.names;
  const names = Promise.all([
    adminDb.collection("users").where("roles", "array-contains-any", [...STAFF_ROLES]).select("name").get(),
    adminDb.collection("hostels").select("name").get(),
  ]).then((snaps) => new Map(snaps.flatMap((s) => s.docs).map((d) => [d.id, String(d.get("name"))])));
  staffNames = { at: Date.now(), names };
  names.catch(() => (staffNames = null));
  return names;
}

/** The columns of a pass, the same in the nightly Excel file and the CSV export. */
export const PASS_COLUMNS = [
  "Pass Code", "Status", "Type", "Student", "Register Number", "Class", "Year", "Hostel",
  "Floor", "Room", "Parent Phone", "Reason", "Requested", "Leaving", "Return By", "Left",
  "Returned", "Late Reason", "Parent Call", "Parent Answer", "Verified By", "Tutor", "Tutor Time",
  "Deputy Warden", "Deputy Time", "Associate Warden", "Associate Time", "Extension", "Cancel Reason",
  "Last Change", "Leave From", "Leave To", "Leave Days", "Class Days Missed", "Lectures Missed",
  "Labs Missed", "Subjects", "Earlier Leave", "Attendance %", "Parent Name", "Leave Address",
  "Emergency Contact", "Emergency Phone", "Campus To City", "City To Destination",
  "Tutor Called Parent", "Tutor Remarks", "Academic Coordinator", "Coordinator Time", "HOD",
  "HOD Time", "Deputy Remarks", "Rejected Because",
];

/** Returns a function giving a pass's cells, in the order of PASS_COLUMNS. */
export async function getPassCells(): Promise<(o: Outpass) => string[]> {
  const names = await getNames();
  const nameOf = (uid: string | null | undefined) => (uid ? (names.get(uid) ?? uid) : "");
  const approval = (a: ApprovalRecord | null | undefined) =>
    a
      ? [
          (signerOf(a) || nameOf(a.by)) + (a.decision === "rejected" ? " (rejected)" : ""),
          time(a.at),
        ]
      : ["", ""];

  return (o) => {
    const s = o.studentSnapshot;
    const ext = o.extensionRequest;
    const form = o.leaveForm;
    return [
      o.passCode, o.status, requestTypeLabel(o), s.name, s.registerNumber, s.className, s.year,
      s.hostelName, s.floor, s.roomNo, s.parentPhone, o.reason, time(o.createdAt),
      time(o.leavingDateTime), time(o.enteringDateTimeExpected), time(o.gateExitScan?.scannedAt),
      time(o.enteringDateTimeActual), o.lateReturnReason, time(o.verificationSlotDateTime),
      o.verification?.parentResponse, nameOf(o.verification?.verifiedBy),
      ...approval(o.tutorApproval), ...approval(o.deputyWardenApproval),
      ...approval(o.chiefWardenApproval),
      ext && `${ext.status}: ${time(ext.newEnteringDateTimeExpected)}, ${ext.reason}`,
      o.cancellationReason, time(o.updatedAt),
      form?.fromDate, form?.toDate, form?.days, form?.classDaysMissed, form?.lecturesMissed,
      form?.labsMissed, form?.subjects, form?.earlierLeave, form?.attendancePercent,
      form?.parentName, form?.address, form?.emergencyName, form?.emergencyPhone,
      form?.transportToCity, form?.transportToDestination, time(o.tutorCalledParentAt),
      o.tutorRemarks, ...approval(o.acApproval), ...approval(o.hodApproval),
      o.deputyWardenRemarks, o.rejectionReason,
    ].map(text);
  };
}

async function readPasses(since: string, after: string | null): Promise<SheetPage> {
  let query = adminDb
    .collection("outpasses")
    .where("updatedAt", ">=", since)
    .orderBy("updatedAt")
    .orderBy(FieldPath.documentId())
    .limit(PAGE_SIZE);
  if (after) query = query.startAfter(...after.split("|"));

  const cells = await getPassCells();
  return toPage<Outpass>(
    (await query.get()).docs,
    cells,
    (last) => `${last.get("updatedAt")}|${last.id}`
  );
}

const withHostelNames =
  <T>(query: () => Query<DocumentData>, cells: (item: T, nameOf: (id?: string) => string) => unknown[]) =>
  async (_since: string, after: string | null) => {
    const names = await getNames();
    const nameOf = (id?: string) => (id ? (names.get(id) ?? id) : "");
    return readById<T>(query(), after, (item) => cells(item, nameOf));
  };

export const BACKUP_SHEETS: SheetDefinition[] = [
  { name: "passes", title: "Passes", keepOld: true, columns: PASS_COLUMNS, read: readPasses },
  {
    name: "students",
    title: "Students",
    keepOld: false,
    columns: [
      "Name", "Register Number", "Class", "Year", "Hostel", "Floor", "Room", "Phone",
      "Parent Phone", "College Email", "Personal Email", "Can Log In", "Approval", "Joined",
    ],
    read: withHostelNames<UserProfile>(
      () => adminDb.collection("users").where("roles", "array-contains", "student"),
      (u, nameOf) => [
        u.name, u.registerNumber, u.className, u.year, nameOf(u.hostelId), u.floor, u.roomNo,
        u.phone, u.parentPhone, u.email, u.personalEmail, yesNo(u.active !== false),
        u.approval?.status ?? "approved", time(u.createdAt),
      ]
    ),
  },
  {
    name: "staff",
    title: "Staff",
    keepOld: false,
    columns: ["Name", "Roles", "Email", "Phone", "Designation", "Can Log In", "Joined"],
    read: withHostelNames<UserProfile>(
      () => adminDb.collection("users").where("roles", "array-contains-any", [...STAFF_ROLES]),
      (u) => [
        u.name, u.roles.map((role) => ROLE_LABELS[role]).join(", "), u.email, u.phone,
        u.designation, yesNo(u.active !== false), time(u.createdAt),
      ]
    ),
  },
  {
    name: "hostels",
    title: "Hostels",
    keepOld: false,
    columns: ["Name", "Type", "Floors"],
    read: withHostelNames<Hostel>(
      () => adminDb.collection("hostels"),
      (h) => [h.name, h.type, (h.floors ?? []).join(", ")]
    ),
  },
  {
    name: "wardens",
    title: "Wardens",
    keepOld: false,
    columns: ["Warden", "Level", "Hostel", "Floors", "Year"],
    read: withHostelNames<WardenAssignment>(
      () => adminDb.collection("wardenAssignments"),
      (a, nameOf) => [
        nameOf(a.wardenUid), ROLE_LABELS[a.level], nameOf(a.hostelId),
        a.floors?.length ? a.floors.join(", ") : "All", a.year,
      ]
    ),
  },
  {
    name: "substitutes",
    title: "Substitutes",
    keepOld: false,
    columns: ["Warden", "Substitute", "From", "Until"],
    read: withHostelNames<WardenLeave>(
      () => adminDb.collection("wardenLeaves"),
      (l) => [l.wardenName, l.substituteName, time(l.startsAt), time(l.endsAt)]
    ),
  },
  {
    name: "departments",
    title: "Departments",
    keepOld: false,
    columns: ["Department", "Classes", "HOD", "Academic Coordinators"],
    read: withHostelNames<Department>(
      () => adminDb.collection("departments"),
      (d, nameOf) => [
        d.name, d.classes.join(", "), nameOf(d.hodUid), (d.acUids ?? []).map(nameOf).join(", "),
      ]
    ),
  },
  {
    name: "firstYearHod",
    title: "First-Year HOD",
    keepOld: false,
    columns: ["HOD"],
    read: async (_since, after) => {
      const names = await getNames();
      return readById<{ firstYearHodUid?: string }>(
        adminDb.collection("config").where(FieldPath.documentId(), "==", "academics"),
        after,
        (c) => [c.firstYearHodUid && (names.get(c.firstYearHodUid) ?? c.firstYearHodUid)]
      );
    },
  },
  {
    name: "tutors",
    title: "Tutors",
    keepOld: false,
    columns: ["Tutor", "Class", "Year"],
    read: withHostelNames<TutorAssignment>(
      () => adminDb.collection("tutorAssignments"),
      (t, nameOf) => [nameOf(t.tutorUid), t.className, t.year]
    ),
  },
  {
    name: "imported",
    title: "Imported, Not Signed In",
    keepOld: false,
    columns: [
      "Name", "Register Number", "Class", "Year", "Hostel", "Floor", "Room", "Phone",
      "Parent Phone", "College Email", "Personal Email", "Imported",
    ],
    read: withHostelNames<ImportedStudent>(
      () => adminDb.collection("studentImports"),
      (s, nameOf) => [
        s.name, s.registerNumber, s.className, s.year, nameOf(s.hostelId), s.floor, s.roomNo,
        s.phone, s.parentPhone, s.email, s.personalEmail, time(s.importedAt),
      ]
    ),
  },
  {
    name: "invited",
    title: "Invited Staff",
    keepOld: false,
    columns: ["Email", "Name", "Roles", "Phone", "Invited"],
    read: withHostelNames<StaffInvite>(
      () => adminDb.collection("staffInvites"),
      (i) => [
        i.email, i.name, i.roles.map((role) => ROLE_LABELS[role]).join(", "), i.phone,
        time(i.createdAt),
      ]
    ),
  },
];
