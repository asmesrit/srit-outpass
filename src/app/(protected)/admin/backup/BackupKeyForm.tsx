"use client";

import { useState, useTransition } from "react";
import { createBackupKey } from "@/lib/admin/backupActions";
import { formatDateTime } from "@/lib/formatDate";

export function BackupKeyForm({
  ending,
  createdAt,
}: {
  ending: string | null;
  createdAt: string | null;
}) {
  const [key, setKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate() {
    if (
      ending &&
      !window.confirm("The current key stops working, and backups stop until the server PC is set up again. Continue?")
    ) {
      return;
    }
    setError(null);
    setCopied(false);
    startTransition(async () => {
      try {
        const result = await createBackupKey();
        if (result.ok) setKey(result.key);
        else setError(result.error);
      } catch {
        setError("Could not create the key. Please try again.");
      }
    });
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(key!);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the key and copy it by hand.");
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {key ? (
        <>
          <code className="block select-all break-all rounded-md bg-surface px-3 py-2 text-sm">{key}</code>
          <p className="text-xs text-text-secondary">
            This is shown only once. Anyone with this key can read all the data, so don&apos;t share it.
          </p>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            {copied ? "Copied" : "Copy Key"}
          </button>
        </>
      ) : (
        <>
          {ending && (
            <p className="text-xs text-text-secondary">
              Current key ends in {ending}, created {formatDateTime(createdAt)}.
            </p>
          )}
          <button
            type="button"
            onClick={handleCreate}
            disabled={isPending}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-60"
          >
            {isPending ? "Creating…" : ending ? "Replace Key" : "Create Key"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
