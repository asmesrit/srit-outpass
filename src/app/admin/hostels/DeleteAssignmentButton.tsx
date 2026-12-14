"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteWardenAssignment } from "@/lib/admin/actions";

export function DeleteAssignmentButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await deleteWardenAssignment(id);
          router.refresh();
        })
      }
      className="rounded-md px-2 py-1 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-60"
    >
      Remove
    </button>
  );
}
