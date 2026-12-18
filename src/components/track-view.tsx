import { CheckCircle2, CircleDot, Clock, Flag, Phone, Truck } from "lucide-react";
import { BrandGlyph } from "@/components/road-mark";
import { relativeTime, shortDate } from "@/lib/format";

export type TrackStatus = {
  reference: string | null;
  origin: string;
  destination: string;
  status: string;
  departed: string | null;
  expected_arrival: string | null;
  delivered: string | null;
  company_name: string;
  company_phone: string | null;
  last_kind: string | null;
  last_location: string | null;
  last_at: string | null;
};

const LAST: Record<string, string> = { started: "Left", arrived: "Arrived at destination", delivered: "Delivered", delayed: "Delayed", resumed: "Moving again", location: "Passed" };

/** What a customer sees from a tracking link. */
export function TrackView({ s }: { s: TrackStatus | null }) {
  if (!s) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
        <div>
          <BrandGlyph className="mx-auto mb-4 size-12" />
          <h1 className="text-lg font-semibold text-fg">This tracking link isn&apos;t active</h1>
          <p className="mt-2 text-sm text-muted">Check the link, or ask the transport company for a new one.</p>
        </div>
      </main>
    );
  }

  const steps = [
    { key: "booked", label: "Booked", done: true, date: null as string | null },
    { key: "moving", label: s.status === "delayed" ? "On the way · delayed" : "On the way", done: ["in_transit", "delayed", "delivered"].includes(s.status), date: s.departed },
    { key: "delivered", label: "Delivered", done: s.status === "delivered", date: s.delivered },
  ];

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-4 py-6">
      <header className="mb-6 flex items-center gap-3">
        <BrandGlyph className="size-10" />
        <div className="leading-tight">
          <p className="font-semibold text-fg">{s.company_name}</p>
          <p className="text-xs text-muted">Shipment {s.reference}</p>
        </div>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center py-1" aria-hidden>
            <CircleDot size={16} className="text-accent" />
            <span className="my-1 w-px flex-1 bg-line-strong" />
            <Flag size={16} className="text-pos" />
          </div>
          <div className="space-y-3">
            <p className="text-lg leading-tight font-semibold text-fg">{s.origin}</p>
            <p className="text-lg leading-tight font-semibold text-fg">{s.destination}</p>
          </div>
        </div>

        <ol className="mt-6 space-y-4">
          {steps.map((st) => (
            <li key={st.key} className="flex items-start gap-3">
              {st.done ? <CheckCircle2 size={20} className={st.key === "moving" && s.status === "delayed" ? "text-warn" : "text-pos"} /> : <span className="mt-0.5 size-5 rounded-full border-2 border-line-strong" />}
              <div>
                <p className={`text-sm font-medium ${st.done ? "text-fg" : "text-muted"}`}>{st.label}</p>
                {st.date && <p className="text-xs text-muted">{shortDate(st.date)}</p>}
              </div>
            </li>
          ))}
        </ol>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <Clock size={13} /> Expected arrival
            </dt>
            <dd className="font-medium text-fg">{shortDate(s.expected_arrival)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <Truck size={13} /> Last update
            </dt>
            <dd className="font-medium text-fg">
              {s.last_kind ? (
                <>
                  {LAST[s.last_kind] ?? s.last_kind}
                  {s.last_location ? ` ${s.last_location}` : ""}
                  <span className="block text-xs font-normal text-muted">{relativeTime(s.last_at!)}</span>
                </>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-[11px] text-muted">Updates are sent by the driver from the road. This is not live GPS.</p>
      </section>

      {s.company_phone && (
        <a href={`tel:${s.company_phone.replace(/[^\d+]/g, "")}`} className="brand-gradient mt-4 flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white shadow-glow">
          <Phone size={16} /> Call {s.company_name}
        </a>
      )}
      <p className="mt-8 text-center text-[11px] text-muted">Powered by Horrick Logistics</p>
    </main>
  );
}
