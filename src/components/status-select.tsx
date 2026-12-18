"use client";

import { label } from "@/lib/format";

/** A status dropdown that saves as soon as it changes. */
export function StatusSelect({
  action,
  id,
  value,
  options,
  labels,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  value: string;
  options: readonly string[];
  labels?: Record<string, string>;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={value}
        aria-label="Status"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="rounded-md border border-line-strong bg-surface px-2 py-1 text-xs text-fg hover:border-muted/60"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {labels?.[o] ?? label(o)}
          </option>
        ))}
      </select>
    </form>
  );
}
