"use client";

import { Trash2 } from "lucide-react";

export function DeleteButton({
  action,
  id,
  what,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  what: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete this ${what}? This can't be undone.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        aria-label={`Delete ${what}`}
        className="rounded p-1.5 text-muted hover:bg-brake-soft hover:text-brake"
      >
        <Trash2 size={16} />
      </button>
    </form>
  );
}
