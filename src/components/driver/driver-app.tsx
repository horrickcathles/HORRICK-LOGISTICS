"use client";

import {
  AlertTriangle,
  Camera,
  Check,
  CircleDot,
  Clock,
  CloudOff,
  Droplets,
  Flag,
  Fuel,
  Languages,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Navigation,
  Package,
  Phone,
  Play,
  Send,
  Truck,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { sendCargo, sendExpense, sendProblem, sendTripAction, type CargoArgs, type DriverResult, type ExpenseArgs, type ProblemArgs, type TripArgs } from "@/app/driver/actions";
import { BrandGlyph } from "@/components/road-mark";
import { number, relativeTime, shortDate } from "@/lib/format";
import { fill, type DriverDict } from "@/lib/i18n-driver";
import { compressImage, uploadPhoto } from "@/lib/photo";

/* ───────────────────────────── Data ───────────────────────────── */

export type DTrip = {
  id: string;
  reference: string | null;
  origin: string;
  destination: string;
  status: string;
  start_date: string;
  expected_arrival: string | null;
  actual_departure: string | null;
  end_date: string | null;
  cargo: string | null;
  cargo_weight_tonnes: number | null;
  distance_km: number | null;
  plate_number: string | null;
  customer_name: string | null;
  instructions: string | null;
  last_event: string | null;
  last_event_at: string | null;
};
export type DSub = { id: string; category: string; amount: number; litres: number | null; status: string; spent_on: string; review_note: string | null; created_at: string };
export type DEvent = { id: string; trip_id: string | null; kind: string; problem: string | null; detail: string | null; location: string | null; created_at: string; resolved_at: string | null };

type Job =
  | { id: string; kind: "trip"; args: TripArgs; label: string; at: number }
  | { id: string; kind: "problem"; args: ProblemArgs; label: string; at: number }
  | { id: string; kind: "expense"; args: ExpenseArgs; label: string; at: number }
  | { id: string; kind: "cargo"; args: CargoArgs; label: string; at: number };

const OUTBOX = "hl-driver-outbox-v1";
const MOVING = ["in_transit", "delayed"];
const UPCOMING = ["planned", "assigned", "ready"];

function readOutbox(): Job[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]") as Job[];
  } catch {
    return [];
  }
}
function writeOutbox(jobs: Job[]) {
  try {
    localStorage.setItem(OUTBOX, JSON.stringify(jobs));
  } catch {}
}
function run(job: Job): Promise<DriverResult> {
  if (job.kind === "trip") return sendTripAction(job.args);
  if (job.kind === "problem") return sendProblem(job.args);
  if (job.kind === "cargo") return sendCargo(job.args);
  return sendExpense(job.args);
}

/** A trip's status as the driver sees it, including updates still waiting to send. */
function effectiveStatus(trip: DTrip, outbox: Job[]): { status: string; arrived: boolean } {
  let status = trip.status;
  let arrived = trip.last_event === "arrived";
  for (const j of outbox) {
    if (j.kind !== "trip" || j.args.tripId !== trip.id) continue;
    const a = j.args.action;
    if (a === "start" || a === "resume") status = "in_transit";
    if (a === "delay") status = "delayed";
    if (a === "deliver") status = "delivered";
    if (a === "arrive") arrived = true;
  }
  return { status, arrived };
}

/* ───────────────────────────── App ───────────────────────────── */

type Props = {
  state: "ready" | "not_linked" | "needs_update";
  t: DriverDict;
  lang: string;
  name: string;
  email: string;
  company: string;
  companyId: string;
  userId: string;
  currency: string;
  phone: string | null;
  today: string;
  trips: DTrip[];
  submissions: DSub[];
  events: DEvent[];
  signOut: () => Promise<void>;
};

type SheetKind = null | { type: "trip"; action: "start" | "arrive" | "deliver" | "resume" } | { type: "fuel" } | { type: "problem" } | { type: "update" } | { type: "cargo" };

