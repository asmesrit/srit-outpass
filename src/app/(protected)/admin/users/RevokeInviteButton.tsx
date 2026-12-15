"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { revokeStaffInvite } from "@/lib/admin/actions";

export function RevokeInviteButton({ email }: { email: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await revokeStaffInvite(email);
          router.refresh();
        })
      }
      className="text-xs font-semibold text-danger hover:underline disabled:opacity-60"
    >
      {isPending ? "Revoking…" : "Revoke"}
    </button>
  );
}
