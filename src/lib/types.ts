// Shared TypeScript types for the SRIT Hostel Outpass Management System.
// Other modules (client/admin Firebase wrappers, server actions, UI) should
// import types from this file by these exact names.

// The Associate Warden's id is "chief_warden": the role was first called that,
// and accounts, warden assignments and passes are already stored with it (as
// `chiefWardenApproval` and CHIEF_WARDEN_APPROVED). The Chief Warden, who is
// above all the wardens, came later as "head_warden".
export type UserRole =
  | "student"
  | "tutor"
  | "academic_coordinator"
  | "hod"
  | "deputy_warden"
  | "chief_warden"
  | "head_warden"
  | "security"
  | "print_shop"
  | "admin";

export type AcademicYear = "1" | "2" | "3" | "4";

/** Set while a student's details still have to be approved by the admin or a deputy warden. */
export interface StudentApproval {
  status: "waiting" | "rejected";
  submittedAt: string; // ISO timestamp
  // Why it was rejected. The student corrects the form and sends it again.
  reason?: string;
}

/** A student's request to change the parent's number; see src/lib/auth/parentPhone.ts. */
export interface ParentPhoneRequest {
  newPhone: string;
  requestedAt: string; // ISO timestamp
  status: "waiting" | "rejected";
}

export interface UserProfile {
  uid: string;
  // A single person can hold more than one role (e.g. a faculty member who
  // is both a class tutor and a hostel warden) — always non-empty. Use
  // `hasAnyRole`/`pickPrimaryRole` from `@/lib/roles` rather than comparing
  // this directly.
  roles: UserRole[];
  name: string;
  email: string;
  phone: string;
  // Address of the stored image ("/api/signature/{id}"), or the image itself
  // on older profiles. See src/lib/signatures.ts.
  signatureUrl: string | null;
  createdAt: string; // ISO timestamp
  active: boolean;
  // Optional alternate login identifier the user can set from their profile
  // (lowercase, unique — enforced via a usernames/{username} reservation
  // doc, see src/lib/auth/username.ts). Lets them sign in with a memorable
  // handle instead of their register number/email/phone.
  username?: string;
  // Optional alternate login identifier — a personal email (lowercase,
  // unique — enforced via a personalEmails/{email} reservation doc, see
  // src/lib/auth/personalEmail.ts). Useful for students whose college email
  // isn't issued yet, or who just prefer it.
  personalEmail?: string;

  // Optional student fields
  registerNumber?: string;
  className?: string;
  year?: AcademicYear;
  hostelId?: string;
  roomNo?: string;
  floor?: string;
  parentPhone?: string;
  parentPhoneRequest?: ParentPhoneRequest;
  // Missing means approved, which covers everyone who joined before approvals.
  approval?: StudentApproval;
  approvedBy?: string; // uid
  approvedAt?: string; // ISO timestamp
  fcmTokens?: string[];
  // What they last typed on a leave form that is likely to be the same again.
  leaveDefaults?: LeaveDefaults;

  // Optional staff fields
  hostelIds?: string[];
  designation?: string;
}

export interface Hostel {
  id: string;
  name: string;
  type: "boys" | "girls";
  // In the order the admin added them. Missing until the admin adds some.
  floors?: string[];
}

export interface WardenAssignment {
  id: string;
  hostelId: string;
  year: AcademicYear | "all";
  wardenUid: string;
  level: "deputy_warden" | "chief_warden";
  // Deputy wardens only: the floors they look after. Missing or empty means
  // the whole hostel. See src/lib/warden/coverage.ts.
  floors?: string[];
}

/**
 * A warden's time away. Between the two times their work goes to the
 * substitute, and only to them. See applyLeaves in src/lib/warden/coverage.ts.
 */
export interface WardenLeave {
  id: string;
  wardenUid: string;
  wardenName: string;
  substituteUid: string;
  substituteName: string;
  startsAt: string; // ISO timestamp
  endsAt: string; // ISO timestamp
  createdAt: string; // ISO timestamp
  createdBy: string; // uid of the warden, or of an admin who set it for them
}

