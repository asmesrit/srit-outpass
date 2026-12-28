// Every made-up account used for testing on this PC. local-test.mjs creates
// them and check-logins.mjs tries them, so change them only here. Then update
// HOW_TO_RUN.md and LOCAL_TESTING.md: `npm run check:logins` fails until both
// list every account.

export const PASSWORD = "Outpass-Local-26";

const staff = (label, uid, login, role, name) => ({
  label,
  uid,
  email: `${login}@outpass.test`,
  roles: [role],
  name,
});

// The ids of the Chief and Associate Warden roles don't match their names: see
// UserRole in src/lib/types.ts.
export const STAFF = [
  staff("Admin", "admin", "admin", "admin", "Test Admin"),
  staff("Chief Warden", "chief", "chiefwarden", "head_warden", "Test Chief Warden"),
  staff("Associate Warden", "associate", "associatewarden", "chief_warden", "Test Associate Warden"),
  staff("Deputy Warden (G, 1)", "deputy1", "deputy1", "deputy_warden", "Test Deputy One"),
  staff("Deputy Warden (2, 3)", "deputy2", "deputy2", "deputy_warden", "Test Deputy Two"),
  staff("Deputy Warden (Girls)", "deputy3", "deputy3", "deputy_warden", "Test Deputy Three"),
  staff("Tutor", "tutor", "tutor", "tutor", "Test Tutor"),
  staff("AC (CSE)", "ac1", "ac1.cse", "academic_coordinator", "Test AC CSE One"),
  staff("AC (CSE)", "ac2", "ac2.cse", "academic_coordinator", "Test AC CSE Two"),
  staff("AC (IT)", "ac1it", "ac1.it", "academic_coordinator", "Test AC IT One"),
  staff("AC (IT)", "ac2it", "ac2.it", "academic_coordinator", "Test AC IT Two"),
  staff("AC (MECH)", "ac1mech", "ac1.mech", "academic_coordinator", "Test AC MECH One"),
  staff("HOD (CSE)", "hodcse", "hod.cse", "hod", "Test HOD CSE"),
  staff("HOD (IT)", "hodit", "hod.it", "hod", "Test HOD IT"),
  staff("HOD (MECH)", "hodmech", "hod.mech", "hod", "Test HOD MECH"),
  staff("HOD (first years)", "hodfirst", "hod.firstyear", "hod", "Test HOD First Year"),
  staff("Security", "security", "security", "security", "Test Security"),
  staff("Print Shop", "printshop", "printshop", "print_shop", "Test Print Shop"),
];

export const DEPARTMENTS = [
  { id: "cse", name: "CSE", classes: ["CSE A", "CSE B"], acUids: ["ac1", "ac2"], hodUid: "hodcse" },
  { id: "it", name: "IT", classes: ["IT A"], acUids: ["ac1it", "ac2it"], hodUid: "hodit" },
  { id: "mech", name: "MECH", classes: ["MECH A"], acUids: ["ac1mech"], hodUid: "hodmech" },
];
export const FIRST_YEAR_HOD_UID = "hodfirst";

/** The test tutor has every class that has a student. */
export const TUTOR_CLASSES = [
  { className: "CSE A", year: "2" },
  { className: "IT A", year: "3" },
  { className: "MECH A", year: "2" },
  { className: "MECH A", year: "1" },
];

const student = (registerNumber, name, place) => ({
  uid: `student-${registerNumber}`,
  registerNumber,
  email: `${registerNumber.toLowerCase()}@outpass.test`,
  name,
  ...place,
});

// Ten students for each deputy warden, five on each of two floors.
const GROUPS = [
  { first: 101, hostelId: "boys-a", floors: ["Ground", "1"], className: "CSE A", years: ["2", "2"] },
  { first: 201, hostelId: "boys-a", floors: ["2", "3"], className: "IT A", years: ["3", "3"] },
  { first: 301, hostelId: "girls-a", floors: ["Ground", "1"], className: "MECH A", years: ["2", "1"] },
];

export const STUDENTS = [
  student("TEST001", "Test Student One", {
    className: "CSE A",
    year: "2",
    hostelId: "boys-a",
    floor: "Ground",
    roomNo: "G-12",
  }),
  student("TEST002", "Test Student Two", {
    className: "CSE A",
    year: "2",
    hostelId: "boys-a",
    floor: "2",
    roomNo: "204",
  }),
  // Has no signature yet, to test drawing one.
  student("TEST003", "Test Student Three", {
    className: "MECH A",
    year: "1",
    hostelId: "girls-a",
    floor: "1",
    roomNo: "108",
    signatureUrl: null,
  }),
  ...GROUPS.flatMap(({ first, hostelId, floors, className, years }) =>
    Array.from({ length: 10 }, (_, i) => {
      const half = i < 5 ? 0 : 1;
      const floor = floors[half];
      const room = String((i % 5) + 1).padStart(2, "0");
      return student(`TEST${first + i}`, `Test Student ${first + i}`, {
        className,
        year: years[half],
        hostelId,
        floor,
        roomNo: floor === "Ground" ? `G-${room}` : `${floor}${room}`,
      });
    })
  ),
];
