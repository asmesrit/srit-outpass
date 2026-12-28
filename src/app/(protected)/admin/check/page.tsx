import Link from "next/link";
import { findProblems } from "@/lib/appCheck/problems";
import { requireRole } from "@/lib/auth/session";

export default async function AdminCheckPage() {
  await requireRole(["admin"]);
  const problems = await findProblems();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">App Check</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Looks for anything that could stop the app from working. Admins also get a reminder once a
        week while something is listed here.
      </p>

      {problems.length === 0 ? (
        <p role="status" className="mt-6 rounded-md bg-success/10 px-4 py-3 text-sm text-text-primary">
          <strong>Everything is in order.</strong> There is nothing to do.
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {problems.map((problem) => (
            <li
              key={problem.title}
              className="rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm"
            >
              <h2 className="text-base font-semibold text-text-primary">{problem.title}</h2>
              <p className="mt-1 text-text-secondary">{problem.advice}</p>
              {problem.places && (
                <ul className="mt-3 max-h-64 list-disc space-y-1 overflow-y-auto pl-5 text-text-primary">
                  {problem.places.map((place) => (
                    <li key={place}>{place}</li>
                  ))}
                </ul>
              )}
              <Link
                href={problem.url}
                className="mt-3 inline-block font-semibold text-primary hover:underline"
              >
                {problem.action}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
