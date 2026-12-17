import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { label } from "@/lib/format";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="display text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Notice({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return (
    <div
      role="status"
      className={`mb-5 rounded-md border px-4 py-3 text-sm ${
        error ? "border-brake/30 bg-brake-soft text-brake" : "border-moss/30 bg-moss-soft text-moss"
      }`}
    >
      {error ?? message}
    </div>
  );
}

/** A collapsible "Add …" panel. Native <details>, so it works without JavaScript. */
export function AddPanel({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mb-6 rounded-lg border border-line bg-white">
      <summary className="flex cursor-pointer items-center gap-2 px-5 py-4 text-sm font-semibold select-none">
        <span className="grid size-6 place-items-center rounded bg-signal text-ink transition group-open:rotate-45">
          <Plus size={16} strokeWidth={2.5} />
        </span>
        {title}
      </summary>
      <div className="border-t border-line px-5 py-5">{children}</div>
    </details>
  );
}

export function Field({ label: text, children, hint, wide }: { label: string; children: ReactNode; hint?: string; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm ${wide ? "sm:col-span-2" : ""}`}>
      <span className="font-medium">{text}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

const control =
  "w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${control} ${props.className ?? ""}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={2} {...props} className={`${control} ${props.className ?? ""}`} />;
}

export function Select({
  options,
  placeholder,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
}) {
  return (
    <select {...props} className={`${control} ${props.className ?? ""}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o} value={o}>
            {label(o)}
          </option>
        ) : (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ),
      )}
    </select>
  );
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="mt-5 inline-flex items-center rounded-md bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-2"
    >
      {children}
    </button>
  );
}

const tones: Record<string, string> = {
  active: "bg-moss-soft text-moss",
  delivered: "bg-moss-soft text-moss",
  in_transit: "bg-signal-soft text-ink",
  planned: "bg-paper text-ink-3 ring-1 ring-line",
  maintenance: "bg-signal-soft text-ink",
  on_leave: "bg-signal-soft text-ink",
  inactive: "bg-paper text-muted ring-1 ring-line",
  cancelled: "bg-brake-soft text-brake",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tones[status] ?? "bg-paper"}`}>
      {label(status)}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-white px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</p>}
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-top ${className}`}>{children}</td>;
}