export function DriverApp(props: Props) {
  const { t, trips, state } = props;
  const router = useRouter();
  const [outbox, setOutbox] = useState<Job[]>([]);
  const [online, setOnline] = useState(true);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "warn" | "err" } | null>(null);
  const flushing = useRef(false);

  const say = useCallback((text: string, tone: "ok" | "warn" | "err" = "ok") => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((x) => (x?.text === text ? null : x)), 5000);
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    let changed = false;
    try {
      for (const job of readOutbox()) {
        let res: DriverResult;
        try {
          res = await run(job);
        } catch {
          break; // still offline: try again later
        }
        writeOutbox(readOutbox().filter((j) => j.id !== job.id));
        changed = true;
        if (!res.ok) say(`${job.label}: ${res.error}`, "err");
      }
    } finally {
      flushing.current = false;
      setOutbox(readOutbox());
      if (changed) router.refresh();
    }
  }, [router, say]);

  useEffect(() => {
    setOutbox(readOutbox());
    setOnline(navigator.onLine);
    const on = () => {
      setOnline(true);
      void flush();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    void flush();
    const timer = window.setInterval(() => {
      if (readOutbox().length) void flush();
    }, 30_000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.clearInterval(timer);
    };
  }, [flush]);

  /** Send now, or keep it on the phone until there is a connection. */
  const submit = useCallback(
    async (job: Job): Promise<boolean> => {
      const queue = () => {
        writeOutbox([...readOutbox(), job]);
        setOutbox(readOutbox());
        say(t.savedOffline, "warn");
        return true;
      };
      if (!navigator.onLine) return queue();
      try {
        const res = await run(job);
        if (!res.ok) {
          say(res.error, "err");
          return false;
        }
        say(t.sent, "ok");
        router.refresh();
        return true;
      } catch {
        return queue();
      }
    },
    [router, say, t],
  );

  const current = useMemo(() => {
    const withState = trips.map((tr) => ({ trip: tr, ...effectiveStatus(tr, outbox) }));
    return withState.find((x) => MOVING.includes(x.status)) ?? withState.find((x) => UPCOMING.includes(x.status)) ?? null;
  }, [trips, outbox]);
  const upcoming = trips.filter((tr) => UPCOMING.includes(tr.status) && tr.id !== current?.trip.id);
  const delivered = trips.filter((tr) => tr.status === "delivered").slice(0, 5);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col pb-32">
      <Header {...props} />

      {(!online || outbox.length > 0) && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2.5 text-sm text-warn" role="status">
          <CloudOff size={16} className="shrink-0" />
          <span className="flex-1">
            {!online ? t.offline : ""}
            {!online && outbox.length > 0 ? " · " : ""}
            {outbox.length > 0 ? fill(t.queued, { n: outbox.length }) : ""}
          </span>
        </div>
      )}

      <main className="flex-1 space-y-5 px-4 pt-4">
        <div>
          <p className="text-sm text-muted">{shortDate(props.today)}</p>
          <h1 className="display text-2xl font-semibold text-fg">
            {t.hello}
            {props.name ? `, ${props.name}` : ""}
          </h1>
        </div>

        {state === "needs_update" && <Callout tone="warn" title={t.needsUpdate} />}
        {state === "not_linked" && <Callout tone="warn" title={t.notLinkedTitle} body={fill(t.notLinkedBody, { email: props.email })} />}

        {state === "ready" && (
          <>
            {current ? (
              <TripCard
                trip={current.trip}
                status={current.status}
                arrived={current.arrived}
                t={t}
                onAction={(action) => setSheet({ type: "trip", action })}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-5 py-10 text-center">
                <Truck className="mx-auto mb-3 text-muted" size={28} />
                <p className="font-semibold text-fg">{t.noTrip}</p>
                <p className="mt-1 text-sm text-muted">{t.noTripBody}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Tile icon={<Fuel size={22} />} label={t.fuel} onClick={() => setSheet({ type: "fuel" })} />
              <Tile icon={<AlertTriangle size={22} />} label={t.problem} tone="warn" onClick={() => setSheet({ type: "problem" })} />
              <Tile icon={<Send size={22} />} label={t.update} disabled={!current || !MOVING.includes(current.status)} onClick={() => setSheet({ type: "update" })} />
              <Tile icon={<Droplets size={22} />} label={t.tanker} disabled={!current || current.status === "delivered"} onClick={() => setSheet({ type: "cargo" })} />
              {props.phone ? (
                <a href={`tel:${props.phone.replace(/[^\d+]/g, "")}`} className={tileClass()}>
                  <Phone size={22} />
                  <span>{t.call}</span>
                </a>
              ) : (
                <Tile icon={<Phone size={22} />} label={t.call} disabled onClick={() => {}} />
              )}
            </div>
            {props.phone && (
              <a
                href={`https://wa.me/${props.phone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm font-medium text-fg"
              >
                <MessageCircle size={18} className="text-pos" /> {t.whatsapp}
              </a>
            )}

            {upcoming.length > 0 && (
              <Section title={t.next}>
                {upcoming.map((tr) => (
                  <Row key={tr.id} title={`${tr.origin} → ${tr.destination}`} sub={`${tr.reference ?? ""} · ${shortDate(tr.start_date)}${tr.plate_number ? ` · ${tr.plate_number}` : ""}`} right={<Pill tone="accent">{t.statuses[tr.status] ?? tr.status}</Pill>} />
                ))}
              </Section>
            )}

            {props.submissions.length > 0 && (
              <Section title={t.mine}>
                {props.submissions.slice(0, 6).map((s) => (
                  <Row
                    key={s.id}
                    title={`${(t.categories as Record<string, string>)[s.category] ?? s.category} · ${props.currency} ${number(s.amount)}`}
                    sub={`${shortDate(s.spent_on)}${s.litres ? ` · ${number(s.litres, 1)} L` : ""}${s.review_note ? ` · ${s.review_note}` : ""}`}
                    right={<Pill tone={s.status === "approved" ? "pos" : s.status === "rejected" ? "neg" : "warn"}>{s.status === "approved" ? t.approved : s.status === "rejected" ? t.rejected : t.pending}</Pill>}
                  />
                ))}
              </Section>
            )}

            {props.events.length > 0 && (
              <Section title={t.myUpdates}>
                {props.events.slice(0, 6).map((e) => (
                  <Row
                    key={e.id}
                    title={`${t.events[e.kind] ?? e.kind}${e.problem ? `: ${(t.problems as Record<string, string>)[e.problem] ?? e.problem}` : ""}`}
                    sub={[e.location, e.detail].filter(Boolean).join(" · ") || "—"}
                    right={<span className="text-xs whitespace-nowrap text-muted">{relativeTime(e.created_at)}</span>}
                  />
                ))}
              </Section>
            )}

            {delivered.length > 0 && (
              <Section title={t.recent}>
                {delivered.map((tr) => (
                  <Row key={tr.id} title={`${tr.origin} → ${tr.destination}`} sub={`${tr.reference ?? ""} · ${shortDate(tr.end_date ?? tr.start_date)}`} right={<Pill tone="pos">{t.statuses.delivered}</Pill>} />
                ))}
              </Section>
            )}
          </>
        )}
      </main>

      {state === "ready" && (
        <button
          onClick={() => window.dispatchEvent(new Event("open-assistant"))}
          className="brand-gradient fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto flex h-16 max-w-[calc(36rem-2rem)] items-center justify-center gap-3 rounded-2xl text-base font-semibold text-white shadow-pop"
        >
          <Mic size={22} /> {t.speak}
          <span className="hidden text-sm font-normal text-white/75 min-[400px]:inline">· {t.speakHint.split(".")[0]}</span>
        </button>
      )}

      {toast && (
        <div
          role="status"
          className={`rise fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-xl px-4 py-3 text-sm font-medium shadow-pop ${
            toast.tone === "ok" ? "bg-pos text-white" : toast.tone === "warn" ? "bg-warn text-white" : "bg-neg text-white"
          }`}
        >
          {toast.text}
        </div>
      )}

      {sheet && (
        <Sheets
          sheet={sheet}
          close={() => setSheet(null)}
          props={props}
          trip={current?.trip ?? null}
          status={current?.status ?? null}
          online={online}
          submit={submit}
        />
      )}
    </div>
  );
}

/* ───────────────────────────── Pieces ───────────────────────────── */

function Header({ t, company, lang, signOut }: Props) {
  const router = useRouter();
  return (
    <header className="rail sticky top-0 z-20 flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <BrandGlyph className="size-9" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold text-white">{company}</p>
        <p className="text-[11px] tracking-[0.2em] text-[#7dd3fc] uppercase">Horrick · {t.app}</p>
      </div>
      <button
        onClick={() => {
          document.cookie = `lang=${lang === "sw" ? "en" : "sw"}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}
        className="flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-white"
        aria-label="Language"
      >
        <Languages size={14} /> {lang === "sw" ? "EN" : "SW"}
      </button>
      <form action={signOut}>
        <button className="grid size-9 place-items-center rounded-lg bg-white/10 text-white/80" aria-label={t.signOut} title={t.signOut}>
          <LogOut size={16} />
        </button>
      </form>
    </header>
  );
}

function TripCard({ trip, status, arrived, t, onAction }: { trip: DTrip; status: string; arrived: boolean; t: DriverDict; onAction: (a: "start" | "arrive" | "deliver" | "resume") => void }) {
  const moving = MOVING.includes(status);
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t.yourTrip} · {trip.reference}
        </span>
        <Pill tone={status === "delayed" ? "neg" : moving ? "accent" : "neutral"}>{t.statuses[status] ?? status}</Pill>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center py-1" aria-hidden>
            <CircleDot size={16} className="text-accent" />
            <span className="my-1 w-px flex-1 bg-line-strong" />
            <Flag size={16} className="text-pos" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-lg leading-tight font-semibold text-fg">{trip.origin}</p>
            <p className="text-lg leading-tight font-semibold text-fg">{trip.destination}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
          <Info icon={<Truck size={14} />} label={t.truck} value={trip.plate_number ?? "—"} />
          <Info icon={<Clock size={14} />} label={moving ? t.expected : t.departed} value={shortDate(moving ? trip.expected_arrival : trip.start_date)} />
          {trip.cargo && <Info icon={<Package size={14} />} label={t.cargo} value={`${trip.cargo}${trip.cargo_weight_tonnes ? ` · ${number(trip.cargo_weight_tonnes, 1)} t` : ""}`} />}
          {trip.customer_name && <Info icon={<Navigation size={14} />} label={t.customer} value={trip.customer_name} />}
        </dl>

        {trip.instructions && (
          <div className="rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-3 text-sm">
            <p className="mb-0.5 text-xs font-semibold text-accent-fg">{t.instructions}</p>
            <p className="whitespace-pre-wrap text-fg">{trip.instructions}</p>
          </div>
        )}

        <div className="grid gap-2">
          {UPCOMING.includes(status) && <Big onClick={() => onAction("start")} icon={<Play size={20} />}>{t.start}</Big>}
          {status === "delayed" && <Big onClick={() => onAction("resume")} icon={<Play size={20} />}>{t.resume}</Big>}
          {moving && !arrived && (
            <>
              <Big onClick={() => onAction("arrive")} icon={<MapPin size={20} />}>{t.arrived}</Big>
              <Big variant="secondary" onClick={() => onAction("deliver")} icon={<Check size={20} />}>{t.delivered}</Big>
            </>
          )}
          {moving && arrived && <Big onClick={() => onAction("deliver")} icon={<Check size={20} />}>{t.delivered}</Big>}
        </div>
      </div>
    </section>
  );
}

function Info({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted">
        {icon}
        {label}
      </dt>
      <dd className="truncate font-medium text-fg">{value}</dd>
    </div>
  );
}

function Big({ children, onClick, icon, variant = "primary", type = "button", disabled }: { children: ReactNode; onClick?: () => void; icon?: ReactNode; variant?: "primary" | "secondary"; type?: "button" | "submit"; disabled?: boolean }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition-transform active:scale-[0.99] disabled:opacity-50 ${
        variant === "primary" ? "brand-gradient text-white shadow-glow" : "border border-line-strong bg-surface text-fg"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

const tileClass = (tone?: "warn", disabled?: boolean) =>
  `flex h-24 flex-col items-start justify-between rounded-2xl border p-4 text-left text-[15px] font-semibold transition-colors ${
    disabled ? "border-line bg-surface text-muted opacity-60" : tone === "warn" ? "border-warn/30 bg-warn-soft text-warn" : "border-line bg-surface text-fg active:bg-surface-2"
  }`;

function Tile({ icon, label, onClick, tone, disabled }: { icon: ReactNode; label: string; onClick: () => void; tone?: "warn"; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className={tileClass(tone, disabled)}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{children}</ul>
    </section>
  );
}

function Row({ title, sub, right }: { title: string; sub: string; right?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{title}</p>
        <p className="truncate text-xs text-muted">{sub}</p>
      </div>
      {right}
    </li>
  );
}

function Pill({ tone, children }: { tone: "pos" | "neg" | "warn" | "accent" | "neutral"; children: ReactNode }) {
  const cls = { pos: "bg-pos-soft text-pos", neg: "bg-neg-soft text-neg", warn: "bg-warn-soft text-warn", accent: "bg-accent-soft text-accent-fg", neutral: "bg-surface-2 text-fg-2" }[tone];
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

function Callout({ tone, title, body }: { tone: "warn"; title: string; body?: string }) {
  return (
    <div className={`rounded-2xl border px-4 py-4 ${tone === "warn" ? "border-warn/30 bg-warn-soft" : ""}`}>
      <p className="font-semibold text-fg">{title}</p>
      {body && <p className="mt-1 text-sm text-fg-2">{body}</p>}
    </div>
  );
}

/* ───────────────────────────── Sheets (forms) ───────────────────────────── */

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={title}>
      <button className="absolute inset-0 bg-black/55" aria-label="Close" onClick={onClose} />
      <div className="rise relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-line bg-surface px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-pop sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-fg">{title}</h2>
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full bg-surface-2 text-fg-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls = "h-12 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15";

function FieldL({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-fg-2">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
            value === o.value ? "border-accent bg-accent-soft text-accent-fg" : "border-line bg-surface text-fg-2"
          }`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PhotoPicker({ label, t, online, onChange }: { label: string; t: DriverDict; online: boolean; onChange: (b: Blob | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  if (!online) return <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-xs text-muted">{t.photoNeedsNet}</p>;
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-fg-2">{label}</span>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const blob = await compressImage(f);
          setPreview(URL.createObjectURL(blob));
          onChange(blob);
        }}
      />
      {preview ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="size-16 rounded-lg object-cover" />
          <span className="flex-1 text-sm text-pos">{t.photoReady}</span>
          <button type="button" onClick={() => ref.current?.click()} className="rounded-lg border border-line px-3 py-2 text-sm text-fg-2">
            {t.retake}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm font-medium text-fg-2">
          <Camera size={18} /> {t.takePhoto}
        </button>
      )}
    </div>
  );
}

const toNum = (v: string) => {
  const n = Number(v.replace(/[,\s]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
};

function Sheets({
  sheet,
  close,
  props,
  trip,
  status,
  online,
  submit,
}: {
  sheet: Exclude<SheetKind, null>;
  close: () => void;
  props: Props;
  trip: DTrip | null;
  status: string | null;
  online: boolean;
  submit: (job: Job) => Promise<boolean>;
}) {
  const { t } = props;
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [f, setF] = useState<Record<string, string>>({ category: "fuel", problem: "breakdown", kind: "location" });
  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const go = async (make: (photoPath?: string) => Job) => {
    setBusy(true);
    try {
      let path: string | undefined;
      if (photo && navigator.onLine) {
        try {
          path = await uploadPhoto(photo, props.companyId, props.userId);
        } catch {
          path = undefined; // send without the photo rather than lose the update
        }
      }
      if (await submit(make(path))) close();
    } finally {
      setBusy(false);
    }
  };
  const id = () => crypto.randomUUID();

  if (sheet.type === "trip" && trip) {
    const title = { start: t.start, arrive: t.arrived, deliver: t.delivered, resume: t.resume }[sheet.action];
    return (
      <Sheet title={title} onClose={close}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const tankerLitres = toNum(f.tankLitres ?? "");
            const stage = sheet.action === "start" ? "loaded" : "delivered";
            if (tankerLitres && (sheet.action === "start" || sheet.action === "deliver")) {
              // Sent first, so the delivered reading lands while the trip is still on the road.
              void submit({ id: id(), kind: "cargo", label: t.tanker, at: Date.now(), args: { tripId: trip.id, stage, litres: tankerLitres, clientId: crypto.randomUUID() } });
            }
            void go((p) => ({
              id: id(),
              kind: "trip",
              label: title,
              at: Date.now(),
              args: {
                tripId: trip.id,
                action: sheet.action,
                odometer: toNum(f.odometer ?? ""),
                location: f.location ?? (sheet.action === "arrive" ? trip.destination : undefined),
                detail: sheet.action === "deliver" && f.receiver ? `${t.receivedBy}: ${f.receiver}` : f.note,
                photo: p,
                clientId: crypto.randomUUID(),
              },
            }));
          }}
        >
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm font-medium text-fg">
            {trip.reference} · {trip.origin} → {trip.destination}
          </p>
          {sheet.action === "deliver" && (
            <>
              <PhotoPicker label={t.podPhoto} t={t} online={online} onChange={setPhoto} />
              <FieldL label={t.receivedBy}>
                <input className={inputCls} value={f.receiver ?? ""} onChange={set("receiver")} autoComplete="off" />
              </FieldL>
            </>
          )}
          {sheet.action === "arrive" && (
            <FieldL label={t.where}>
              <input className={inputCls} value={f.location ?? trip.destination} onChange={set("location")} />
            </FieldL>
          )}
          <FieldL label={t.odometer} hint={t.odometerHint}>
            <input className={inputCls} inputMode="numeric" value={f.odometer ?? ""} onChange={set("odometer")} />
          </FieldL>
          {(sheet.action === "start" || sheet.action === "deliver") && (
            <FieldL label={sheet.action === "start" ? t.cargoLitresLoaded : t.cargoLitresDelivered} hint={t.cargoHint}>
              <input className={inputCls} inputMode="decimal" value={f.tankLitres ?? ""} onChange={set("tankLitres")} />
            </FieldL>
          )}
          <Big type="submit" disabled={busy}>{busy ? t.sending : title}</Big>
        </form>
      </Sheet>
    );
  }

  if (sheet.type === "fuel") {
    const cats = ["fuel", "tolls", "parking", "allowances", "loading", "repairs", "tyres", "other"] as const;
    const isFuel = f.category === "fuel";
    return (
      <Sheet title={t.fuel} onClose={close}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const amount = toNum(f.amount ?? "");
            if (!amount) return;
            void go((p) => ({
              id: id(),
              kind: "expense",
              label: t.fuel,
              at: Date.now(),
              args: {
                tripId: trip && status !== "delivered" ? trip.id : null,
                category: f.category,
                amount,
                litres: isFuel ? toNum(f.litres ?? "") : undefined,
                odometer: toNum(f.odometer ?? ""),
                vendor: f.vendor,
                note: f.note,
                receipt: p,
                clientId: crypto.randomUUID(),
              },
            }));
          }}
        >
          <Choice value={f.category} onChange={(v) => setF((x) => ({ ...x, category: v }))} options={cats.map((c) => ({ value: c, label: (t.categories as Record<string, string>)[c] ?? c }))} />
          <FieldL label={fill(t.amount, { currency: props.currency })}>
            <input className={`${inputCls} text-xl font-semibold`} inputMode="decimal" required value={f.amount ?? ""} onChange={set("amount")} autoFocus />
          </FieldL>
          {isFuel && (
            <div className="grid grid-cols-2 gap-3">
              <FieldL label={t.litres}>
                <input className={inputCls} inputMode="decimal" value={f.litres ?? ""} onChange={set("litres")} />
              </FieldL>
              <FieldL label={t.odometer}>
                <input className={inputCls} inputMode="numeric" value={f.odometer ?? ""} onChange={set("odometer")} />
              </FieldL>
            </div>
          )}
          <FieldL label={t.station}>
            <input className={inputCls} value={f.vendor ?? ""} onChange={set("vendor")} />
          </FieldL>
          <PhotoPicker label={t.receiptPhoto} t={t} online={online} onChange={setPhoto} />
          <Big type="submit" disabled={busy || !toNum(f.amount ?? "")}>{busy ? t.sending : t.send}</Big>
        </form>
      </Sheet>
    );
  }

  if (sheet.type === "problem") {
    const kinds = ["breakdown", "tyre", "accident", "police", "border", "weather", "fuel", "medical", "other"] as const;
    const urgent = f.problem === "accident" || f.problem === "medical";
    return (
      <Sheet title={t.problem} onClose={close}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void go((p) => ({
              id: id(),
              kind: "problem",
              label: t.problem,
              at: Date.now(),
              args: { tripId: trip && status !== "delivered" ? trip.id : null, problem: f.problem, detail: f.note, location: f.location, photo: p, clientId: crypto.randomUUID() },
            }));
          }}
        >
          <Choice value={f.problem} onChange={(v) => setF((x) => ({ ...x, problem: v }))} options={kinds.map((k) => ({ value: k, label: (t.problems as Record<string, string>)[k] }))} />
          {urgent && <p className="rounded-xl border border-neg/30 bg-neg-soft px-3.5 py-3 text-sm font-medium text-neg">{t.emergency}</p>}
          <FieldL label={t.what}>
            <textarea className={`${inputCls} h-24 py-3`} value={f.note ?? ""} onChange={set("note")} />
          </FieldL>
          <FieldL label={t.where}>
            <input className={inputCls} placeholder={t.wherePh} value={f.location ?? ""} onChange={set("location")} />
          </FieldL>
          <PhotoPicker label={t.photoOptional} t={t} online={online} onChange={setPhoto} />
          <Big type="submit" disabled={busy}>{busy ? t.sending : t.send}</Big>
        </form>
      </Sheet>
    );
  }

  if (sheet.type === "update" && trip) {
    const options = [
      { value: "location", label: t.location, icon: <MapPin size={16} /> },
      ...(status === "in_transit" ? [{ value: "delay", label: t.delay, icon: <Clock size={16} /> }] : []),
      { value: "note", label: t.noteKind, icon: <MessageCircle size={16} /> },
    ];
    return (
      <Sheet title={t.update} onClose={close}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void go(() => ({
              id: id(),
              kind: "trip",
              label: t.update,
              at: Date.now(),
              args: { tripId: trip.id, action: f.kind, location: f.location, detail: f.note, odometer: toNum(f.odometer ?? ""), clientId: crypto.randomUUID() },
            }));
          }}
        >
          <Choice value={f.kind} onChange={(v) => setF((x) => ({ ...x, kind: v }))} options={options} />
          <FieldL label={t.where}>
            <input className={inputCls} placeholder={t.wherePh} value={f.location ?? ""} onChange={set("location")} />
          </FieldL>
          <FieldL label={f.kind === "delay" ? t.what : t.note}>
            <textarea className={`${inputCls} h-20 py-3`} value={f.note ?? ""} onChange={set("note")} />
          </FieldL>
          <Big type="submit" disabled={busy}>{busy ? t.sending : t.send}</Big>
        </form>
      </Sheet>
    );
  }

  if (sheet.type === "cargo" && trip) {
    const stage = (f.stage ?? (status && ["in_transit", "delayed"].includes(status) ? "delivered" : "loaded")) as "loaded" | "delivered";
    const intact = f.intact ?? "";
    return (
      <Sheet title={t.tanker} onClose={close}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const litres = toNum(f.litres ?? "");
            if (!litres) return;
            const temp = Number((f.temp ?? "").replace(",", "."));
            void go((p) => ({
              id: id(),
              kind: "cargo",
              label: t.tanker,
              at: Date.now(),
              args: {
                tripId: trip.id,
                stage,
                litres,
                temperature: (f.temp ?? "").trim() && Number.isFinite(temp) ? temp : undefined,
                litres15: toNum(f.l15 ?? ""),
                compartment: f.compartment,
                seals: f.seals,
                sealsIntact: intact === "yes" ? true : intact === "no" ? false : null,
                document: f.doc,
                photo: p,
                clientId: crypto.randomUUID(),
              },
            }));
          }}
        >
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm font-medium text-fg">
            {trip.reference} · {trip.origin} → {trip.destination}
          </p>
          <Choice
            value={stage}
            onChange={(v) => setF((x) => ({ ...x, stage: v }))}
            options={[
              { value: "loaded", label: t.cargoLoaded },
              { value: "delivered", label: t.cargoDelivered },
            ]}
          />
          <FieldL label={t.cargoLitres} hint={t.cargoHint}>
            <input className={`${inputCls} text-xl font-semibold`} inputMode="decimal" required value={f.litres ?? ""} onChange={set("litres")} autoFocus />
          </FieldL>
          <div className="grid grid-cols-2 gap-3">
            <FieldL label={t.cargoTemp}>
              <input className={inputCls} inputMode="decimal" value={f.temp ?? ""} onChange={set("temp")} />
            </FieldL>
            <FieldL label={t.cargoCompartment}>
              <input className={inputCls} value={f.compartment ?? ""} onChange={set("compartment")} />
            </FieldL>
          </div>
          <FieldL label={t.cargo15}>
            <input className={inputCls} inputMode="decimal" value={f.l15 ?? ""} onChange={set("l15")} />
          </FieldL>
          <FieldL label={t.cargoSealsIntact}>
            <Choice
              value={intact}
              onChange={(v) => setF((x) => ({ ...x, intact: v }))}
              options={[
                { value: "yes", label: t.yes },
                { value: "no", label: t.no },
              ]}
            />
          </FieldL>
          <div className="grid grid-cols-2 gap-3">
            <FieldL label={t.cargoSeals}>
              <input className={inputCls} value={f.seals ?? ""} onChange={set("seals")} />
            </FieldL>
            <FieldL label={t.cargoDoc}>
              <input className={inputCls} value={f.doc ?? ""} onChange={set("doc")} />
            </FieldL>
          </div>
          <PhotoPicker label={t.cargoPhoto} t={t} online={online} onChange={setPhoto} />
          <Big type="submit" disabled={busy || !toNum(f.litres ?? "")}>{busy ? t.sending : t.send}</Big>
        </form>
      </Sheet>
    );
  }

  return null;
}
