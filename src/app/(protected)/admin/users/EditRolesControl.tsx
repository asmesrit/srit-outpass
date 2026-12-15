"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateUserRoles } from "@/lib/admin/actions";
import { ROLE_LABELS, formatRoles } from "@/lib/roles";
import type { UserRole } from "@/lib/types";

const EDITABLE_ROLES: UserRole[] = [
  "tutor",
  "deputy_warden",
  "chief_warden",
  "security",
  "print_shop",
  "admin",
];

export function EditRolesControl({ uid, roles }: { uid: string; roles: UserRole[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<UserRole[]>(roles);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle(role: UserRole) {
    setSelected((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  function save() {
    setError(null);
    if (selected.length === 0) {
      setError("Select at least one role");
      return;
    }
    startTransition(async () => {
      try {
        await updateUserRoles(uid, selected);
        setEditing(false);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update roles.");
      }
    });
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setSelected(roles);
          setEditing(true);
        }}
        className="text-text-primary underline decoration-dotted underline-offset-2 hover:text-primary"
        title="Edit roles"
      >
        {formatRoles(roles)}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {EDITABLE_ROLES.map((role) => (
          <label key={role} className="flex items-center gap-1 text-xs text-text-primary">
            <input
              type="checkbox"
              checked={selected.includes(role)}
              onChange={() => toggle(role)}
            />
            {ROLE_LABELS[role]}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={save}
          className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => setEditing(false)}
          className="rounded-md border border-surface-border px-2.5 py-1 text-xs text-text-secondary hover:bg-surface"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
