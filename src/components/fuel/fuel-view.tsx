import Link from "next/link";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarDays, Check, Copy, Droplets, Fuel, Gauge, Receipt, ShieldAlert, TrendingDown, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, ButtonLink, Card, CardHeader, Definition, EmptyState, FilterTabs, PageHeader, Table, Td } from "@/components/ui";
import { money, monthLabel, number, shortDate } from "@/lib/format";
import { FUEL_DEFINITIONS, LOW_EFFICIENCY, MAX_GAP_KM, PRICE_ABOVE, fuelReport, type FuelRecord, type FuelWarning, type WarningKind } from "@/lib/fuel";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/period";


const KIND_ICON: Record<WarningKind, typeof Fuel> = {
  low_efficiency: TrendingDown,
  price: Receipt,
  big_fill: Droplets,
  close_fills: Copy,
  odometer_backwards: Gauge,
  missed_fill: AlertTriangle,
};

export function FuelView({ records, trucks, period, truckId, company, photo }: { records: FuelRecord[]; trucks: { id: string; plate_number: string }[]; period: Period; truckId: string | null; company: { currency: string }; photo: Map<string, string> }) {
  const scoped = truckId ? records.filter((r) => r.truck_id === truckId) : records;
  const report = fuelReport(scoped, trucks, { from: period.from, to: period.to, currency: company.currency });
  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const cur = company.currency;

  const shown = report.warnings.slice(0, 12);

  const qs = (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    const merged = { period: period.key, from: period.key === "custom" ? period.from : null, to: period.key === "custom" ? period.to : null, truck: truckId, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) s.set(k, v);
    return `/fuel?${s}`;
  };

  const noFuelAtAll = records.length === 0;
  const high = report.warnings.filter((w) => w.severity === "high").length;

  return (
    <>
      <PageHeader
        eyebrow="Fuel Intelligence"
        title={truckId ? `Fuel: ${plate.get(truckId) ?? "Truck"}` : "Where your fuel goes"}
        description="Kilometres per litre for every truck, worked out from the litres and odometer readings on each fill, with warnings when something looks wrong. Every warning shows the records behind it."
      >
        <ButtonLink href="/expenses?add=1" variant="secondary">
          Log fuel
        </ButtonLink>
      </PageHeader>

      <Controls period={period} truckId={truckId} trucks={trucks} qs={qs} />

      {noFuelAtAll ? (
        <EmptyState title="No fuel recorded yet" action={<ButtonLink href="/expenses?add=1">Log the first fill</ButtonLink>}>
          Fuel Intelligence starts working as soon as fills are recorded with litres and an odometer reading. Drivers can send them from the driver app with a receipt photo, or the office can log them under Fuel & Expenses.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {/* Headline figures */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile
              icon={Fuel}
              title="Fuel spend"
              def={FUEL_DEFINITIONS.spend}
              value={money(report.spend, cur)}
              foot={`${number(report.litres, 0)} L across ${report.fills} fill${report.fills === 1 ? "" : "s"}`}
            />
            <Tile
              icon={Gauge}
              title="Fleet km per litre"
              def={FUEL_DEFINITIONS.kmPerLitre}
              value={report.kmPerL != null ? number(report.kmPerL, 2) : "—"}
              foot={report.kmPerL != null ? `${number(100 / report.kmPerL, 1)} L per 100 km · ${number(report.km)} km checked` : "Needs two fills with odometer readings"}
            />
            <Tile
              icon={Truck}
              title="Fuel cost per km"
              def={FUEL_DEFINITIONS.costPerKm}
              value={report.costPerKm != null ? money(report.costPerKm, cur) : "—"}
              foot={report.pricePerL != null ? `Average ${money(report.pricePerL, cur)} per litre` : "Needs litres on each fill"}
            />
            <Tile
              icon={ShieldAlert}
              title="Possible extra fuel"
              def={FUEL_DEFINITIONS.possibleLoss}
              tone={report.extraLitres > 0 ? "neg" : undefined}
              value={report.extraLitres > 0 ? `${number(report.extraLitres, 0)} L` : "None found"}
              foot={report.extraLitres > 0 ? `About ${money(report.extraCost, cur)} · an estimate to check` : "No truck used much more than usual"}
            />
          </div>

          {/* Coverage */}
          {report.coverage != null && report.coverage < 1 && (
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium text-fg">
                  Data coverage: {Math.round(report.coverage * 100)}% <Definition text={FUEL_DEFINITIONS.coverage} />
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {report.fills - Math.round(report.coverage * report.fills)} of {report.fills} fuel records in this period are missing litres or an odometer reading, so that fuel can’t be checked. Ask drivers to enter both at every fill.
                </p>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2 sm:w-48">
                <div className="h-full rounded-full bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" style={{ width: `${report.coverage * 100}%` }} />
              </div>
            </Card>
          )}

          <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
            {/* Warnings */}
            <Card>
              <CardHeader
                title="Needs a look"
                description={
                  report.warnings.length
                    ? `${report.warnings.length} warning${report.warnings.length === 1 ? "" : "s"}${high ? `, ${high} high priority` : ""}. Each one shows the fills it is based on.`
                    : "Nothing unusual in this period."
                }
              />
              {report.warnings.length === 0 ? (
                <div className="flex items-center gap-3 rounded-lg bg-pos-soft px-4 py-3 text-sm text-pos">
                  <Check size={16} /> Every checked fill is within the truck’s usual range, and prices look normal.
                </div>
              ) : (
                <ul className="space-y-3">
                  {shown.map((w) => (
                    <WarningItem key={w.id} w={w} plate={w.truck_id ? (plate.get(w.truck_id) ?? "Truck") : "No truck"} currency={cur} photo={photo} truckHref={w.truck_id ? qs({ truck: w.truck_id }) : null} />
                  ))}
                  {report.warnings.length > shown.length && <li className="text-xs text-muted">and {report.warnings.length - shown.length} more lower-priority items. Pick a truck to see them all.</li>}
                </ul>
              )}
            </Card>

            {/* Trend */}
            <Card>
              <CardHeader title="Fleet km per litre by month" description="Higher is better. Months without odometer readings stay empty." />
              <MonthChart months={report.months} />
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
                <div>
                  <p className="text-muted">Usual price per litre</p>
                  <p className="num mt-0.5 text-sm font-semibold text-fg">{report.usualPrice != null ? money(report.usualPrice, cur) : "Needs 5 priced fills"}</p>
                </div>
                <div>
                  <p className="text-muted">Spend, last 6 months</p>
                  <p className="num mt-0.5 text-sm font-semibold text-fg">{money(report.months.reduce((s, m) => s + m.spend, 0), cur)}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Trucks */}
          {!truckId && (
            <section>
              <div className="mb-3 flex items-end justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-fg">Trucks</h2>
                  <p className="text-xs text-muted">Worst against its own usual figure first. Pick a truck to see every fill.</p>
                </div>
              </div>
              {report.trucks.length === 0 ? (
                <EmptyState title="No truck fuel in this period">Fuel records need a truck to be compared. Pick a longer period or link fills to trucks.</EmptyState>
              ) : (
                <Table head={["Truck", "km / L", "Against usual", "Litres", "Spend", "Cost / km", "Warnings", "Coverage"]} align={["left", "right", "right", "right", "right", "right", "right", "right"]}>
                  {report.trucks.map((t) => (
                    <tr key={t.truck_id}>
                      <Td>
                        <Link href={qs({ truck: t.truck_id })} className="font-medium text-fg hover:text-accent-fg">
                          {t.plate}
                        </Link>
                        <div className="text-xs text-muted">
                          {t.fills} fill{t.fills === 1 ? "" : "s"} · {number(t.km)} km checked
                        </div>
                      </Td>
                      <Td className="num text-right">
                        {t.kmPerL != null ? number(t.kmPerL, 2) : "—"}
                        {t.usual != null && <div className="text-xs text-muted">usual {number(t.usual, 2)}</div>}
                      </Td>
                      <Td className="text-right">
                        <VsUsual v={t.vsUsual} />
                      </Td>
                      <Td className="num text-right">{number(t.litres, 0)}</Td>
                      <Td className="num text-right">{money(t.spend, cur)}</Td>
                      <Td className="num text-right">{t.costPerKm != null ? money(t.costPerKm, cur) : "—"}</Td>
                      <Td className="text-right">{t.warnings ? <Badge tone="warn">{t.warnings}</Badge> : <span className="text-muted">0</span>}</Td>
                      <Td className="num text-right text-muted">{t.coverage != null ? `${Math.round(t.coverage * 100)}%` : "—"}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>
          )}

          {/* Fill-by-fill for one truck */}
          {truckId && (
            <section>
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-fg">Every checked fill</h2>
                <p className="text-xs text-muted">Kilometres since the previous fill ÷ litres at this fill, newest first.</p>
              </div>
              {report.readings.length === 0 ? (
                <EmptyState title="No checked fills in this period">This truck needs at least two fills with litres and odometer readings in a row.</EmptyState>
              ) : (
                <Table head={["Date", "Odometer", "Distance", "Litres", "km / L", "Against usual", "Station", "Trip / driver"]} align={["left", "right", "right", "right", "right", "right", "left", "left"]}>
                  {report.readings.map((r) => (
                    <tr key={r.fill.id}>
                      <Td>{shortDate(r.fill.date)}</Td>
                      <Td className="num text-right">{number(r.fill.odometer_km)} km</Td>
                      <Td className="num text-right">{number(r.km)} km</Td>
                      <Td className="num text-right">{number(r.litres, 1)}</Td>
                      <Td className="num text-right font-medium">{number(r.kmPerL, 2)}</Td>
                      <Td className="text-right">
                        <VsUsual v={r.usual ? r.kmPerL / r.usual - 1 : null} />
                      </Td>
                      <Td className="text-fg-2">{r.fill.vendor ?? "—"}</Td>
                      <Td className="text-fg-2">
                        {r.fill.trip_ref ?? r.fill.route ?? "—"}
                        {r.fill.driver && <div className="text-xs text-muted">{r.fill.driver}</div>}
                      </Td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>
          )}

          {/* Method */}
          <Card>
            <CardHeader title="How it’s calculated" description="So you can trust the numbers, and check them yourself." />
            <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
              <Def t="km per litre">{FUEL_DEFINITIONS.kmPerLitre}</Def>
              <Def t="Usual figure">{FUEL_DEFINITIONS.usual}</Def>
              <Def t="Low-fuel warning">
                A fill is flagged when its km per litre is more than {Math.round((1 - LOW_EFFICIENCY) * 100)}% below the truck’s usual figure. It assumes the tank is filled up each time; one partial fill can make a single reading look worse.
              </Def>
              <Def t="Price warning">A fill is flagged when its price per litre is more than {Math.round(PRICE_ABOVE * 100)}% above the company’s usual price.</Def>
              <Def t="Left out">
                Gaps over {number(MAX_GAP_KM)} km (a fill was probably not recorded), odometers that go backwards, and impossible readings, which are usually typing mistakes.
              </Def>
              <Def t="Possible extra fuel">{FUEL_DEFINITIONS.possibleLoss}</Def>
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}

/* ───────────────────────────── Pieces ───────────────────────────── */

function Controls({ period, truckId, trucks, qs }: { period: Period; truckId: string | null; trucks: { id: string; plate_number: string }[]; qs: (p: Record<string, string | null>) => string }) {
  return (
    <div className="-mt-2 mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <FilterTabs label="Reporting period" items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: qs({ period: p, from: null, to: null }), label: PERIOD_LABELS[p], active: period.key === p }))} />
      <form action="/fuel" className="flex flex-wrap items-center gap-2 text-[13px]">
        <input type="hidden" name="period" value="custom" />
        <CalendarDays size={14} className="text-muted" aria-hidden />
        <input type="date" name="from" defaultValue={period.from} aria-label="From" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
        <span className="text-muted">to</span>
        <input type="date" name="to" defaultValue={period.to} aria-label="To" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
        <select name="truck" defaultValue={truckId ?? ""} aria-label="Truck" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg">
          <option value="">All trucks</option>
          {trucks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.plate_number}
            </option>
          ))}
        </select>
        <button className="brand-gradient rounded-md px-3.5 py-1 font-medium text-white shadow-glow hover:brightness-110">Apply</button>
      </form>
    </div>
  );
}

function Tile({ icon: Icon, title, def, value, foot, tone }: { icon: typeof Fuel; title: string; def: string; value: ReactNode; foot: ReactNode; tone?: "neg" }) {
  return (
    <Card className="relative flex flex-col gap-3 overflow-hidden">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        <span className={`grid size-6 place-items-center rounded-md ${tone === "neg" ? "bg-neg-soft text-neg" : "bg-accent-soft text-accent-fg"}`}>
          <Icon size={13} />
        </span>
        {title} <Definition text={def} />
      </p>
      <p className={`display num text-[26px] leading-none font-semibold ${tone === "neg" ? "text-neg" : "text-fg"}`}>{value}</p>
      <p className="text-xs text-muted">{foot}</p>
    </Card>
  );
}

function VsUsual({ v }: { v: number | null }) {
  if (v == null) return <span className="text-xs text-muted">Not enough history</span>;
  const pct = Math.round(v * 100);
  if (Math.abs(pct) < 5) return <span className="text-xs text-muted">About usual</span>;
  const better = pct > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${better ? "text-pos" : v < LOW_EFFICIENCY - 1 ? "text-neg" : "text-warn"}`}>
      {better ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {Math.abs(pct)}% {better ? "better" : "worse"}
    </span>
  );
}

function WarningItem({ w, plate, currency, photo, truckHref }: { w: FuelWarning; plate: string; currency: string; photo: Map<string, string>; truckHref: string | null }) {
  const Icon = KIND_ICON[w.kind];
  const tone = w.severity === "high" ? "border-neg/40 bg-neg-soft/40" : w.severity === "medium" ? "border-warn/30 bg-warn-soft/30" : "border-line bg-surface-2/40";
  const iconTone = w.severity === "high" ? "bg-neg-soft text-neg" : w.severity === "medium" ? "bg-warn-soft text-warn" : "bg-surface-2 text-fg-2";
  return (
    <li className={`rounded-xl border p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${iconTone}`}>
          <Icon size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="font-medium text-fg">{w.title}</p>
            {w.severity === "high" && <Badge tone="neg">High priority</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {truckHref ? (
              <Link href={truckHref} className="font-medium text-fg-2 hover:text-accent-fg">
                {plate}
              </Link>
            ) : (
              plate
            )}{" "}
            · {shortDate(w.date)}
            {w.extraCost != null && w.extraCost > 0 && <> · about {money(w.extraCost, currency)} extra</>}
          </p>
          <p className="mt-2 text-sm text-fg-2">{w.reason}</p>
          <details className="group mt-2">
            <summary className="cursor-pointer text-xs font-medium text-accent-fg">Show the records</summary>
            <div className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-muted">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 text-right font-medium">Odometer</th>
                    <th className="px-3 py-2 text-right font-medium">Litres</th>
                    <th className="px-3 py-2 text-right font-medium">Amount</th>
                    <th className="px-3 py-2 font-medium">Station · trip · driver</th>
                    <th className="px-3 py-2 font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {w.records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-fg">{shortDate(r.date)}</td>
                      <td className="num px-3 py-2 text-right whitespace-nowrap">{r.odometer_km != null ? `${number(r.odometer_km)} km` : "—"}</td>
                      <td className="num px-3 py-2 text-right">{r.litres != null ? number(r.litres, 1) : "—"}</td>
                      <td className="num px-3 py-2 text-right whitespace-nowrap">{money(r.amount, r.currency ?? currency)}</td>
                      <td className="px-3 py-2 text-fg-2">{[r.vendor, r.trip_ref ?? r.route, r.driver].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="px-3 py-2">
                        {r.receipt_path && photo.get(r.receipt_path) ? (
                          <a href={photo.get(r.receipt_path)} target="_blank" rel="noreferrer" className="font-medium text-accent-fg hover:underline">
                            View photo
                          </a>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </div>
    </li>
  );
}

function MonthChart({ months }: { months: { month: string; kmPerL: number | null; litres: number }[] }) {
  const max = Math.max(1, ...months.map((m) => m.kmPerL ?? 0)) * 1.15;
  return (
    <div className="flex h-44 items-end gap-2" role="img" aria-label={`Fleet km per litre: ${months.map((m) => `${monthLabel(m.month)} ${m.kmPerL != null ? m.kmPerL.toFixed(2) : "no data"}`).join(", ")}`}>
      {months.map((m) => (
        <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="num text-[11px] font-medium text-fg-2">{m.kmPerL != null ? m.kmPerL.toFixed(2) : ""}</span>
          <div className="relative w-full max-w-10 flex-1">
            {m.kmPerL != null ? (
              <div className="absolute inset-x-0 bottom-0 rounded-t-md bg-gradient-to-t from-[#2f5bff] to-[#22d3ee]" style={{ height: `${(m.kmPerL / max) * 100}%` }} title={`${number(m.litres, 0)} L`} />
            ) : (
              <div className="absolute inset-x-0 bottom-0 h-1 rounded bg-line" />
            )}
          </div>
          <span className="text-[11px] text-muted">{monthLabel(m.month)}</span>
        </div>
      ))}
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
