"use client";

import type { ComponentProps } from "react";
import { toInputValue } from "@/lib/formatDate";

/** A date and time picker that greys out times that have already gone. */
export function FutureTimeInput(props: Omit<ComponentProps<"input">, "type" | "min" | "onFocus">) {
  return (
    <input
      {...props}
      type="datetime-local"
      // Set when it's opened, because the page may have been open for a while.
      onFocus={(e) => {
        e.currentTarget.min = toInputValue();
      }}
    />
  );
}
