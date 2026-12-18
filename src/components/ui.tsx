import { Info, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";
import { TRIP_STATUS_LABELS } from "@/lib/types";

/* ───────────────────────────── Page structure ───────────────────────────── */

export function PageHeader({
  title,
  description,
  eyebrow,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-cyan" />
            </span>
            {eyebrow}
          </p>
        )}
        <h1 className="display text-2xl font-semibold text-fg sm:text-[30px]">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Card({ children, className = "", padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return <section className={`min-w-0 rounded-xl border border-line bg-surface shadow-card ${padded ? "p-5" : ""} ${className}`}>{children}</section>;
}

export function CardHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ───────────────────────────── Feedback ───────────────────────────── */

export function Notice({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return (
    <div
      role={error ? "alert" : "status"}
      className={`rise mb-5 rounded-lg border px-4 py-3 text-sm ${
        error ? "border-neg/25 bg-neg-soft text-neg" : "border-pos/25 bg-pos-soft text-pos"
      }`}
    >
      {error ?? message}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      <p className="font-semibold text-fg">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Small "i" with a native tooltip: used to show how a metric is calculated. */
export function Definition({ text }: { text: string }) {
  return (
    <span title={text} aria-label={text} className="inline-flex cursor-help text-muted/70 hover:text-muted">
      <Info size={12} />
    </span>
  );
}

/* ───────────────────────────── Forms ───────────────────────────── */

/** A collapsible "Add …" panel. Native <details>, so it works without JavaScript. */
export function AddPanel({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} id="add" className="group mb-6 rounded-xl border border-line bg-surface shadow-card">
      <summary className="flex cursor-pointer items-center gap-2.5 px-5 py-3.5 text-sm font-medium text-fg select-none">
        <span className="brand-gradient grid size-6 place-items-center rounded-md text-white shadow-glow transition-transform group-open:rotate-45">
          <Plus size={15} strokeWidth={2.5} />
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
      <span className="text-[13px] font-medium text-fg-2">{text}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

const control =
  "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg shadow-card placeholder:text-muted/70 transition-colors hover:border-muted/60 focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none";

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

const buttonBase = "inline-flex shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50";
export const buttonStyles = {
  primary: `${buttonBase} brand-gradient px-4 py-2 text-white shadow-glow hover:brightness-110`,
  secondary: `${buttonBase} border border-line-strong bg-surface px-3.5 py-2 text-fg shadow-card hover:bg-surface-2`,
  ghost: `${buttonBase} px-3 py-2 text-fg-2 hover:bg-surface-2`,
};

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button type="submit" className={`mt-5 ${buttonStyles.primary}`}>
      {children}
    </button>
  );
}

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: keyof typeof buttonStyles }) {
  return (
    <Link href={href} className={buttonStyles[variant]}>
      {children}
    </Link>
  );
}

/** Pill-shaped filter tabs that are plain links (work without JavaScript). */
export function FilterTabs({ items, label: aria }: { items: { href: string; label: string; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={aria} className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface p-0.5 text-[13px] whitespace-nowrap shadow-card">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 transition-colors ${i.active ? "bg-accent-soft font-medium text-accent-fg" : "text-fg-2 hover:bg-surface-2"}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

/* ───────────────────────────── Status ───────────────────────────── */

type Tone = "pos" | "neg" | "warn" | "accent" | "neutral";

const STATUS_TONE: Record<string, Tone> = {
  active: "pos",
  delivered: "pos",
  paid: "pos",
  in_transit: "accent",
  ready: "accent",
  assigned: "accent",
  partial: "accent",
  issued: "accent",
  unpaid: "warn",
  delayed: "neg",
  overdue: "neg",
  void: "neutral",
  draft: "neutral",
  planned: "neutral",
  maintenance: "warn",
  on_leave: "warn",
  inactive: "neutral",
  cancelled: "neg",
};

const TONE_CLASSES: Record<Tone, { pill: string; dot: string }> = {
  pos: { pill: "bg-pos-soft text-pos", dot: "bg-pos" },
  neg: { pill: "bg-neg-soft text-neg", dot: "bg-neg" },
  warn: { pill: "bg-warn-soft text-warn", dot: "bg-warn" },
  accent: { pill: "bg-accent-soft text-accent-fg", dot: "bg-accent" },
  neutral: { pill: "bg-surface-2 text-fg-2", dot: "bg-muted" },
};

export function StatusPill({ status, children }: { status: string; children?: ReactNode }) {
  const tone = TONE_CLASSES[STATUS_TONE[status] ?? "neutral"];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tone.pill}`}>
      <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden />
      {children ?? (TRIP_STATUS_LABELS as Record<string, string>)[status] ?? label(status)}
    </span>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium ${TONE_CLASSES[tone].pill}`}>{children}</span>;
}

/* ───────────────────────────── Tables ───────────────────────────── */

export function Table({ head, children, align }: { head: string[]; children: ReactNode; align?: ("left" | "right")[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead className="border-b border-line bg-surface-2/60 text-[11px] font-medium tracking-wide text-muted uppercase">
          <tr>
            {head.map((h, i) => (
              <th key={i} className={`px-4 py-2.5 font-medium ${align?.[i] === "right" ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&>tr]:transition-colors [&>tr:hover]:bg-surface-2/50">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-top text-fg ${className}`}>{children}</td>;
}
