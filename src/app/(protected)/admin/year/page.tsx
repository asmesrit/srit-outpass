import { requireRole } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/formatDate";
import { getYearState } from "@/lib/year/state";
import { ClearLastYear } from "./ClearLastYear";
import { StartYear } from "./StartYear";
import { YearMonthForm } from "./YearMonthForm";
import { YearProgress } from "./YearProgress";

export default async function AdminYearPage() {
  await requireRole(["admin"]);
  const { month, run } = await getYearState();
  const underWay = run?.stage === "moving" || run?.stage === "undoing";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">New Academic Year</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Do this once a year, after the results are final and before new first years are added.
      </p>

      {run && run.stage !== "undone" && (
        <p className="mt-4 text-sm text-text-primary">
          {underWay ? "Being changed: " : "Present academic year: "}
          <strong>{run.label}</strong>, started on {formatDateTime(run.startedAt)}.
        </p>
      )}

      {run && run.stage !== "undone" && (
        <YearProgress key={run.id + run.stage} run={run} />
      )}
      {!underWay && <StartYear />}
      {run?.stage === "done" && <ClearLastYear before={formatDate(run.startedAt)} />}

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-text-primary">Reminder</h2>
        <YearMonthForm month={month} />
      </section>
    </div>
  );
}