export interface Department {
  id: string;
  name: string;
  // Without the year, e.g. "CSE A": a class keeps its name as it moves up.
  classes: string[];
  // Who approves this department's leave forms. Students pick one of the ACs.
  // Year 1 has one HOD for all departments: see src/lib/academics.ts.
  acUids?: string[];
  hodUid?: string;
}

// Which tutor is responsible for a (className, year) combo — see
// src/lib/tutor/routing.ts. Ordinarily exactly one tutor per class, per the
// college's rule, but modeled as many-to-one like WardenAssignment for
// consistency and to tolerate a brief overlap while reassigning.
export interface TutorAssignment {
  id: string;
  tutorUid: string;
  className: string;
  year: AcademicYear;
}

export type OutpassStatus =
  | "DRAFT"
  // Leave only: the leave form goes through these before the wardens see it.
  | "PENDING_TUTOR"
  | "PENDING_AC"
  | "PENDING_HOD"
  | "PENDING_SLOT"
  | "SLOT_ALLOTTED"
  | "PARENT_VERIFIED"
  | "PARENT_DECLINED"
  | "CLOSED_DECLINED"
  | "TUTOR_APPROVED"
  | "TUTOR_REJECTED"
  | "CLOSED_REJECTED"
  | "DEPUTY_WARDEN_APPROVED"
  | "CHIEF_WARDEN_APPROVED"
  | "PASS_ISSUED"
  | "OUT"
  | "RETURNED"
  | "CLOSED_COMPLETED"
  | "CANCELLED"
  | "OVERDUE";

export interface ApprovalRecord {
  by: string; // uid
  // Missing on approvals made before it was added.
  name?: string;
  // Set when the admin or the Chief Warden approved in place of the usual person.
  inPlaceAs?: UserRole;
  at: string; // ISO timestamp
  decision: "approved" | "rejected";
  signatureUrl: string;
}

export interface StudentSnapshot {
  name: string;
  registerNumber: string;
  className: string;
  year: AcademicYear;
  // Lets the wardens' queues be sorted by hostel without reading each
  // student's profile. Missing on passes made before it was added.
  hostelId?: string;
  hostelName: string;
  roomNo: string;
  floor: string;
  parentPhone: string;
  signatureUrl: string;
}

export interface GateScan {
  scannedBy: string;
  scannedAt: string; // ISO timestamp
  hostelGateId: string;
}

export interface PrintRequest {
  status: "requested" | "printed";
  requestedAt: string; // ISO timestamp
  printedAt: string | null;
  printedBy: string | null; // print_shop uid
}

export interface OutpassVerification {
  mode: "manual_call" | "whatsapp";
  verifiedBy: string | null;
  verifiedAt: string | null;
  parentResponse: "approved" | "declined" | null;
}

// A student's request to push back an already-issued pass's return time
// (e.g. an exam got postponed) — see src/lib/outpass/extensionActions.ts.
// Deputy-warden-approved only; the associate warden is notified either way but
// never acts on it.
export interface ExtensionRequest {
  requestedAt: string; // ISO timestamp
  newEnteringDateTimeExpected: string; // ISO timestamp
  reason: string;
  status: "pending" | "approved" | "declined";
  decidedBy?: string; // uid
  decidedAt?: string; // ISO timestamp
}

/** The college's HL2 form, filled in by a student who takes leave. */
export interface LeaveForm {
  department: string;
  // The Academic Coordinator the student chose.
  acUid: string;
  acName: string;
  fromDate: string; // "2026-12-30"
  toDate: string;
  days: number;
  classDaysMissed: number; // half days allowed
  lecturesMissed: number;
  labsMissed: number;
  subjects: string;
  studentPhone: string;
  parentName: string;
  address: string;
  // The rest are optional; empty when the student left them out.
  earlierLeave: string;
  attendancePercent: number | null;
  emergencyName: string;
  emergencyPhone: string;
  transportToCity: string;
  transportToDestination: string;
}

