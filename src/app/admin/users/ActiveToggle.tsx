"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUserActive } from "@/lib/admin/actions";

export function ActiveToggle({ uid, active }: { uid: string; active: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await setUserActive(uid, !active);
          router.refresh();
        })
      }
      className={
        active
          ? "rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success transition hover:bg-success/25 disabled:opacity-60"
          : "rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-danger transition hover:bg-danger/25 disabled:opacity-60"
      }
    >
      {active ? "Active" : "Inactive"}
    </button>
  );
}
