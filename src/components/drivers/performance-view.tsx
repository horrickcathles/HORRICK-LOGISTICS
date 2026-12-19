import Link from "next/link";
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, Clock, Fuel, Radio, ShieldAlert, Smartphone } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, Card, CardHeader, Definition, EmptyState, FilterTabs, PageHeader, Table, Td } from "@/components/ui";
import { DRIVER_DEFINITIONS as D, GRADE_RULES, MIN_SAMPLE, teamNotes, type Grade, type Rated, type Scorecard } from "@/lib/drivers";
import { money, number, shortDate } from "@/lib/format";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/period";

const GRADE_STYLE: Record<Grade, { label: string; cls: string; bar: string }> = {
  good: { label: "Good", cls: "bg-pos-soft text-pos", bar: "bg-pos" },
  ok: { label: "OK", cls: "bg-warn-soft text-warn", bar: "bg-warn" },
  poor: { label: "Needs work", cls: "bg-neg-soft text-neg", bar: "bg-neg" },
  none: { label: "Not enough yet", cls: "bg-surface-2 text-muted", bar: "bg-line-strong" },
};

export function DriverPerformanceView({ cards, period, driverId, currency, phase3 }: { cards: Scorecard[]; period: Period; driverId: string | null; currency: string; phase3: boolean }) {
  const qs = (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    const m = { period: period.key, from: period.key === "custom" ? period.from : null, to: period.key === "custom" ? period.to : null, driver: driverId, ...p };
    for (const [k, v] of Object.entries(m)) if (v) s.set(k, v);
    return `/drivers/performance?${s}`;
  };
  const one = driverId ? cards.find((c) => c.driver_id === driverId) : null;
  const notes = teamNotes(cards);
  const active = cards.filter((c) => c.started || c.delivered || c.inTransit);
  const totals = {
    delivered: cards.reduce((s, c) => s + c.delivered, 0),
    timed: cards.reduce((s, c) => s + c.onTime.sample, 0),
    onTime: cards.reduce((s, c) => s + (c.onTime.value ?? 0) * c.onTime.sample, 0),
    km: cards.reduce((s, c) => s + c.km, 0),
    incidents: cards.reduce((s, c) => s + c.incidents, 0),
    accidents: cards.reduce((s, c) => s + c.accidents, 0),
  };

  return (
    <>
      <PageHeader
        eyebrow="Driver performance"
        title={one ? one.name : "How your drivers are doing"}
        description={one ? `Scorecard for ${period.label}. Every rating shows the trips behind it.` : "On-time delivery, fuel, proof of delivery and road updates for every driver, from the trips and updates the app already records."}
      >
        <Link href="/drivers" className="text-sm font-medium text-accent-fg hover:underline print:hidden">
          Manage drivers
        </Link>
      </PageHeader>

      <div className="-mt-2 mb-6 flex flex-wrap items-center gap-3 print:hidden">
        {one && (
          <Link href={qs({ driver: null })} className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft size={14} /> All drivers
          </Link>
        )}
        <FilterTabs label="Reporting period" items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: qs({ period: p, from: null, to: null }), label: PERIOD_LABELS[p], active: period.key === p }))} />
      </div>

      {!phase3 && (
        <Card className="mb-6 flex items-start gap-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
          <p className="text-sm text-fg-2">Proof of delivery, road updates and incidents need the driver app, which needs migration 003 in the database. On-time and fuel ratings work already.</p>
        </Card>
      )}

      {cards.length === 0 ? (
        <EmptyState title="No drivers yet">Add drivers and assign them to trips. Their scorecards fill in as trips are delivered.</EmptyState>
      ) : one ? (
        <DriverDetail c={one} currency={currency} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile icon={CheckCircle2} title="Trips delivered" def={D.delivered} value={number(totals.delivered)} foot={`${active.length} of ${cards.length} drivers on trips`} />
            <Tile icon={Clock} title="Fleet on-time rate" def={D.onTime} value={totals.timed ? `${Math.round((totals.onTime / totals.timed) * 100)}%` : "—"} foot={totals.timed ? `${totals.timed} deliveries with an expected date` : "Add expected arrival dates to trips"} />
            <Tile icon={Radio} title="Distance delivered" def={D.km} value={`${number(totals.km)} km`} foot="Trips with a distance recorded" />
            <Tile icon={ShieldAlert} title="Incidents reported" def={D.incidents} value={number(totals.incidents)} foot={totals.accidents ? `${totals.accidents} accident${totals.accidents === 1 ? "" : "s"}` : "No accidents"} tone={totals.accidents ? "neg" : undefined} />
          </div>

          {notes.length > 0 && (
            <Card>
              <CardHeader title="What stands out" description="Written from the scorecards below." />
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {notes.map((n) => (
                  <li key={n.text} className="flex gap-2.5 text-sm text-fg-2">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.tone === "pos" ? "bg-pos" : n.tone === "neg" ? "bg-neg" : "bg-warn"}`} />
                    {n.text}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Table head={["Driver", "Delivered", "On time", "Fuel score", "Proof of delivery", "Road updates", "Incidents", "Licence"]} align={["left", "right", "left", "left", "left", "left", "right", "left"]}>
            {cards.map((c) => (
              <tr key={c.driver_id}>
                <Td>
                  <Link href={qs({ driver: c.driver_id })} className="font-medium text-fg hover:text-accent-fg">
                    {c.name}
                  </Link>
                  <div className="flex items-center gap-1 text-xs text-muted">
                    {c.usesApp ? (
                      <>
                        <Smartphone size={11} /> Uses the app
                      </>
                    ) : (
                      "Not on the app"
                    )}
                    {c.inTransit ? ` · ${c.inTransit} on the road` : ""}
                  </div>
                </Td>
                <Td className="num text-right">
                  {c.delivered}
                  {c.km ? <div className="text-xs text-muted">{number(c.km)} km</div> : null}
                </Td>
                <Td>
                  <Rating r={c.onTime} fmt={(v) => `${Math.round(v * 100)}%`} />
                </Td>
                <Td>
                  <Rating r={c.fuel} fmt={(v) => `${Math.round(v * 100)}`} />
                </Td>
                <Td>
                  <Rating r={c.proof} fmt={(v) => `${Math.round(v * 100)}%`} />
                </Td>
                <Td>
                  <Rating r={c.updates} fmt={(v) => `${Math.round(v * 100)}%`} />
                </Td>
                <Td className="num text-right">{c.incidents ? <span className={c.accidents ? "font-medium text-neg" : ""}>{c.incidents}</span> : <span className="text-muted">0</span>}</Td>
                <Td>
                  <Licence l={c.licence} />
                </Td>
              </tr>
            ))}
          </Table>

          <Method />
        </div>
      )}
    </>
  );
}

function DriverDetail({ c, currency }: { c: Scorecard; currency: string }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Big icon={Clock} title="On time" def={D.onTime} r={c.onTime} fmt={(v) => `${Math.round(v * 100)}%`} foot={c.avgLateDays != null ? `Late trips arrive ${c.avgLateDays.toFixed(1)} days late on average` : `${c.onTime.sample} deliveries with an expected date`} />
        <Big icon={Fuel} title="Fuel score" def={D.fuel} r={c.fuel} fmt={(v) => `${Math.round(v * 100)}`} foot={`${c.fuel.sample} fuel reading${c.fuel.sample === 1 ? "" : "s"} on their trips · 100 = usual`} />
        <Big icon={Camera} title="Proof of delivery" def={D.proof} r={c.proof} fmt={(v) => `${Math.round(v * 100)}%`} foot={`Signed-note photo on ${c.trips.filter((t) => t.photo).length} of ${c.delivered} deliveries`} />
        <Big icon={Radio} title="Road updates" def={D.updates} r={c.updates} fmt={(v) => `${Math.round(v * 100)}%`} foot={c.usesApp ? "Start, arrival, location or delivery updates" : "Not using the driver app yet"} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Fact label="Trips started" value={number(c.started)} />
        <Fact label="Trips delivered" value={`${c.delivered}${c.km ? ` · ${number(c.km)} km` : ""}`} />
        <Fact label="Revenue of their trips" value={money(c.revenue, currency)} />
        <Fact label="Incidents" value={c.incidents ? `${c.incidents}${c.accidents ? ` (${c.accidents} accident${c.accidents === 1 ? "" : "s"})` : ""}` : "None"} />
        <Fact label="Costs sent from the road" value={c.costsSent ? `${c.costsSent}${c.costsRejected ? `, ${c.costsRejected} rejected` : ""}` : "None"} />
        <Fact label="Breakdowns and tyres" value={number(c.breakdowns)} />
        <Fact label="Driving licence" value={<Licence l={c.licence} />} />
        <Fact label="Driver app" value={c.usesApp ? "Signed in" : "Not yet invited or signed up"} />
      </div>

      <section>
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-fg">Deliveries in this period</h2>
          <p className="text-xs text-muted">Newest first.</p>
        </div>
        {c.trips.length === 0 ? (
          <EmptyState title="No deliveries in this period">Pick a longer period to see more trips.</EmptyState>
        ) : (
          <Table head={["Trip", "Delivered", "Expected", "Arrival", "Signed-note photo"]}>
            {c.trips.map((t) => (
              <tr key={t.id}>
                <Td>
                  {t.reference && <span className="num mr-1.5 text-xs text-muted">{t.reference}</span>}
                  {t.route}
                </Td>
                <Td>{shortDate(t.delivered)}</Td>
                <Td className="text-fg-2">{shortDate(t.expected)}</Td>
                <Td>{t.lateDays == null ? <span className="text-muted">No expected date</span> : t.lateDays === 0 ? <Badge tone="pos">On time</Badge> : <Badge tone="neg">{t.lateDays} day{t.lateDays === 1 ? "" : "s"} late</Badge>}</Td>
                <Td>{t.photo ? <Badge tone="pos">Sent</Badge> : <span className="text-muted">None</span>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      <Method />
    </div>
  );
}

/* ───────────────────────────── Pieces ───────────────────────────── */

function Rating({ r, fmt }: { r: Rated; fmt: (v: number) => string }) {
  const g = GRADE_STYLE[r.grade];
  if (r.value == null) return <span className="text-xs text-muted">—</span>;
  return (
    <div className="min-w-24">
      <div className="flex items-center gap-2">
        <span className="num text-sm font-medium text-fg">{fmt(r.value)}</span>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${g.cls}`}>{g.label}</span>
      </div>
      <p className="mt-0.5 text-[11px] text-muted">
        from {r.sample}
        {r.sample < MIN_SAMPLE ? `, needs ${MIN_SAMPLE}` : ""}
      </p>
    </div>
  );
}

function Licence({ l }: { l: Scorecard["licence"] }) {
  if (l.state === "missing") return <span className="text-xs text-muted">No date</span>;
  if (l.state === "expired") return <Badge tone="neg">Expired {shortDate(l.expiry)}</Badge>;
  if (l.state === "soon") return <Badge tone="warn">Expires {shortDate(l.expiry)}</Badge>;
  return <span className="text-xs text-fg-2">Valid to {shortDate(l.expiry)}</span>;
}

function Tile({ icon: Icon, title, def, value, foot, tone }: { icon: typeof Clock; title: string; def: string; value: ReactNode; foot: ReactNode; tone?: "neg" }) {
  return (
    <Card className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        <span className={`grid size-6 place-items-center rounded-md ${tone ? "bg-neg-soft text-neg" : "bg-accent-soft text-accent-fg"}`}>
          <Icon size={13} />
        </span>
        {title} <Definition text={def} />
      </p>
      <p className={`display num text-[26px] leading-none font-semibold ${tone ? "text-neg" : "text-fg"}`}>{value}</p>
      <p className="text-xs text-muted">{foot}</p>
    </Card>
  );
}

function Big({ icon: Icon, title, def, r, fmt, foot }: { icon: typeof Clock; title: string; def: string; r: Rated; fmt: (v: number) => string; foot: string }) {
  const g = GRADE_STYLE[r.grade];
  return (
    <Card className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        <span className="grid size-6 place-items-center rounded-md bg-accent-soft text-accent-fg">
          <Icon size={13} />
        </span>
        {title} <Definition text={def} />
        <span className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium ${g.cls}`}>{g.label}</span>
      </p>
      <p className="display num text-[26px] leading-none font-semibold text-fg">{r.value != null ? fmt(r.value) : "—"}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full rounded-full ${g.bar}`} style={{ width: `${Math.min(100, Math.max(0, (r.value ?? 0) * 100))}%` }} />
      </div>
      <p className="text-xs text-muted">{foot}</p>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <div className="mt-1 text-sm font-medium text-fg">{value}</div>
    </div>
  );
}

function Method() {
  return (
    <Card>
      <CardHeader title="How the ratings work" description="Fair, simple rules you can check." />
      <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
        <Def t="On time">
          {D.onTime} {GRADE_RULES.onTime}
        </Def>
        <Def t="Fuel score">
          {D.fuel} {GRADE_RULES.fuel}
        </Def>
        <Def t="Proof of delivery">
          {D.proof} {GRADE_RULES.proof}
        </Def>
        <Def t="Road updates">
          {D.updates} {GRADE_RULES.updates}
        </Def>
        <Def t="Small numbers">{GRADE_RULES.sample}</Def>
        <Def t="What it can't see">Roads, weather, border queues and loading delays affect every driver. Read a low rating as a reason to talk, not as a verdict.</Def>
      </dl>
    </Card>
  );
}

function Def({ t, children }: { t: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-medium text-fg">{t}</dt>
      <dd className="mt-0.5 text-[13px] leading-relaxed text-muted">{children}</dd>
    </div>
  );
}
