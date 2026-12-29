// The made-up accounts, blocks, departments and assignments used for testing.
// local-test.mjs adds them to the emulators, live-testers.mjs to the live site.

import { crc32, deflateSync } from "node:zlib";
import {
  DEPARTMENTS,
  FIRST_YEAR_HOD_UID,
  STAFF,
  STUDENTS,
  TUTOR_CLASSES,
} from "./test-accounts.mjs";

/** A small wavy line as a PNG, standing in for a drawn signature. */
function sampleSignature(seed) {
  const width = 240;
  const height = 80;
  const rows = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  for (let x = 20; x < width - 20; x += 0.2) {
    const y = height / 2 + Math.sin(x / (6 + seed)) * 18 + Math.cos(x / (17 - seed)) * 8;
    for (let d = 0; d < 3; d++) rows[(Math.round(y) + d) * (width + 1) + 1 + Math.round(x)] = 20;
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit greyscale
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

/**
 * Adds everything, or puts it back as it was. On the live site every id starts
 * with `prefix`, so that all of it can be found and removed again.
 */
export async function addSampleData({ auth, db, password, prefix = "", phoneStart = "90000000" }) {
  const mark = (id) => prefix + id;
  const add = (collection, id, data) => db.collection(collection).doc(mark(id)).set(data);

  let people = 0;
  async function addPerson(id, email, roles, name, extra = {}) {
    const number = ++people; // kept, because students are added at the same time
    const uid = mark(id);
    const login = { email, password, displayName: name, disabled: false };
    try {
      await auth.createUser({ uid, ...login });
    } catch (err) {
      if (err.code !== "auth/uid-already-exists") throw err;
      await auth.updateUser(uid, login);
    }
    await auth.setCustomUserClaims(uid, { roles });
    await add("users", id, {
      uid,
      email,
      roles,
      name,
      phone: `${phoneStart}${String(number).padStart(2, "0")}`,
      active: true,
      signatureUrl: sampleSignature(number % 6),
      fcmTokens: [],
      createdAt: new Date().toISOString(),
      ...extra,
    });
  }

  await Promise.all([
    add("hostels", "boys-a", {
      name: "Boys Block A",
      type: "boys",
      floors: ["Ground", "1", "2", "3"],
    }),
    add("hostels", "girls-a", { name: "Girls Block A", type: "girls", floors: ["Ground", "1"] }),
    ...DEPARTMENTS.map(({ id, acUids, hodUid, ...department }) =>
      add("departments", id, { ...department, acUids: acUids.map(mark), hodUid: mark(hodUid) })
    ),
    db.collection("config").doc("academics").set({ firstYearHodUid: mark(FIRST_YEAR_HOD_UID) }),
  ]);

  for (const { uid, email, roles, name } of STAFF) await addPerson(uid, email, roles, name);
  await Promise.all(
    STUDENTS.map(({ uid, email, name, hostelId, ...details }) =>
      addPerson(uid, email, ["student"], name, {
        parentPhone: "9000000099",
        hostelId: mark(hostelId),
        ...details,
      })
    )
  );

  const warden = (id, wardenId, hostelId, level, floors) =>
    add("wardenAssignments", id, {
      wardenUid: mark(wardenId),
      hostelId: mark(hostelId),
      level,
      year: "all",
      ...(floors ? { floors } : {}),
    });
  await Promise.all([
    warden("w1", "associate", "boys-a", "chief_warden"),
    warden("w2", "associate", "girls-a", "chief_warden"),
    warden("w3", "deputy1", "boys-a", "deputy_warden", ["Ground", "1"]),
    warden("w4", "deputy2", "boys-a", "deputy_warden", ["2", "3"]),
    warden("w5", "deputy3", "girls-a", "deputy_warden"),
    ...TUTOR_CLASSES.map((c, i) =>
      add("tutorAssignments", `t${i + 1}`, { tutorUid: mark("tutor"), ...c })
    ),
  ]);
}
