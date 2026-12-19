import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, CalendarDays, Download, FileWarning, Lightbulb, Minus, TrendingUp, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { PrintButton } from "@/app/(app)/invoices/[id]/print-button";
import { TrendChart } from "@/components/charts/trend-chart";
import { Badge, ButtonLink, Card, CardHeader, Definition, EmptyState, FilterTabs, PageHeader, Table, Td } from "@/components/ui";
import {
  BUCKETS,
  FINANCE_DEFINITIONS as D,
  ageing,
  byCustomer,
  byTruck,
  cashFlow,
  comparable,
  daysToPay,
  highlights,
  months,
  statement,
  unbilled,
  type FInput,
} from "@/lib/finance";
import { label, money, monthLabel, number, percent, shortDate } from "@/lib/format";
import { change } from "@/lib/metrics";
import { PERIOD_LABELS, PERIODS, addDays, type Period } from "@/lib/period";

const BUCKET_COLOR = ["bg-[#22d3ee]", "bg-[#4d7cff]", "bg-warn", "bg-[#f0736a]", "bg-neg"];

export function FinanceView({ input, period, today }: { input: FInput; period: Period; today: string }) {
  const cur = input.currency;
  const w = comparable(period, today);
  const s = statement(input, w.from, w.to, w.prevFrom, w.prevTo);
  const cash = cashFlow(input, w.from, w.to);
  const prevCash = cashFlow(input, w.prevFrom, w.prevTo);
  const month12 = months(input, period.to);
  const age = ageing(input, today);
  const unb = unbilled(input, today);
  const trucks = byTruck(input, w.from, w.to);
  const customers = byCustomer(input, w.from, w.to);
  const span = (a: string, b: string) => `${shortDate(a).replace(/ \d{4}$/, "")} – ${shortDate(b)}`;
  const compareNote = w.partial ? `So far: ${span(w.from, w.to)}, against ${span(w.prevFrom, w.prevTo)} and the same days last year.` : `${period.label}, against the previous period and the same dates last year.`;
  const dtp = daysToPay(input, addDays(today, -364), today);
  const notes = highlights(s, cash, trucks, age, unb, cur);
  const qs = (p: string) => `/finance?period=${p}`;
  const exportHref = `/finance/export?period=${period.key}${period.key === "custom" ? `&from=${period.from}&to=${period.to}` : ""}`;
  const empty = s.current.revenue === 0 && s.current.expenses === 0 && month12.every((m) => !m.revenue && !m.expenses) && age.total === 0;

  return (
    <>
      <PageHeader eyebrow="Financial Intelligence" title="Money reports" description={`Profit and loss, cash flow, who owes you and what each truck and customer earns. ${period.label}.`}>
        <div className="flex gap-2 print:hidden">
          <PrintButton />
          <ButtonLink href={exportHref} variant="secondary">
            <Download size={14} /> Download CSV
          </ButtonLink>
        </div>
      </PageHeader>

      <div className="-mt-2 mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between print:hidden">
        <FilterTabs label="Reporting period" items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: qs(p), label: PERIOD_LABELS[p], active: period.key === p }))} />
        <form action="/finance" className="flex flex-wrap items-center gap-2 text-[13px]">
          <input type="hidden" name="period" value="custom" />
          <CalendarDays size={14} className="text-muted" aria-hidden />
          <input type="date" name="from" defaultValue={period.from} aria-label="From" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
          <span className="text-muted">to</span>
          <input type="date" name="to" defaultValue={period.to} aria-label="To" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
          <button className="brand-gradient rounded-md px-3.5 py-1 font-medium text-white shadow-glow hover:brightness-110">Apply</button>
        </form>
      </div>

      {empty ? (
        <EmptyState title="No money recorded yet" action={<ButtonLink href="/trips">Add a trip</ButtonLink>}>
          Money reports fill in as you add trips with a price, log expenses and send invoices.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {/* Headline */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi title="Revenue" def={D.revenue} value={money(s.current.revenue, cur)} now={s.current.revenue} before={s.previous.revenue} foot={`${s.current.trips} trip${s.current.trips === 1 ? "" : "s"} started`} />
            <Kpi
              title="Operating profit"
              def={D.profit}
              value={money(s.current.profit, cur)}
              tone={s.current.profit < 0 ? "neg" : undefined}
              now={s.current.profit}
              before={s.previous.profit}
              foot={s.current.margin != null ? `${percent(s.current.margin)} margin` : "No revenue in this period"}
            />
            <Kpi title="Cash collected" def={D.collected} value={money(cash.collected, cur)} now={cash.collected} before={prevCash.collected} foot={`${cash.payments} payment${cash.payments === 1 ? "" : "s"} received`} />
            <Kpi
              title="Net cash"
              def={D.netCash}
              value={money(cash.netCash, cur)}
              tone={cash.netCash < 0 ? "neg" : undefined}
              now={cash.netCash}
              before={prevCash.netCash}
              foot={`${money(cash.collected, cur)} in · ${money(cash.spent, cur)} out`}
            />
          </div>

          {/* Highlights */}
          {notes.length > 0 && (
            <Card>
              <CardHeader title="What stands out" description="Written from the figures on this page. Nothing is guessed." />
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {notes.map((h) => (
                  <li key={h.text} className="flex gap-2.5 text-sm text-fg-2">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${h.tone === "pos" ? "bg-pos" : h.tone === "neg" ? "bg-neg" : h.tone === "warn" ? "bg-warn" : "bg-accent"}`} />
                    {h.text}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            {/* P&L statement */}
            <Card padded={false}>
              <div className="p-5 pb-3">
                <CardHeader title="Profit & loss statement" description={compareNote} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="border-y border-line bg-surface-2/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium"> </th>
                      <th className="px-3 py-2.5 text-right font-medium">This period</th>
                      <th className="px-3 py-2.5 text-right font-medium">Previous</th>
                      <th className="px-3 py-2.5 text-right font-medium">Change</th>
                      <th className="px-5 py-2.5 text-right font-medium">
                        <span className="inline-flex items-center gap-1">
                          Last year <Definition text={D.lastYear} />
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    <Line strong label="Trip revenue" now={s.current.revenue} prev={s.previous.revenue} ly={s.lastYear.revenue} />
                    {s.rows.map((r) => (
                      <Line key={r.category} label={label(r.category)} sub={r.share != null ? `${percent(r.share)} of costs` : undefined} now={r.current} prev={r.previous} ly={r.lastYear} indent cost />
                    ))}
                    <Line strong label="Total expenses" now={s.current.expenses} prev={s.previous.expenses} ly={s.lastYear.expenses} cost />
                    <Line total label="Operating profit" now={s.current.profit} prev={s.previous.profit} ly={s.lastYear.profit} />
                    <tr>
                      <td className="px-5 py-2.5 text-muted">Operating margin</td>
                      <td className="num px-3 py-2.5 text-right">{percent(s.current.margin)}</td>
                      <td className="num px-3 py-2.5 text-right text-muted">{percent(s.previous.margin)}</td>
                      <td className="px-3 py-2.5 text-right text-xs text-muted">
                        {s.current.margin != null && s.previous.margin != null ? pts(s.current.margin - s.previous.margin) : "—"}
                      </td>
                      <td className="num px-5 py-2.5 text-right text-muted">{percent(s.lastYear.margin)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="px-5 py-3 text-[11px] text-muted">{D.profit}</p>
            </Card>

            {/* Cash */}
            <Card>
              <CardHeader title="Cash flow" description="Money that actually moved in this period." />
              <dl className="grid grid-cols-2 gap-4">
                <Stat label="Invoiced" def={D.invoiced} value={money(cash.invoiced, cur)} />
                <Stat label="Collected" def={D.collected} value={money(cash.collected, cur)} />
                <Stat label="Spent" def={D.spent} value={money(cash.spent, cur)} />
                <Stat label="Net cash" def={D.netCash} value={money(cash.netCash, cur)} tone={cash.netCash < 0 ? "neg" : "pos"} />
                <Stat label="Collection rate" def={D.collectionRate} value={cash.collectionRate != null ? percent(cash.collectionRate) : "—"} />
                <Stat label="Days to get paid" def={D.daysToPay} value={dtp != null ? `${Math.round(dtp)} days` : "—"} />
              </dl>
              <div className="mt-5 border-t border-line pt-4">
                <p className="mb-2 text-xs text-muted">Net cash by month</p>
                <NetCashBars data={month12} cur={cur} />
              </div>
            </Card>
          </div>

          {/* 12-month trend */}
          <Card>
            <CardHeader title="Revenue and expenses, 12 months" description="Hover a month for its profit." />
            <TrendChart data={month12.map((m) => ({ month: m.month, revenue: m.revenue, expenses: m.expenses, profit: m.profit }))} currency={cur} />
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            {/* Receivables */}
            <Card>
              <CardHeader title="Who owes you" description={<>Open invoices by how late they are, today. <Definition text={D.ageing} /></>} action={<Link href="/invoices" className="text-xs font-medium text-accent-fg hover:underline">Invoices</Link>} />
              {age.total === 0 ? (
                <p className="rounded-lg bg-pos-soft px-4 py-3 text-sm text-pos">Nothing is owed to you right now.</p>
              ) : (
                <>
                  <p className="font-display num text-2xl font-semibold text-fg">{money(age.total, cur)}</p>
                  <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={age.buckets.map((b) => `${b.bucket}: ${money(b.amount, cur)}`).join(", ")}>
                    {age.buckets.map((b, i) => (b.amount > 0 ? <div key={b.bucket} className={BUCKET_COLOR[i]} style={{ width: `${(b.amount / age.total) * 100}%` }} /> : null))}
                  </div>
                  <ul className="mt-3 space-y-1 text-xs">
                    {age.buckets.map((b, i) => (
                      <li key={b.bucket} className="flex items-center gap-2 text-fg-2">
                        <span className={`size-2 shrink-0 rounded-sm ${BUCKET_COLOR[i]}`} />
                        <span className="flex-1">{b.bucket}</span>
                        <span className="text-muted">{b.count ? `${b.count} invoice${b.count === 1 ? "" : "s"}` : ""}</span>
                        <span className={`num w-32 text-right font-medium ${b.amount > 0 && i >= 3 ? "text-neg" : "text-fg"}`}>{money(b.amount, cur)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead className="text-[11px] text-muted uppercase">
                        <tr className="border-b border-line">
                          <th className="py-2 text-left font-medium">Customer</th>
                          <th className="py-2 text-right font-medium">Owed</th>
                          <th className="py-2 text-right font-medium">Over 60 days</th>
                          <th className="py-2 text-right font-medium">Oldest due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {age.customers.slice(0, 8).map((c) => {
                          const late = c.byBucket[BUCKETS[3]] + c.byBucket[BUCKETS[4]];
                          return (
                            <tr key={c.customer_id}>
                              <td className="py-2 text-fg">
                                {c.name}
                                <span className="ml-1 text-xs text-muted">· {c.invoices}</span>
                              </td>
                              <td className="num py-2 text-right font-medium">{money(c.total, cur)}</td>
                              <td className={`num py-2 text-right ${late > 0 ? "text-neg" : "text-muted"}`}>{late > 0 ? money(late, cur) : "—"}</td>
                              <td className="py-2 text-right text-xs text-muted">{shortDate(c.oldest)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>

            {/* Not invoiced */}
            <Card>
              <CardHeader title="Earned, not invoiced yet" description={<>Delivered trips no invoice asks for yet. <Definition text={D.unbilled} /></>} action={unb.trips.length ? <Link href="/invoices?add=1" className="text-xs font-medium text-accent-fg hover:underline">Create invoice</Link> : undefined} />
              {unb.trips.length === 0 ? (
                <p className="rounded-lg bg-pos-soft px-4 py-3 text-sm text-pos">Every delivered trip is on an invoice.</p>
              ) : (
                <>
                  <p className="flex items-center gap-2">
                    <FileWarning size={18} className="text-warn" />
                    <span className="font-display num text-2xl font-semibold text-fg">{money(unb.total, cur)}</span>
                    <span className="text-xs text-muted">
                      on {unb.trips.length} trip{unb.trips.length === 1 ? "" : "s"}
                    </span>
                  </p>
                  <ul className="mt-4 divide-y divide-line text-sm">
                    {unb.trips.slice(0, 7).map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-fg">
                            {t.reference && <span className="num mr-1.5 text-xs text-muted">{t.reference}</span>}
                            {t.route}
                          </p>
                          <p className="text-xs text-muted">
                            {t.customer} · delivered {shortDate(t.date)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num font-medium text-fg">{money(t.revenue, cur)}</p>
                          {t.days > 14 ? <Badge tone="warn">{t.days} days</Badge> : <span className="text-xs text-muted">{t.days} days</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {unb.trips.length > 7 && <p className="mt-2 text-xs text-muted">and {unb.trips.length - 7} more in the CSV download.</p>}
                </>
              )}
            </Card>
          </div>

          {/* By truck */}
          <section>
            <div className="mb-3">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                Profit by truck <Definition text={D.truck} />
              </h2>
              <p className="text-xs text-muted">Most profitable first. Fuel is split out because it is usually the biggest cost.</p>
            </div>
            {trucks.length === 0 ? (
              <EmptyState title="No truck money in this period">Link trips and expenses to trucks to see each one&apos;s profit.</EmptyState>
            ) : (
              <Table head={["Truck", "Revenue", "Fuel", "Other costs", "Profit", "Margin", "Profit / km"]} align={["left", "right", "right", "right", "right", "right", "right"]}>
                {trucks.map((t) => (
                  <tr key={t.truck_id}>
                    <Td>
                      <Link href={`/fuel?period=${period.key}&truck=${t.truck_id}`} className="font-medium text-fg hover:text-accent-fg">
                        {t.plate}
                      </Link>
                      <div className="text-xs text-muted">
                        {t.trips} trip{t.trips === 1 ? "" : "s"}
                        {t.km ? ` · ${number(t.km)} km` : ""}
                      </div>
                    </Td>
                    <Td className="num text-right">{money(t.revenue, cur)}</Td>
                    <Td className="num text-right text-fg-2">{money(t.fuel, cur)}</Td>
                    <Td className="num text-right text-fg-2">{money(t.other, cur)}</Td>
                    <Td className={`num text-right font-medium ${t.profit < 0 ? "text-neg" : "text-fg"}`}>{money(t.profit, cur)}</Td>
                    <Td className="num text-right text-fg-2">{percent(t.margin)}</Td>
                    <Td className="num text-right text-fg-2">{t.profitPerKm != null ? money(t.profitPerKm, cur) : "—"}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </section>

          {/* By customer */}
          <section>
            <div className="mb-3">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                Customers <Definition text={D.customer} />
              </h2>
              <p className="text-xs text-muted">Biggest revenue first, with what they still owe today.</p>
            </div>
            {customers.length === 0 ? (
              <EmptyState title="No customer money in this period" />
            ) : (
              <Table head={["Customer", "Revenue", "Share", "Invoiced", "Collected", "Owes today"]} align={["left", "right", "right", "right", "right", "right"]}>
                {customers.map((c) => (
                  <tr key={c.key}>
                    <Td>
                      <span className="font-medium">{c.name}</span>
                      <div className="text-xs text-muted">
                        {c.trips} trip{c.trips === 1 ? "" : "s"}
                      </div>
                    </Td>
                    <Td className="num text-right">{money(c.revenue, cur)}</Td>
                    <Td className="text-right">
                      {c.share != null ? (
                        <div className="ml-auto flex w-24 items-center justify-end gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${c.share * 100}%` }} />
                          </div>
                          <span className="num text-xs text-fg-2">{percent(c.share)}</span>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td className="num text-right text-fg-2">{money(c.invoiced, cur)}</Td>
                    <Td className="num text-right text-fg-2">{money(c.collected, cur)}</Td>
                    <Td className={`num text-right font-medium ${c.owed > 0 ? "text-fg" : "text-muted"}`}>{money(c.owed, cur)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </section>

          {customers.length > 0 && customers[0].share != null && customers[0].share >= 0.5 && (
            <Card className="flex items-start gap-3">
              <Lightbulb size={16} className="mt-0.5 shrink-0 text-warn" />
              <p className="text-sm text-fg-2">
                {customers[0].name} brings {percent(customers[0].share)} of revenue in this period. Relying on one customer for more than half your income is a risk if they slow down or pay late.
              </p>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

/* ───────────────────────────── Pieces ───────────────────────────── */

function Kpi({ title, def, value, now, before, foot, tone }: { title: string; def: string; value: string; now: number; before: number; foot: string; tone?: "neg" }) {
  const ch = change(now, before);
  return (
    <Card className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        <span className={`grid size-6 place-items-center rounded-md ${tone === "neg" ? "bg-neg-soft text-neg" : "bg-accent-soft text-accent-fg"}`}>{title.startsWith("Net") || title.startsWith("Cash") ? <Wallet size={13} /> : <TrendingUp size={13} />}</span>
        {title} <Definition text={def} />
      </p>
      <p className={`display num text-[26px] leading-none font-semibold ${tone === "neg" ? "text-neg" : "text-fg"}`}>{value}</p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <Delta ch={ch} />
        <span className="text-muted">{foot}</span>
      </div>
    </Card>
  );
}

function Delta({ ch, small, cost }: { ch: number | null; small?: boolean; cost?: boolean }) {
  if (ch == null) return <span className="text-muted">{small ? "—" : "No previous figure"}</span>;
  const pct = Math.round(ch * 100);
  if (pct === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-muted">
        <Minus size={12} /> 0%
      </span>
    );
  // The arrow shows the direction; the colour shows whether that is good (less cost is good).
  const good = cost ? pct < 0 : pct > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 font-medium ${good ? "text-pos" : "text-neg"}`}>
      {pct > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {Math.abs(pct)}%{small ? "" : " vs previous"}
    </span>
  );
}

function Line({ label: l, sub, now, prev, ly, strong, total, indent, cost }: { label: string; sub?: string; now: number; prev: number; ly: number; strong?: boolean; total?: boolean; indent?: boolean; cost?: boolean }) {
  const ch = change(now, prev);
  const cls = total ? "bg-accent-soft/40 font-semibold text-fg" : strong ? "font-medium text-fg" : "text-fg-2";
  const plain = (v: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.abs(v) < 0.5 ? 0 : v);
  // Costs show in brackets, the accounting way; a loss shows with a minus sign.
  const fmt = (v: number) => (cost && Math.abs(v) >= 0.5 ? `(${plain(v)})` : plain(v));
  return (
    <tr className={cls}>
      <td className={`py-2.5 pr-3 ${indent ? "pl-9" : "pl-5"}`}>
        {l}
        {sub && <span className="ml-2 text-[11px] font-normal text-muted">{sub}</span>}
      </td>
      <td className={`num px-3 py-2.5 text-right ${total && now < 0 ? "text-neg" : ""}`}>{fmt(now)}</td>
      <td className="num px-3 py-2.5 text-right text-muted">{fmt(prev)}</td>
      <td className="px-3 py-2.5 text-right text-xs">
        <Delta ch={ch} small cost={cost} />
      </td>
      <td className="num px-5 py-2.5 text-right text-muted">{fmt(ly)}</td>
    </tr>
  );
}

function pts(d: number) {
  const n = Math.round(d * 100);
  return n === 0 ? "0 pts" : `${n > 0 ? "+" : "−"}${Math.abs(n)} pts`;
}

function Stat({ label: l, def, value, tone }: { label: string; def: string; value: ReactNode; tone?: "neg" | "pos" }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted">
        {l} <Definition text={def} />
      </dt>
      <dd className={`num mt-0.5 text-base font-semibold ${tone === "neg" ? "text-neg" : "text-fg"}`}>{value}</dd>
    </div>
  );
}

function NetCashBars({ data, cur }: { data: { month: string; netCash: number }[]; cur: string }) {
  const max = Math.max(1, ...data.map((d) => Math.abs(d.netCash)));
  return (
    <div className="flex h-24 items-stretch gap-1" role="img" aria-label={`Net cash by month: ${data.map((d) => `${monthLabel(d.month)} ${money(d.netCash, cur)}`).join(", ")}`}>
      {data.map((d) => (
        <div key={d.month} className="flex min-w-0 flex-1 flex-col" title={`${monthLabel(d.month, true)}: ${money(d.netCash, cur)}`}>
          <div className="flex flex-1 items-end">{d.netCash > 0 && <div className="w-full rounded-t-sm bg-pos/80" style={{ height: `${(d.netCash / max) * 100}%` }} />}</div>
          <div className="h-px bg-line-strong" />
          <div className="flex flex-1 items-start">{d.netCash < 0 && <div className="w-full rounded-b-sm bg-neg/80" style={{ height: `${(-d.netCash / max) * 100}%` }} />}</div>
          <span className="mt-1 truncate text-center text-[9px] text-muted">{monthLabel(d.month).slice(0, 3)}</span>
        </div>
      ))}
    </div>
  );
}
