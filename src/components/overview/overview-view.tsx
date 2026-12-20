import { ArrowDownRight, ArrowUpRight, CalendarDays, Lock, Truck as TruckIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AiSetupCard } from "@/components/ask-bar";
import { TrendChart } from "@/components/charts/trend-chart";
import { Badge, ButtonLink, Card, CardHeader, Definition, EmptyState, FilterTabs, PageHeader, StatusPill } from "@/components/ui";
import { compact, label, money, number, percent, relativeTime, shortDate } from "@/lib/format";
import { change, DEFINITIONS } from "@/lib/metrics";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/period";
import type { Dict } from "@/lib/i18n";
import type { OverviewData } from "@/lib/queries/overview";

type Props = {
  data: OverviewData;
  period: Period;
  currency: string;
  company: string;
  firstName: string;
  truck: string | null;
  today: string;
  t: Dict;
  /** Shown right under the greeting (the daily briefing). */
  top?: ReactNode;
  lang?: string;
};

/* ───────────────────────────── Building blocks ───────────────────────────── */

function Delta({ now, before, invert = false, periodKey }: { now: number; before: number; invert?: boolean; periodKey: string }) {
  const c = change(now, before);
  const vs = periodKey === "year" ? "last year" : periodKey === "quarter" ? "last quarter" : periodKey === "week" ? "last week" : periodKey === "today" ? "yesterday" : periodKey.includes("month") ? "previous month" : "previous period";
  if (c === null) return <span className="text-muted">No data for {vs}</span>;
  const good = invert ? c <= 0 : c >= 0;
  const Icon = c >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-flex items-center font-medium ${good ? "text-pos" : "text-neg"}`}>
        <Icon size={13} strokeWidth={2.25} />
        {Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}%
      </span>
      <span className="text-muted">vs {vs}</span>
    </span>
  );
}

function HeroKpi({
  title,
  def,
  value,
  foot,
  tone,
  badge,
  spotlight,
}: {
  title: string;
  def: string;
  value: string;
  foot: ReactNode;
  tone?: "pos" | "neg";
  badge?: ReactNode;
  spotlight?: boolean;
}) {
  return (
    // The spotlight card always uses the dark token set, so its colours stay legible on the glow in either theme.
    <Card className={`relative flex flex-col justify-between gap-3 overflow-hidden ${spotlight ? "spotlight dark" : ""}`}>
      {spotlight && <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#22d3ee]/70 to-transparent" aria-hidden />}
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        {title} <Definition text={def} />
        {badge && <span className="ml-auto">{badge}</span>}
      </p>
      <p className={`display num text-[26px] leading-none font-semibold ${tone === "neg" ? "text-neg" : "text-fg"}`}>{value}</p>
      <div className="text-xs">{foot}</div>
    </Card>
  );
}

function Stat({ title, value, sub, def, locked, note }: { title: string; value?: ReactNode; sub?: ReactNode; def?: string; locked?: string; note?: string }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <p className="flex items-center gap-1 truncate text-xs text-muted">
        {title} {def && <Definition text={def} />}
      </p>
      {locked ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted" title={note ?? locked}>
          <Lock size={12} /> <span className="truncate">{locked}</span>
        </p>
      ) : (
        <>
          <p className="display num mt-1 text-lg font-semibold text-fg">{value}</p>
          {sub && <p className="truncate text-[11px] text-muted">{sub}</p>}
        </>
      )}
    </div>
  );
}

function money0(v: number, currency: string) {
  return money(v, currency);
}

/* ───────────────────────────── Controls ───────────────────────────── */

function Controls({ period, truck, trucks }: { period: Period; truck: string | null; trucks: { id: string; plate: string }[] }) {
  const qs = (p: string) => `/dashboard?period=${p}${truck ? `&truck=${truck}` : ""}`;
  return (
    <div className="-mt-2 mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <FilterTabs
        label="Reporting period"
        items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: qs(p), label: PERIOD_LABELS[p], active: period.key === p }))}
      />
      <form action="/dashboard" className="flex flex-wrap items-center gap-2 text-[13px]">
        <input type="hidden" name="period" value="custom" />
        <CalendarDays size={14} className="text-muted" aria-hidden />
        <input
          type="date"
          name="from"
          defaultValue={period.from}
          aria-label="From"
          className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg"
        />
        <span className="text-muted">to</span>
        <input type="date" name="to" defaultValue={period.to} aria-label="To" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
        <select name="truck" defaultValue={truck ?? ""} aria-label="Truck" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg">
          <option value="">All trucks</option>
          {trucks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.plate}
            </option>
          ))}
        </select>
        <button className="brand-gradient rounded-md px-3.5 py-1 font-medium text-white shadow-glow hover:brightness-110">Apply</button>
      </form>
    </div>
  );
}

/* ───────────────────────────── The page ───────────────────────────── */

export function OverviewView({ data, period, currency, company, firstName, truck, today, t, top, lang }: Props) {
  const tx = t.overview;
  const o = data.overview;
  const c = o.current;
  const p = o.previous;
  const truckPlate = truck ? data.trucks.find((t) => t.id === truck)?.plate : null;

  const fleetSegments = [
    { label: "On trip", value: o.fleet.onTrip, cls: "bg-accent" },
    { label: "Available", value: o.fleet.available, cls: "bg-pos" },
    { label: "Maintenance", value: o.fleet.maintenance, cls: "bg-warn" },
    { label: "Inactive", value: o.fleet.inactive, cls: "bg-line-strong" },
  ];

  // Up to 7 trucks: show them all, ranked. More: the top 4 and the bottom 3.
  const split = o.truckProfit.length > 7;
  const best = split ? o.truckProfit.slice(0, 4) : o.truckProfit;
  const worst = split ? o.truckProfit.slice(-3) : [];
  const maxAbsTruck = Math.max(1, ...o.truckProfit.map((t) => Math.abs(t.profit)));
  const maxCat = Math.max(1, ...o.expenseBreakdown.map((e) => e.amount));

  return (
    <>
      <PageHeader
        eyebrow={`${company} · ${period.label}${truckPlate ? ` · ${truckPlate}` : ""}`}
        title={
          <>
            {t.greeting}, <span className="brand-text">{firstName}</span>
          </>
        }
        description={tx.intro}
      />
      {data.trucks.length === 0 && <AiSetupCard lang={lang ?? "en"} />}
      {top}
      <Controls period={period} truck={truck} trucks={data.trucks} />

      {!data.hasAnyData && (
        <Card className="mb-6">
          <CardHeader title="Get your fleet set up" description="Three steps and this dashboard starts filling in." />
          <ol className="grid gap-3 text-sm sm:grid-cols-3">
            {[
              { href: "/trucks?add=1", title: "Add your trucks", text: "Plate number, make and capacity." },
              { href: "/drivers?add=1", title: "Add your drivers", text: "Phone and licence expiry, for reminders." },
              { href: "/trips?add=1", title: "Record a trip", text: "Then log fuel against it to see its profit." },
            ].map((s, i) => (
              <li key={s.href}>
                <Link href={s.href} className="flex h-full gap-3 rounded-lg border border-line p-4 transition-colors hover:border-accent hover:bg-accent-soft/40">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-accent text-xs font-semibold text-white">{i + 1}</span>
                  <span>
                    <span className="block font-medium text-fg">{s.title}</span>
                    <span className="text-muted">{s.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* Money */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <HeroKpi
          title={tx.revenue}
          def={DEFINITIONS.revenue}
          value={money0(c.revenue, currency)}
          foot={<Delta now={c.revenue} before={p.revenue} periodKey={period.key} />}
        />
        <HeroKpi
          title={tx.expenses}
          def={DEFINITIONS.expenses}
          value={money0(c.expenses, currency)}
          foot={<Delta now={c.expenses} before={p.expenses} invert periodKey={period.key} />}
        />
        <HeroKpi
          title={tx.profit}
          spotlight
          def={DEFINITIONS.profit}
          value={money0(c.profit, currency)}
          tone={c.profit < 0 ? "neg" : undefined}
          badge={<Badge tone={c.margin === null ? "neutral" : c.margin < 0 ? "neg" : "pos"}>{percent(c.margin)} margin</Badge>}
          foot={<Delta now={c.profit} before={p.profit} periodKey={period.key} />}
        />
        <HeroKpi
          title={tx.fuel}
          def={DEFINITIONS.fuel}
          value={money0(c.fuel, currency)}
          foot={
            <span className="text-muted">
              {c.expenses > 0 ? `${percent(c.fuel / c.expenses)} of expenses` : "No expenses yet"}
            </span>
          }
        />
      </div>

      {/* Trend + fleet */}
      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title={tx.trend} description="Last six months, ending with the selected period. Hover a month for its profit." />
          <TrendChart data={o.trend} currency={currency} />
        </Card>

        <Card>
          <CardHeader title={tx.fleetNow} description="Live status from your records, not GPS." action={<ButtonLink href="/trucks" variant="ghost">View fleet</ButtonLink>} />
          <div className="flex items-baseline gap-2">
            <span className="display num text-4xl font-semibold text-fg">{o.fleet.total}</span>
            <span className="text-sm text-muted">trucks</span>
          </div>
          {o.fleet.total > 0 && (
            <div className="mt-4 flex h-2.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
              {fleetSegments.filter((s) => s.value > 0).map((s) => (
                <div key={s.label} className={s.cls} style={{ flexGrow: s.value }} />
              ))}
            </div>
          )}
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {fleetSegments.map((s) => (
              <div key={s.label} className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-fg-2">
                  <span className={`size-2 rounded-full ${s.cls}`} />
                  {s.label}
                </dt>
                <dd className="num font-medium text-fg">{s.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              Fleet utilisation, {period.label} <Definition text={DEFINITIONS.utilisation} />
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="display num text-xl font-semibold text-fg">{percent(o.utilisation.pct)}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (o.utilisation.pct ?? 0) * 100)}%` }} />
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              {number(o.utilisation.busyDays)} of {number(o.utilisation.availableDays)} truck-days on trips
            </p>
          </div>
        </Card>
      </div>

      {/* Operations strip */}
      <Card padded={false} className="mt-3">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line lg:grid-cols-5 [&>*]:bg-surface">
          <Stat title="Trips on the road" value={o.tripCounts.inTransit} sub={`${o.tripCounts.planned} upcoming`} />
          <Stat title="Trips started" value={o.tripCounts.started} sub={o.tripCounts.cancelled ? `${o.tripCounts.cancelled} cancelled` : "In the period"} />
          <Stat title="Trips delivered" value={o.tripCounts.completed} def={DEFINITIONS.completed} sub="In the period" />
          <Stat
            title="Avg trip duration"
            value={o.avgTripDays === null ? "—" : `${number(o.avgTripDays, 1)} days`}
            def={DEFINITIONS.avgTripDays}
            sub={o.avgTripSample ? `From ${o.avgTripSample} delivered trips` : "No delivered trips yet"}
          />
          <Stat
            title="Revenue per km"
            value={o.perKm.revenuePerKm === null ? "—" : money(o.perKm.revenuePerKm, currency)}
            def={DEFINITIONS.revenuePerKm}
            sub={`${o.perKm.tripsWithDistance} of ${o.perKm.tripsTotal} trips have a distance`}
          />
          <Stat
            title="Cost per km"
            value={o.perKm.costPerKm === null ? "—" : money(o.perKm.costPerKm, currency)}
            def={DEFINITIONS.costPerKm}
            sub={o.perKm.km ? `${number(o.perKm.km)} km recorded` : "Add distances to trips"}
          />
          <Stat
            title="Profit per km"
            value={o.perKm.profitPerKm === null ? "—" : money(o.perKm.profitPerKm, currency)}
            sub="Revenue per km − cost per km"
          />
          <Stat
            title="On-time delivery"
            def={DEFINITIONS.onTime}
            value={percent(o.onTime.pct)}
            sub={o.onTime.sample ? `${o.onTime.sample} trips with an expected arrival` : "Add expected arrival dates to trips"}
          />
          <Stat title="Delayed trips" def={DEFINITIONS.delayed} value={<span className={o.tripCounts.delayed ? "text-neg" : ""}>{o.tripCounts.delayed}</span>} sub="Right now" />
          <Stat
            title="Outstanding payments"
            def={DEFINITIONS.outstanding}
            value={money(data.receivables.outstanding, currency)}
            sub={
              data.receivables.overdueCount ? (
                <span className="text-neg">{money(data.receivables.overdue, currency)} overdue</span>
              ) : (
                `${data.receivables.openCount} open invoice${data.receivables.openCount === 1 ? "" : "s"}`
              )
            }
          />
        </div>
      </Card>

      {/* Trucks + expenses */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title={tx.byTruck} description={<>{split ? "Top and bottom performers" : "Ranked by operating profit"}, {period.label} <Definition text={DEFINITIONS.truckProfit} /></>} />
          {o.truckProfit.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No trips or truck expenses in this period.</p>
          ) : (
            <>
              <TruckBars rows={best} max={maxAbsTruck} currency={currency} />
              {worst.length > 0 && (
                <>
                  <p className="mt-4 mb-2.5 border-t border-line pt-4 text-xs font-medium text-muted">Lowest performers</p>
                  <TruckBars rows={worst} max={maxAbsTruck} currency={currency} />
                </>
              )}
            </>
          )}
        </Card>

        <Card>
          <CardHeader title={tx.moneyWent} description={`${money(c.expenses, currency)} of operating expenses, ${period.label}`} />
          {o.expenseBreakdown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No expenses in this period.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {o.expenseBreakdown.map((e) => (
                <li key={e.category}>
                  <div className="mb-1 flex justify-between gap-3">
                    <span className="text-fg-2">{label(e.category)}</span>
                    <span className="num text-fg">
                      {money(e.amount, currency)} <span className="ml-1 text-xs text-muted">{percent(e.amount / c.expenses)}</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2">
                    <div className="h-2 rounded-full bg-series-1" style={{ width: `${(e.amount / maxCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Routes + side column */}
      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-[1fr_380px]">
        <Card padded={false}>
          <div className="p-5 pb-0">
            <CardHeader title={tx.routes} description={<>Trips started this period <Definition text={DEFINITIONS.routeProfit} /></>} />
          </div>
          {o.routes.length === 0 ? (
            <p className="px-5 pt-4 pb-10 text-center text-sm text-muted">No trips in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="border-y border-line bg-surface-2/60 text-left text-[11px] tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-5 py-2 font-medium">Route</th>
                    <th className="px-3 py-2 text-right font-medium">Trips</th>
                    <th className="px-3 py-2 text-right font-medium">Revenue</th>
                    <th className="px-3 py-2 text-right font-medium">Costs</th>
                    <th className="px-5 py-2 text-right font-medium">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {o.routes.slice(0, 8).map((r) => (
                    <tr key={`${r.origin}-${r.destination}`} className="hover:bg-surface-2/50">
                      <td className="px-5 py-2.5 text-fg">
                        {r.origin} <span className="text-muted">→</span> {r.destination}
                      </td>
                      <td className="px-3 py-2.5 text-right text-fg-2">{r.trips}</td>
                      <td className="px-3 py-2.5 text-right text-fg-2">{compact(r.revenue)}</td>
                      <td className="px-3 py-2.5 text-right text-fg-2">{compact(r.costs)}</td>
                      <td className={`px-5 py-2.5 text-right font-medium ${r.profit < 0 ? "text-neg" : "text-fg"}`}>{compact(r.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="px-5 py-3 text-[11px] text-muted">Amounts in {currency}. Costs only include expenses linked to a trip.</p>
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-3">
          <Card>
            <CardHeader title={tx.onRoad} description={`${data.onRoad.length} trip${data.onRoad.length === 1 ? "" : "s"} in transit`} />
            {data.onRoad.length === 0 ? (
              <p className="text-sm text-muted">
                Nothing in transit. Set a trip to <span className="font-medium text-fg-2">In transit</span> on{" "}
                <Link className="text-accent-fg underline-offset-2 hover:underline" href="/trips">
                  Trips
                </Link>
                .
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.onRoad.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 text-sm">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-fg">
                      <TruckIcon size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-fg">
                        {t.origin} → {t.destination}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {t.plate ?? "No truck"} · left {shortDate(t.start_date)}
                        {t.late && <span className="ml-1.5 font-medium text-neg">· Delayed</span>}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title={tx.attention} />
            {data.licences.length === 0 && o.fleet.maintenance === 0 && data.reminders.length === 0 && data.receivables.overdueCount === 0 ? (
              <p className="text-sm text-muted">Nothing due in the next 30 days. Licences, insurance, inspections and services are all in date.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.receivables.overdueCount > 0 && (
                  <li className="flex items-center justify-between gap-3">
                    <Link href="/invoices?state=overdue" className="truncate text-fg hover:text-accent-fg">
                      Overdue invoices
                    </Link>
                    <Badge tone="neg">
                      {data.receivables.overdueCount} · {compact(data.receivables.overdue)}
                    </Badge>
                  </li>
                )}
                {data.reminders.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3">
                    <span className="truncate text-fg">{r.label}</span>
                    <Badge tone={r.overdue ? "neg" : "warn"}>
                      {r.detail} {r.date ? shortDate(r.date) : ""}
                    </Badge>
                  </li>
                ))}
                {data.licences.map((d) => {
                  const expired = d.license_expiry! < today;
                  return (
                    <li key={d.id} className="flex items-center justify-between gap-3">
                      <span className="truncate text-fg">{d.full_name}</span>
                      <Badge tone={expired ? "neg" : "warn"}>
                        Licence {expired ? "expired" : "expires"} {shortDate(d.license_expiry)}
                      </Badge>
                    </li>
                  );
                })}
                {o.fleet.maintenance > 0 && (
                  <li className="flex items-center justify-between gap-3">
                    <span className="text-fg">Trucks in maintenance</span>
                    <Badge tone="warn">{o.fleet.maintenance}</Badge>
                  </li>
                )}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title={tx.activity} />
            {data.activity.length === 0 ? (
              <p className="text-sm text-muted">Trips and expenses you record will appear here.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-fg">{a.title}</span>
                      <span className="text-xs text-muted">
                        {a.kind === "trip" ? "Trip added" : "Expense logged"} · {relativeTime(a.at)}
                      </span>
                    </span>
                    {a.kind === "trip" ? (
                      <StatusPill status={a.status} />
                    ) : (
                      <span className="num shrink-0 text-xs text-fg-2">{compact(a.amount)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function TruckBars({ rows, max, currency }: { rows: { id: string; plate: string; profit: number; trips: number }[]; max: number; currency: string }) {
  return (
    <ul className="space-y-2.5 text-sm">
      {rows.map((t) => (
        <li key={t.id} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 sm:grid-cols-[6.5rem_1fr_8.5rem]">
          <span className="truncate font-medium text-fg" title={`${t.trips} trips`}>
            {t.plate}
          </span>
          <span className="h-2 rounded-full bg-surface-2">
            <span className={`block h-2 rounded-full ${t.profit < 0 ? "bg-neg" : "bg-series-1"}`} style={{ width: `${(Math.abs(t.profit) / max) * 100}%` }} />
          </span>
          <span className={`num text-right whitespace-nowrap ${t.profit < 0 ? "text-neg" : "text-fg"}`}>{money(t.profit, currency)}</span>
        </li>
      ))}
    </ul>
  );
}

export function OverviewEmpty() {
  return <EmptyState title="Could not load the overview">Try again in a moment.</EmptyState>;
}
