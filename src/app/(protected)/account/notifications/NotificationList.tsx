"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import type { AppNotification } from "@/lib/types";
import { markAllRead, markRead } from "./actions";

type Item = AppNotification & { when: string };

export function NotificationList({ items }: { items: Item[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function open(item: Item) {
    startTransition(async () => {
      if (!item.read) await markRead(item.id);
      if (item.url) router.push(item.url);
      // The header (and its unread count) is shared between pages, so it has
      // to be refreshed explicitly.
      router.refresh();
    });
  }

  function handleMarkAll() {
    setError(null);
    startTransition(async () => {
      const result = await markAllRead();
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <div>
      {items.some((n) => !n.read) && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={handleMarkAll}
            disabled={isPending}
            className="text-sm font-medium text-primary hover:underline disabled:opacity-50"
          >
            Mark all as read
          </button>
        </div>
      )}
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}

      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => open(item)}
              disabled={isPending}
              className={clsx(
                "w-full rounded-xl border px-4 py-3.5 text-left shadow-sm transition hover:shadow-md disabled:opacity-60",
                item.read
                  ? "border-surface-border bg-surface-card"
                  : "border-accent/40 bg-accent/10"
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span
                  className={clsx(
                    "text-sm text-text-primary",
                    item.read ? "font-medium" : "font-semibold"
                  )}
                >
                  {item.title}
                  {!item.read && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="shrink-0 text-xs text-text-secondary">{item.when}</span>
              </span>
              <span className="mt-0.5 block text-sm text-text-secondary">{item.body}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
