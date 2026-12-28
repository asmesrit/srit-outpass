import "server-only";

import { getAcademics } from "@/lib/academics";
import { findGaps } from "@/lib/appCheck/gaps";
import { getBackupState, isBackupLate } from "@/lib/backup/state";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { listHostels } from "@/lib/hostels";
import { STAFF_ROLES } from "@/lib/roles";
import { estimateStorage } from "@/lib/storageEstimate";
import type { TutorAssignment, UserProfile } from "@/lib/types";
import type { Assignment } from "@/lib/warden/coverage";
import { isYearChangeDue } from "@/lib/year/academicYear";
import { getYearState, lastChangeAt } from "@/lib/year/state";

/** Something the admin should put right, with the page where that is done. */
export interface Problem {
  title: string;
  advice: string;
  // Where exactly, one line each.
  places?: string[];
  url: string;
  action: string;
}

const STORAGE_WARNING = 0.7;

/**
 * Everything that would stop the app from running by itself. Costs about one
 * read per student, so it is only for the App Check page and a weekly reminder.
 */
export async function findProblems(): Promise<Problem[]> {
  const [backup, year, storage, academics, hostels, staff, students, wardens, tutors] =
    await Promise.all([
      getBackupState(),
      getYearState(),
      estimateStorage(),
      getAcademics(),
      listHostels(),
      adminDb.collection("users").where("roles", "array-contains-any", [...STAFF_ROLES]).select("roles", "active").get(),
      adminDb
        .collection("users")
        .where("roles", "array-contains", "student")
        .select("year", "className", "hostelId", "floor", "active", "approval")
        .get(),
      adminDb.collection("wardenAssignments").get(),
      adminDb.collection("tutorAssignments").get(),
    ]);
  const problems: Problem[] = [];

  if (!backup.lastSuccessAt || isBackupLate(backup)) {
    problems.push({
      title: "The daily backup isn't working",
      advice: backup.lastSuccessAt
        ? `The last one was saved on ${formatDateTime(backup.lastSuccessAt)}. Check that the server PC is on and connected to the internet.`
        : "No backup has been saved yet. Set up the server PC.",
      url: "/admin/backup",
      action: "Open Backup",
    });
  }

  if (year.run?.stage === "moving" || year.run?.stage === "undoing") {
    problems.push({
      title: "The change of academic year isn't finished",
      advice: "It stopped partway. Open the page and press Continue.",
      url: "/admin/year",
      action: "Open New Academic Year",
    });
  } else if (isYearChangeDue(year.month, lastChangeAt(year), new Date().toISOString())) {
    problems.push({
      title: "The new academic year hasn't been started",
      advice: "Start it once the results are final, before new first years are added.",
      url: "/admin/year",
      action: "Open New Academic Year",
    });
  }

  const people = staff.docs.map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile);
  const working = people.filter((p) => p.active !== false);
  if (working.filter((p) => p.roles.includes("admin")).length < 2) {
    problems.push({
      title: "There is only one admin",
      advice: "If that person leaves or loses their login, nobody can manage the app. Add a second.",
      url: "/admin/users",
      action: "Open Users",
    });
  }

  const gaps = findGaps({
    students: students.docs
      .map((doc) => doc.data() as UserProfile)
      .filter((s) => s.active !== false && !s.approval),
    hostels,
    departments: academics.departments,
    firstYearHodUid: academics.firstYearHodUid,
    wardenAssignments: wardens.docs.map((doc) => doc.data() as Assignment),
    tutorAssignments: tutors.docs.map((doc) => doc.data() as TutorAssignment),
    activeStaff: new Set(working.map((p) => p.uid)),
  });
  if (gaps.hostels.length > 0) {
    problems.push({
      title: "Some students have no warden",
      advice:
        "Without a deputy for their floor, requests go to all the block's deputies, or to nobody if there are none.",
      places: gaps.hostels,
      url: "/admin/hostels",
      action: "Open Hostels",
    });
  }
  if (gaps.academics.length > 0) {
    problems.push({
      title: "Some students can't ask for leave",
      advice: "Leave needs a tutor, an Academic Coordinator and an HOD. Outpasses still work.",
      places: gaps.academics,
      url: "/admin/academics",
      action: "Open Academics",
    });
  }

  if (storage.estimatedBytes > storage.freeBytes * STORAGE_WARNING) {
    problems.push({
      title: "The database is getting full",
      advice: `About ${Math.round((storage.estimatedBytes / storage.freeBytes) * 100)}% of the free space is used. Remove old passes that are in the backup.`,
      url: "/admin/backup",
      action: "Open Backup",
    });
  }
  return problems;
}
