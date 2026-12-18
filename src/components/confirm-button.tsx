"use client";

import { Archive, ArchiveRestore, Ban, Trash2, UserMinus } from "lucide-react";

const ICONS = { archive: Archive, restore: ArchiveRestore, delete: Trash2, void: Ban, remove: UserMinus };

/** A small icon button that submits a server action after a confirmation prompt. */
export function ConfirmButton({
  action,
  id,
  confirm,
  label,
  icon = "delete",
  fields,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  confirm?: string;
  label: string;
  icon?: keyof typeof ICONS;
  fields?: Record<string, string>;
}) {
  const Icon = ICONS[icon];
  const danger = icon === "delete" || icon === "void" || icon === "remove";
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button
        type="submit"
        aria-label={label}
        title={label}
        className={`rounded-md p-1.5 text-muted transition-colors ${danger ? "hover:bg-neg-soft hover:text-neg" : "hover:bg-accent-soft hover:text-accent-fg"}`}
      >
        <Icon size={16} />
      </button>
    </form>
  );
}
