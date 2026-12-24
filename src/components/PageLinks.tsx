import Link from "next/link";

const LINK_CLASS =
  "rounded-md border border-surface-border bg-surface-card px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface";

/** "First page" / "Next" links under a long list. Shows nothing when there is only one page. */
export function PageLinks({
  firstHref,
  nextHref,
}: {
  firstHref: string | null;
  nextHref: string | null;
}) {
  if (!firstHref && !nextHref) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex justify-between gap-3">
      {firstHref ? (
        <Link href={firstHref} className={LINK_CLASS}>
          First page
        </Link>
      ) : (
        <span />
      )}
      {nextHref && (
        <Link href={nextHref} className={LINK_CLASS}>
          Next
        </Link>
      )}
    </nav>
  );
}
