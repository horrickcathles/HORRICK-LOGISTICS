import Link from "next/link";
import { AlertOctagon, Droplets, Gauge, Lock, Receipt, Thermometer, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { AddPanel, Badge, Card, CardHeader, Definition, EmptyState, Field, FilterTabs, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td } from "@/components/ui";
import { CARGO_DEFINITIONS as D, PRODUCTS, PRODUCT_LABELS, cargoNotes, type CargoSummary, type CheckState, type CTrip, type TripCheck } from "@/lib/cargo";
import { money, number, shortDate } from "@/lib/format";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/period";

const STATE: Record<CheckState, { label: string; tone: "neg" | "warn" | "pos" | "accent" | "neutral" }> = {
  over: { label: "Over allowance", tone: "neg" },
  within: { label: "Within allowance", tone: "pos" },
  gain: { label: "More delivered than loaded", tone: "warn" },
  awaiting_delivery: { label: "On the road", tone: "accent" },
  no_delivery_reading: { label: "No delivery reading", tone: "warn" },
  no_loading_reading: { label: "No loading reading", tone: "warn" },
};

const L = (v: number | null, d = 0) => (v == null ? "—" : `${number(v, d)} L`);
const P = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);

export function CargoView({
  s,
  period,
  allowance,
  rate,
  currency,
  focus,
  trips,
  plates,
  driverNames,
  photos,
  canRecord,
  canSettings,
  add,
  remove,
  saveSettings,
  error,
  message,
}: {
  s: CargoSummary;
  period: Period;
  allowance: number;
  rate: number | null;
  currency: string;
  focus: TripCheck | null;
  trips: CTrip[];
  plates: Map<string, string>;
  driverNames: Map<string, string>;
  photos: Map<string, string>;
  canRecord: boolean;
  canSettings: boolean;
  add: (fd: FormData) => Promise<void>;
  remove: (fd: FormData) => Promise<void>;
  saveSettings: (fd: FormData) => Promise<void>;
  error?: string;
  message?: string;
}) {
  const notes = cargoNotes(s, allowance);
  const tripLabel = (t: CTrip) => `${t.reference ?? ""} ${t.origin} → ${t.destination}${t.truck_id && plates.get(t.truck_id) ? ` · ${plates.get(t.truck_id)}` : ""}`.trim();

  return (
    <>
      <PageHeader
        eyebrow="Tanker checks"
        title="Litres loaded against litres delivered"
        description="For fuel and other liquid loads: every litre measured at the depot is matched with what the customer received, compartment by compartment, with temperature, seals and the notes behind each figure."
      />
      <Notice error={error} message={message} />

      <div className="-mt-2 mb-6">
        <FilterTabs label="Reporting period" items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: `/cargo?period=${p}`, label: PERIOD_LABELS[p], active: period.key === p }))} />
      </div>

      {focus && (
        <div className="mb-6">
          <TripDetail c={focus} currency={currency} photos={photos} driver={focus.trip.driver_id ? driverNames.get(focus.trip.driver_id) : undefined} plate={focus.trip.truck_id ? plates.get(focus.trip.truck_id) : undefined} canRecord={canRecord} remove={remove} />
        </div>
      )}

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile icon={Droplets} title="Litres loaded" def={D.loaded} value={L(s.loaded)} foot={`${s.compared} load${s.compared === 1 ? "" : "s"} with both readings`} />
          <Tile icon={Gauge} title="Net shortage" def={D.shortage} value={L(s.shortage)} foot={s.pct != null ? `${P(s.pct)} of what was loaded · allowance ${P(allowance)}` : "No compared loads yet"} tone={s.pct != null && s.pct > allowance ? "neg" : undefined} />
          <Tile icon={AlertOctagon} title="Loads over allowance" def={D.excess} value={number(s.overCount)} foot={s.excess ? `${L(s.excess)} beyond the allowance` : "None"} tone={s.overCount ? "neg" : undefined} />
          <Tile icon={Receipt} title="Possible charges" def={D.charge} value={rate ? money(s.charge, currency) : "—"} foot={rate ? `At ${money(rate, currency)} per litre beyond allowance` : "Set a shortage price below"} />
        </div>

        {notes.length > 0 && (
          <Card>
            <CardHeader title="What stands out" description="Patterns across the loads below." />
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

        {canRecord && (
          <AddPanel title="Record litres for a load" open={s.trips === 0}>
            <form action={add}>
              <FormGrid>
                <Field label="Trip" wide>
                  <Select name="trip_id" placeholder="Choose a trip" options={trips.map((t) => ({ value: t.id, label: tripLabel(t) }))} />
                </Field>
                <Field label="Stage">
                  <Select name="stage" options={[{ value: "loaded", label: "Loaded at the depot" }, { value: "delivered", label: "Delivered to the customer" }]} />
                </Field>
                <Field label="Product">
                  <Select name="product" options={PRODUCTS.map((p) => ({ value: p, label: PRODUCT_LABELS[p] }))} />
                </Field>
                <Field label="Litres" hint="As measured or printed on the note.">
                  <Input name="litres" type="number" min={1} step="any" required />
                </Field>
                <Field label="Compartment" hint="Optional. One reading per compartment.">
                  <Input name="compartment" placeholder="e.g. 1" />
                </Field>
                <Field label="Temperature °C" hint="Optional. Lets the check correct for heat.">
                  <Input name="temperature_c" type="number" step="0.1" />
                </Field>
                <Field label="Litres at 15 °C" hint="Optional. If the note prints it, it's the best figure.">
                  <Input name="litres_15c" type="number" min={1} step="any" />
                </Field>
                <Field label="Note number">
                  <Input name="document_no" placeholder="Loading or delivery note" />
                </Field>
                <Field label="Seal numbers">
                  <Input name="seals" placeholder="e.g. 004512, 004513" />
                </Field>
                <Field label="Seals intact?">
                  <Select name="seals_intact" placeholder="Not checked" options={[{ value: "yes", label: "Yes, intact" }, { value: "no", label: "No, broken or missing" }]} />
                </Field>
              </FormGrid>
              <div className="mt-4">
                <SubmitButton>Save reading</SubmitButton>
              </div>
            </form>
          </AddPanel>
        )}

        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-fg">Loads in this period</h2>
            <p className="text-xs text-muted">Over the allowance first. Pick a load to see every reading, note and photo.</p>
          </div>
          {s.checks.length === 0 ? (
            <EmptyState title="No tanker readings yet">Drivers record litres loaded and delivered from the driver app (the Tanker button), or the office records them here from the loading and delivery notes.</EmptyState>
          ) : (
            <Table head={["Load", "Loaded", "Delivered", "Shortage", "Beyond allowance", "Result"]} align={["left", "right", "right", "right", "right", "left"]}>
              {s.checks.map((c) => (
                <tr key={c.trip.id}>
                  <Td>
                    <Link href={`/cargo?period=${period.key}&trip=${c.trip.id}`} className="font-medium text-fg hover:text-accent-fg">
                      {c.trip.reference ?? `${c.trip.origin} → ${c.trip.destination}`}
                    </Link>
                    <div className="text-xs text-muted">
                      {c.trip.origin} → {c.trip.destination}
                      {c.product ? ` · ${PRODUCT_LABELS[c.product]}` : ""}
                      {c.trip.driver_id && driverNames.get(c.trip.driver_id) ? ` · ${driverNames.get(c.trip.driver_id)}` : ""}
                    </div>
                  </Td>
                  <Td className="num text-right">
                    {L(c.basis === "15c" ? c.loaded15 : c.loaded)}
                    {c.basis === "15c" && <div className="text-[11px] text-muted">at 15 °C</div>}
                  </Td>
                  <Td className="num text-right">{c.measurements.some((m) => m.stage === "delivered") ? L(c.basis === "15c" ? c.delivered15 : c.delivered) : "—"}</Td>
                  <Td className="num text-right">
                    {c.pct != null ? (
                      <>
                        {L(c.shortage)}
                        <div className="text-[11px] text-muted">{P(c.pct)}</div>
                      </>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className={`num text-right ${c.excess > 0 ? "font-medium text-neg" : "text-muted"}`}>
                    {c.excess > 0 ? L(c.excess) : "—"}
                    {c.charge ? <div className="text-[11px]">{money(c.charge, currency)}</div> : null}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={STATE[c.state].tone}>{STATE[c.state].label}</Badge>
                      {c.sealsBroken && <Badge tone="neg">Seals broken</Badge>}
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        {(s.byDriver.length > 1 || s.byTruck.length > 1) && (
          <div className="grid gap-6 xl:grid-cols-2 [&>*]:min-w-0">
            <GroupTable title="By driver" rows={s.byDriver} />
            <GroupTable title="By truck" rows={s.byTruck} />
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
          <Card>
            <CardHeader title="How the check works" description="So the numbers can be trusted, and argued with." />
            <dl className="space-y-3 text-sm">
              <Def t="Which litres are compared">{D.basis}</Def>
              <Def t="Allowance">{D.allowance}</Def>
              <Def t="Beyond allowance">{D.excess}</Def>
              <Def t="Alerts">A delivery short beyond the allowance, or seals reported broken, alerts operations straight away. A shortage is a reason to check the notes, meters, seals and route, not proof of theft.</Def>
            </dl>
          </Card>
          <Card>
            <CardHeader title="Settings" description="What your contracts allow." />
            {canSettings ? (
              <form action={saveSettings} className="space-y-4">
                <Field label="Transit-loss allowance (%)" hint="Many fuel contracts allow between 0.2% and 0.5%. Use what yours say.">
                  <Input name="allowance_pct" type="number" min={0} max={9.99} step="0.01" defaultValue={(allowance * 100).toFixed(2)} />
                </Field>
                <Field label={`Shortage price per litre (${currency})`} hint="What a customer deducts per litre short. Leave empty if none.">
                  <Input name="shortage_rate" type="number" min={0} step="any" defaultValue={rate ?? ""} />
                </Field>
                <SubmitButton>Save settings</SubmitButton>
              </form>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Lock size={14} /> Allowance {P(allowance)}
                {rate ? ` · ${money(rate, currency)} per litre` : ""}. Owners and admins can change these.
              </p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function TripDetail({ c, currency, photos, driver, plate, canRecord, remove }: { c: TripCheck; currency: string; photos: Map<string, string>; driver?: string; plate?: string; canRecord: boolean; remove: (fd: FormData) => Promise<void> }) {
  const st = STATE[c.state];
  return (
    <Card className={c.state === "over" || c.sealsBroken ? "border-neg/40" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">{c.trip.reference}</p>
          <h2 className="text-lg font-semibold text-fg">
            {c.trip.origin} → {c.trip.destination}
          </h2>
          <p className="text-xs text-muted">
            {[c.product ? PRODUCT_LABELS[c.product] : null, plate, driver, c.trip.end_date ? `delivered ${shortDate(c.trip.end_date)}` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex gap-1.5">
          <Badge tone={st.tone}>{st.label}</Badge>
          {c.sealsBroken && <Badge tone="neg">Seals broken</Badge>}
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <Fact label="Loaded" value={L(c.loaded)} sub={c.loaded15 != null ? `${L(c.loaded15)} at 15 °C` : undefined} />
        <Fact label="Delivered" value={L(c.delivered)} sub={c.delivered15 != null ? `${L(c.delivered15)} at 15 °C` : undefined} />
        <Fact label={`Shortage${c.basis === "15c" ? " at 15 °C" : ""}`} value={c.pct != null ? `${L(c.shortage)} (${P(c.pct)})` : "—"} sub={`Allowance ${L(c.allowed)}`} tone={c.state === "over" ? "neg" : undefined} />
        <Fact label="Beyond allowance" value={c.excess ? L(c.excess) : "None"} sub={c.charge ? `≈ ${money(c.charge, currency)}` : undefined} tone={c.excess ? "neg" : undefined} />
      </div>

      {c.temperatureEffect != null && Math.abs(c.temperatureEffect) >= 1 && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg-2">
          <Thermometer size={15} className="mt-0.5 shrink-0 text-accent-fg" />
          {number(Math.abs(c.temperatureEffect))} L of the plain difference is explained by temperature, so it isn&apos;t counted as a loss.
        </p>
      )}

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-[11px] text-muted uppercase">
            <tr className="border-b border-line">
              <th className="px-2 py-2 font-medium">Stage</th>
              <th className="px-2 py-2 font-medium">Comp.</th>
              <th className="px-2 py-2 text-right font-medium">Litres</th>
              <th className="px-2 py-2 text-right font-medium">°C</th>
              <th className="px-2 py-2 text-right font-medium">At 15 °C</th>
              <th className="px-2 py-2 font-medium">Note · seals</th>
              <th className="px-2 py-2 font-medium">By</th>
              <th className="px-2 py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {c.measurements.map((m) => (
              <tr key={m.id}>
                <td className="px-2 py-2 text-fg">{m.stage === "loaded" ? "Loaded" : "Delivered"}</td>
                <td className="px-2 py-2 text-fg-2">{m.compartment ?? "—"}</td>
                <td className="num px-2 py-2 text-right">{number(m.litres, 1)}</td>
                <td className="num px-2 py-2 text-right text-fg-2">{m.temperature_c ?? "—"}</td>
                <td className="num px-2 py-2 text-right text-fg-2">{m.litres_15c != null ? number(m.litres_15c, 1) : "—"}</td>
                <td className="px-2 py-2 text-fg-2">
                  {[m.document_no, m.seals].filter(Boolean).join(" · ") || "—"}
                  {m.seals_intact === false && <span className="ml-1 font-medium text-neg">seals broken</span>}
                  {m.seals_intact === true && <span className="ml-1 text-pos">seals intact</span>}
                </td>
                <td className="px-2 py-2 text-xs text-muted">
                  {m.source === "driver" ? "Driver" : "Office"} · {shortDate(m.recorded_at.slice(0, 10))}
                  {m.photo_path && photos.get(m.photo_path) && (
                    <a href={photos.get(m.photo_path)} target="_blank" rel="noreferrer" className="ml-2 font-medium text-accent-fg hover:underline">
                      Photo
                    </a>
                  )}
                </td>
                <td className="px-2 py-2 text-right">{canRecord && <ConfirmButton action={remove} id={m.id} fields={{ trip_id: c.trip.id }} icon="void" label="Void reading" confirm="Void this reading? It stays on record but stops counting." />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function GroupTable({ title, rows }: { title: string; rows: CargoSummary["byDriver"] }) {
  return (
    <section className="min-w-0">
      <h2 className="mb-3 text-sm font-semibold text-fg">{title}</h2>
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-surface-2/60 text-[11px] tracking-wide text-muted uppercase">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium" />
              <th className="px-3 py-2.5 text-right font-medium">Loads</th>
              <th className="px-3 py-2.5 text-right font-medium">Shortage</th>
              <th className="px-4 py-2.5 text-right font-medium">Over</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((g) => (
              <tr key={g.id}>
                <td className="px-4 py-2.5 font-medium text-fg">{g.name}</td>
                <td className="num px-3 py-2.5 text-right">{g.trips}</td>
                <td className="num px-3 py-2.5 text-right text-fg-2">
                  {g.pct != null ? (
                    <>
                      {P(g.pct)}
                      <div className="text-[11px] text-muted">{L(g.shortage)}</div>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-2.5 text-right">{g.over ? <Badge tone={g.over >= 2 ? "neg" : "warn"}>{g.over}</Badge> : <span className="text-muted">0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Tile({ icon: Icon, title, def, value, foot, tone }: { icon: typeof Truck; title: string; def: string; value: ReactNode; foot: ReactNode; tone?: "neg" }) {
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

function Fact({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: "neg" }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/40 px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`num mt-1 text-base font-semibold ${tone ? "text-neg" : "text-fg"}`}>{value}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </div>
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

