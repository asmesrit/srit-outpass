import type { Outpass } from "@/lib/types";

const LINK = "rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark";

/**
 * Opens an issued pass, and the leave form that goes with leave, to print or
 * save. The form is always complete by then, as leave isn't issued without it.
 */
export function PrintDocuments({ outpass }: { outpass: Pick<Outpass, "id" | "leaveForm"> }) {
  return (
    <div className="flex flex-wrap gap-3">
      <a href={`/api/pdf/${outpass.id}`} target="_blank" rel="noopener noreferrer" className={LINK}>
        Print Outpass (PDF)
      </a>
      {outpass.leaveForm && (
        <a
          href={`/api/leave-form/${outpass.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          Print Leave Form (PDF)
        </a>
      )}
    </div>
  );
}