export type LeaveDefaults = Pick<
  LeaveForm,
  | "acUid"
  | "parentName"
  | "address"
  | "emergencyName"
  | "emergencyPhone"
  | "transportToCity"
  | "transportToDestination"
>;

export interface Outpass {
  id: string;
  passCode: string;
  studentId: string;
  studentSnapshot: StudentSnapshot;
  reason: string;
  // The student is taking leave, so their class tutor has to approve too.
  // Missing means an ordinary outpass. See src/lib/outpass/leave.ts.
  isLeave?: boolean;
  // Missing on leave requested before the form was added.
  leaveForm?: LeaveForm;
  leavingDateTime: string; // ISO timestamp
  enteringDateTimeExpected: string; // ISO timestamp
  enteringDateTimeActual: string | null;
  status: OutpassStatus;
  phase: 1 | 2 | 3;
  slotAllottedBy: string | null;
  slotAllottedAt: string | null;
  // Optional: the datetime a warden allotted for the parent-verification
  // call, set by allotSlot() in src/lib/outpass/wardenActions.ts. Added
  // additively so it doesn't disturb any existing Outpass reads/writes.
  verificationSlotDateTime?: string;
  // Optional: set by cancelOutpass() in src/lib/outpass/studentActions.ts.
  // `cancellationReason` is required once the associate warden has already
  // signed off (see REASON_REQUIRED_STATUSES) — the student owes an
  // explanation at that point, not just before. Added additively.
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  // Optional: set once a return is recorded more than
  // LATE_RETURN_GRACE_MINUTES past `enteringDateTimeExpected` — see
  // src/lib/outpass/lateness.ts. Blocks the student from creating a new
  // outpass until explained via submitLateReturnReason().
  lateReturnReason?: string;
  lateReturnReasonSubmittedAt?: string;
  // Optional: a student's request to extend this pass's return time — see
  // ExtensionRequest above and src/lib/outpass/extensionActions.ts.
  extensionRequest?: ExtensionRequest;
  verification: OutpassVerification;
  tutorApproval: ApprovalRecord | null;
  // Leave only. The tutor confirms having called the parent before approving.
  tutorCalledParentAt?: string;
  acApproval?: ApprovalRecord;
  hodApproval?: ApprovalRecord;
  // Why the tutor, AC or HOD rejected it.
  rejectionReason?: string;
  tutorRemarks?: string;
  deputyWardenRemarks?: string;
  deputyWardenApproval: ApprovalRecord | null;
  chiefWardenApproval: ApprovalRecord | null;
  // Optional: set once the student sends an issued pass to the print shop.
  // Added additively, like `verificationSlotDateTime`, so it doesn't
  // disturb existing Outpass reads/writes.
  printRequest?: PrintRequest;
  gateExitScan: GateScan | null;
  gateEntryScan: GateScan | null;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

// One entry in a user's in-app notification list, stored at
// `users/{uid}/notifications/{id}` — see src/lib/notifications.ts.
export interface AppNotification {
  id: string;
  title: string;
  body: string;
  url: string | null; // in-app path to open when tapped
  read: boolean;
  createdAt: string; // ISO timestamp
}

export interface AppSettings {
  currentPhase: 1 | 2 | 3;
  slotDurationMinutes: number;
  whatsappVerificationEnabled: boolean;
}

// A pending faculty/staff invite created by the admin (see
// src/lib/admin/actions.ts createStaffInvite / src/lib/auth/staffOnboarding.ts).
// Keyed by lowercased email in the `staffInvites` collection. Consumed (and
// deleted) the first time that email signs in with Google and has no
// `users/{uid}` profile yet.
export interface StaffInvite {
  email: string;
  roles: UserRole[];
  name?: string;
  phone?: string;
  hostelIds?: string[];
  // If `roles` includes "tutor": which (className, year) combos to assign
  // them to once provisioned — see src/lib/tutor/routing.ts.
  tutorClasses?: { className: string; year: AcademicYear }[];
  createdAt: string; // ISO timestamp
  createdBy: string; // admin uid
}
