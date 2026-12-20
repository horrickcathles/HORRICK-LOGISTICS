/**
 * Financial intelligence engine: profit & loss, cash flow, receivables ageing,
 * profit by truck and by customer, and money not yet invoiced.
 *
 * Pure functions, covered by finance.test.ts. Revenue and expenses use exactly the
 * same rules as the metrics engine (metrics.ts), so the P&L always agrees with the
 * Executive Overview. Money is summed in integer cents.
 */

import { cents, change, major, type ExpenseRow, type TripRow } from "./metrics";
import { addDays, addMonths, daysBetween, monthEnd, monthStart } from "./period";

export const FINANCE_DEFINITIONS = {
  revenue: "Trip revenue: the agreed price of every trip that started in the period, excluding cancelled trips and trips that haven't left yet. Booked revenue, not cash received.",
  expenses: "Operating expenses: every expense dated in the period, by category. Each expense is counted once.",
  profit: "Operating profit = trip revenue − operating expenses. Taxes, depreciation and loan costs are not included.",
  margin: "Operating margin = operating profit ÷ trip revenue.",
  lastYear: "The same dates one year earlier.",
  invoiced: "Invoiced: the total of issued invoices dated in the period (drafts and void invoices left out), in the company currency.",
  collected: "Collected: payments received in the period, in the company currency at each invoice's exchange rate.",
  spent: "Spent: operating expenses dated in the period. Expenses are treated as paid when they are dated.",
  netCash: "Net cash = collected − spent. Money that actually came in minus money that went out.",
  collectionRate: "Collection rate = collected ÷ invoiced in the period. It can pass 100% when old invoices are paid.",
  ageing: "Open invoice balances by how many days past their due date they are, today.",
  daysToPay: "Average days from invoice date to payment, weighted by amount, for payments received in the last 12 months.",
  unbilled: "Delivered trips with revenue that are not on any invoice yet (void invoices don't count). Money earned but not yet asked for.",
  truck: "Revenue of the truck's trips that started in the period, minus expenses in the period linked to the truck directly or through one of its trips.",
  customer: "Revenue of the customer's trips that started in the period, with what has been invoiced, collected and is still owed.",
} as const;

/* ───────────────────────────── Inputs ───────────────────────────── */

export type FTrip = TripRow & { customer_id?: string | null; reference?: string | null };
export type FInvoice = {
  id: string;
  number: string | null;
  customer_id: string;
  issue_date: string;
  due_date: string;
  currency: string;
  fx_rate: number | string | null;
  status: string; // draft | issued | void
  total: number | string;
  paid: number | string;
  balance: number | string;
};
export type FPayment = { invoice_id: string; amount: number | string; paid_on: string };
export type FInput = {
  trips: FTrip[];
  expenses: ExpenseRow[];
  invoices: FInvoice[];
  payments: FPayment[];
  /** trip ids that appear on a non-void invoice */
  invoicedTripIds: Set<string>;
  trucks: { id: string; plate_number: string }[];
  customers: { id: string; name: string }[];
  currency: string;
};

/* ───────────────────────────── Helpers ───────────────────────────── */

const inRange = (d: string | null | undefined, from: string, to: string) => !!d && d >= from && d <= to;
const isUpcoming = (s: string) => s === "draft" || s === "planned" || s === "assigned" || s === "ready";
/** Counts toward revenue: not cancelled, and has actually left (planned trips are booked work, not earned). */
const live = (t: FTrip) => t.status !== "cancelled" && !isUpcoming(t.status);
/** Rate to the company currency; null when a foreign invoice somehow has no rate. */
const rateOf = (i: FInvoice, base: string) => (i.currency === base ? 1 : Number(i.fx_rate) > 0 ? Number(i.fx_rate) : null);
const toBase = (amount: number | string, i: FInvoice, base: string) => {
  const r = rateOf(i, base);
  return r == null ? 0 : Math.round(Number(amount) * r * 100);
};
export const yearBefore = (d: string) => {
  const y = Number(d.slice(0, 4)) - 1;
  const md = d.slice(5);
  return md === "02-29" ? `${y}-02-28` : `${y}-${md}`;
};

/* ───────────────────────────── Profit & loss ───────────────────────────── */

export type PnL = {
  revenue: number;
  expenses: number;
  profit: number;
  margin: number | null;
  trips: number;
  lines: { category: string; amount: number }[];
};

export function pnl(trips: FTrip[], expenses: ExpenseRow[], from: string, to: string): PnL {
  const t = trips.filter((x) => live(x) && inRange(x.start_date, from, to));
  const e = expenses.filter((x) => inRange(x.expense_date, from, to));
  const rev = t.reduce((s, x) => s + cents(x.revenue), 0);
  const byCat = new Map<string, number>();
  for (const x of e) byCat.set(x.category, (byCat.get(x.category) ?? 0) + cents(x.amount));
  const exp = [...byCat.values()].reduce((s, v) => s + v, 0);
  return {
    revenue: major(rev),
    expenses: major(exp),
    profit: major(rev - exp),
    margin: rev > 0 ? (rev - exp) / rev : null,
    trips: t.length,
    lines: [...byCat].map(([category, c]) => ({ category, amount: major(c) })).sort((a, b) => b.amount - a.amount),
  };
}

export type Statement = {
  current: PnL;
  previous: PnL;
  lastYear: PnL;
  /** One row per category seen in any of the three windows, biggest current cost first. */
  rows: { category: string; current: number; previous: number; lastYear: number; change: number | null; share: number | null }[];
};

export function statement(input: FInput, from: string, to: string, prevFrom: string, prevTo: string): Statement {
  const current = pnl(input.trips, input.expenses, from, to);
  const previous = pnl(input.trips, input.expenses, prevFrom, prevTo);
  const lastYear = pnl(input.trips, input.expenses, yearBefore(from), yearBefore(to));
  const cats = [...new Set([...current.lines, ...previous.lines, ...lastYear.lines].map((l) => l.category))];
  const amt = (p: PnL, c: string) => p.lines.find((l) => l.category === c)?.amount ?? 0;
  const rows = cats
    .map((c) => ({
      category: c,
      current: amt(current, c),
      previous: amt(previous, c),
      lastYear: amt(lastYear, c),
      change: change(amt(current, c), amt(previous, c)),
      share: current.expenses > 0 ? amt(current, c) / current.expenses : null,
    }))
    .sort((a, b) => b.current - a.current || b.previous - a.previous);
  return { current, previous, lastYear, rows };
}

/* ───────────────────────────── Months ───────────────────────────── */

export type MonthRow = { month: string; revenue: number; expenses: number; profit: number; margin: number | null; fuel: number; invoiced: number; collected: number; netCash: number };

export function months(input: FInput, to: string, n = 12): MonthRow[] {
  const out: MonthRow[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const from = monthStart(addMonths(to, -i));
    const end = monthEnd(from);
    const p = pnl(input.trips, input.expenses, from, end);
    const c = cashFlow(input, from, end);
    out.push({
      month: from.slice(0, 7),
      revenue: p.revenue,
      expenses: p.expenses,
      profit: p.profit,
      margin: p.margin,
      fuel: p.lines.find((l) => l.category === "fuel")?.amount ?? 0,
      invoiced: c.invoiced,
      collected: c.collected,
      netCash: c.netCash,
    });
  }
  return out;
}

/* ───────────────────────────── Cash flow ───────────────────────────── */

export type CashFlow = { invoiced: number; collected: number; spent: number; netCash: number; collectionRate: number | null; payments: number };

export function cashFlow(input: FInput, from: string, to: string): CashFlow {
  const inv = new Map(input.invoices.map((i) => [i.id, i]));
  const invoiced = input.invoices
    .filter((i) => i.status === "issued" && inRange(i.issue_date, from, to))
    .reduce((s, i) => s + toBase(i.total, i, input.currency), 0);
  const pays = input.payments.filter((p) => inRange(p.paid_on, from, to) && inv.get(p.invoice_id)?.status !== "void");
  const collected = pays.reduce((s, p) => {
    const i = inv.get(p.invoice_id);
    return i ? s + toBase(p.amount, i, input.currency) : s;
  }, 0);
  const spent = input.expenses.filter((e) => inRange(e.expense_date, from, to)).reduce((s, e) => s + cents(e.amount), 0);
  return {
    invoiced: major(invoiced),
    collected: major(collected),
    spent: major(spent),
    netCash: major(collected - spent),
    collectionRate: invoiced > 0 ? collected / invoiced : null,
    payments: pays.length,
  };
}

/* ───────────────────────────── Receivables ageing ───────────────────────────── */

export const BUCKETS = ["Not due yet", "1–30 days late", "31–60 days late", "61–90 days late", "Over 90 days late"] as const;
export type Bucket = (typeof BUCKETS)[number];

export function bucketFor(dueDate: string, today: string): Bucket {
  const late = daysBetween(dueDate, today) - 1; // daysBetween counts both ends
  if (late <= 0) return BUCKETS[0];
  if (late <= 30) return BUCKETS[1];
  if (late <= 60) return BUCKETS[2];
  if (late <= 90) return BUCKETS[3];
  return BUCKETS[4];
}

export type Ageing = {
  total: number;
  buckets: { bucket: Bucket; amount: number; count: number }[];
  customers: { customer_id: string; name: string; total: number; byBucket: Record<Bucket, number>; oldest: string | null; invoices: number }[];
};

export function ageing(input: FInput, today: string): Ageing {
  const name = new Map(input.customers.map((c) => [c.id, c.name]));
  const open = input.invoices.filter((i) => i.status === "issued" && Number(i.balance) > 0);
  const buckets = new Map<Bucket, { c: number; n: number }>(BUCKETS.map((b) => [b, { c: 0, n: 0 }]));
  const cust = new Map<string, { total: number; by: Map<Bucket, number>; oldest: string | null; n: number }>();
  for (const i of open) {
    const c = toBase(i.balance, i, input.currency);
    const b = bucketFor(i.due_date, today);
    const slot = buckets.get(b)!;
    slot.c += c;
    slot.n += 1;
    const row = cust.get(i.customer_id) ?? { total: 0, by: new Map(), oldest: null, n: 0 };
    row.total += c;
    row.by.set(b, (row.by.get(b) ?? 0) + c);
    row.oldest = !row.oldest || i.due_date < row.oldest ? i.due_date : row.oldest;
    row.n += 1;
    cust.set(i.customer_id, row);
  }
  return {
    total: major([...buckets.values()].reduce((s, b) => s + b.c, 0)),
    buckets: BUCKETS.map((b) => ({ bucket: b, amount: major(buckets.get(b)!.c), count: buckets.get(b)!.n })),
    customers: [...cust]
      .map(([id, r]) => ({
        customer_id: id,
        name: name.get(id) ?? "Unknown customer",
        total: major(r.total),
        byBucket: Object.fromEntries(BUCKETS.map((b) => [b, major(r.by.get(b) ?? 0)])) as Record<Bucket, number>,
        oldest: r.oldest,
        invoices: r.n,
      }))
      .sort((a, b) => b.total - a.total),
  };
}

/** Average days from invoice date to payment, weighted by amount. */
export function daysToPay(input: FInput, from: string, to: string): number | null {
  const inv = new Map(input.invoices.map((i) => [i.id, i]));
  let w = 0;
  let sum = 0;
  for (const p of input.payments) {
    const i = inv.get(p.invoice_id);
    if (!i || i.status === "void" || !inRange(p.paid_on, from, to)) continue;
    const c = toBase(p.amount, i, input.currency);
    sum += c * Math.max(0, daysBetween(i.issue_date, p.paid_on) - 1);
    w += c;
  }
  return w > 0 ? sum / w : null;
}

/* ───────────────────────────── Not invoiced yet ───────────────────────────── */

export type Unbilled = { total: number; trips: { id: string; reference: string | null; route: string; customer: string; date: string; revenue: number; days: number }[] };

export function unbilled(input: FInput, today: string): Unbilled {
  const name = new Map(input.customers.map((c) => [c.id, c.name]));
  const trips = input.trips
    .filter((t) => t.status === "delivered" && cents(t.revenue) > 0 && !input.invoicedTripIds.has(t.id))
    .map((t) => {
      const date = t.end_date ?? t.start_date;
      return {
        id: t.id,
        reference: t.reference ?? null,
        route: `${t.origin} → ${t.destination}`,
        customer: (t.customer_id && name.get(t.customer_id)) || t.client_name || "No customer",
        date,
        revenue: Number(t.revenue),
        days: Math.max(0, daysBetween(date, today) - 1),
      };
    })
    .sort((a, b) => b.days - a.days || b.revenue - a.revenue);
  return { total: major(trips.reduce((s, t) => s + cents(t.revenue), 0)), trips };
}

/* ───────────────────────────── By truck and by customer ───────────────────────────── */

export type TruckPnL = { truck_id: string; plate: string; revenue: number; fuel: number; other: number; profit: number; margin: number | null; trips: number; km: number; profitPerKm: number | null };

export function byTruck(input: FInput, from: string, to: string): TruckPnL[] {
  const tripTruck = new Map(input.trips.map((t) => [t.id, t.truck_id]));
  const truckOf = (e: ExpenseRow) => e.truck_id ?? (e.trip_id ? (tripTruck.get(e.trip_id) ?? null) : null);
  const rows = new Map<string, { rev: number; fuel: number; other: number; trips: number; km: number }>();
  const row = (id: string) => rows.get(id) ?? rows.set(id, { rev: 0, fuel: 0, other: 0, trips: 0, km: 0 }).get(id)!;
  for (const t of input.trips) {
    if (!t.truck_id || !live(t) || !inRange(t.start_date, from, to)) continue;
    const r = row(t.truck_id);
    r.rev += cents(t.revenue);
    r.trips += 1;
    r.km += Number(t.distance_km ?? 0);
  }
  for (const e of input.expenses) {
    const id = truckOf(e);
    if (!id || !inRange(e.expense_date, from, to)) continue;
    const r = row(id);
    if (e.category === "fuel") r.fuel += cents(e.amount);
    else r.other += cents(e.amount);
  }
  const plate = new Map(input.trucks.map((t) => [t.id, t.plate_number]));
  return [...rows]
    .map(([id, r]) => {
      const profit = r.rev - r.fuel - r.other;
      return {
        truck_id: id,
        plate: plate.get(id) ?? "Unknown truck",
        revenue: major(r.rev),
        fuel: major(r.fuel),
        other: major(r.other),
        profit: major(profit),
        margin: r.rev > 0 ? profit / r.rev : null,
        trips: r.trips,
        km: r.km,
        profitPerKm: r.km > 0 ? major(profit) / r.km : null,
      };
    })
    .sort((a, b) => b.profit - a.profit);
}

export type CustomerRow = { key: string; name: string; revenue: number; trips: number; invoiced: number; collected: number; owed: number; share: number | null };

export function byCustomer(input: FInput, from: string, to: string): CustomerRow[] {
  const name = new Map(input.customers.map((c) => [c.id, c.name]));
  const rows = new Map<string, { name: string; rev: number; trips: number; inv: number; col: number; owed: number }>();
  const row = (key: string, n: string) => rows.get(key) ?? rows.set(key, { name: n, rev: 0, trips: 0, inv: 0, col: 0, owed: 0 }).get(key)!;
  let total = 0;
  for (const t of input.trips) {
    if (!live(t) || !inRange(t.start_date, from, to)) continue;
    const key = t.customer_id ?? `name:${(t.client_name ?? "").trim().toLowerCase() || "none"}`;
    const r = row(key, (t.customer_id && name.get(t.customer_id)) || t.client_name?.trim() || "No customer");
    r.rev += cents(t.revenue);
    r.trips += 1;
    total += cents(t.revenue);
  }
  const inv = new Map(input.invoices.map((i) => [i.id, i]));
  for (const i of input.invoices) {
    if (i.status !== "issued") continue;
    const r = row(i.customer_id, name.get(i.customer_id) ?? "Unknown customer");
    if (inRange(i.issue_date, from, to)) r.inv += toBase(i.total, i, input.currency);
    r.owed += Math.max(0, toBase(i.balance, i, input.currency));
  }
  for (const p of input.payments) {
    const i = inv.get(p.invoice_id);
    if (!i || i.status !== "issued" || !inRange(p.paid_on, from, to)) continue;
    row(i.customer_id, name.get(i.customer_id) ?? "Unknown customer").col += toBase(p.amount, i, input.currency);
  }
  return [...rows]
    .map(([key, r]) => ({ key, name: r.name, revenue: major(r.rev), trips: r.trips, invoiced: major(r.inv), collected: major(r.col), owed: major(r.owed), share: total > 0 ? r.rev / total : null }))
    .filter((r) => r.revenue || r.invoiced || r.collected || r.owed)
    .sort((a, b) => b.revenue - a.revenue || b.owed - a.owed);
}

/* ───────────────────────────── Highlights ───────────────────────────── */

export type Highlight = { tone: "pos" | "neg" | "warn" | "info"; text: string };

/** Plain-language observations, each built only from the figures above. */
export function highlights(s: Statement, cash: CashFlow, trucks: TruckPnL[], age: Ageing, unb: Unbilled, currency: string): Highlight[] {
  const out: Highlight[] = [];
  const m = (v: number) => `${currency} ${Math.round(v).toLocaleString("en-US")}`;
  const pc = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
  const c = s.current;
  const p = s.previous;

  if (c.revenue > 0 && p.revenue > 0) {
    const ch = change(c.profit, p.profit);
    if (ch != null && Math.abs(ch) >= 0.05) out.push({ tone: ch > 0 ? "pos" : "neg", text: `Operating profit is ${ch > 0 ? "up" : "down"} ${pc(ch)} on the previous period: ${m(c.profit)} against ${m(p.profit)}.` });
  }
  if (c.revenue > 0 && c.profit < 0) out.push({ tone: "neg", text: `Costs are ${m(-c.profit)} above revenue in this period.` });

  const grew = s.rows.filter((r) => r.previous > 0 && r.change != null && r.change >= 0.2 && r.current - r.previous >= Math.max(1, c.expenses * 0.03)).sort((a, b) => b.current - b.previous - (a.current - a.previous))[0];
  if (grew) out.push({ tone: "warn", text: `${label(grew.category)} costs rose ${pc(grew.change!)} to ${m(grew.current)}, the biggest increase of any cost.` });

  const losing = trucks.filter((t) => t.revenue > 0 || t.fuel + t.other > 0).filter((t) => t.profit < 0);
  if (losing.length) out.push({ tone: "neg", text: `${losing.length === 1 ? losing[0].plate + " lost" : `${losing.length} trucks lost`} money in this period${losing.length === 1 ? `: ${m(-losing[0].profit)}` : ""}.` });
  const best = trucks.find((t) => t.profit > 0);
  if (best && trucks.length > 1) out.push({ tone: "pos", text: `${best.plate} made the most: ${m(best.profit)} profit on ${best.trips} trip${best.trips === 1 ? "" : "s"}.` });

  if (unb.trips.length) out.push({ tone: "warn", text: `${unb.trips.length} delivered trip${unb.trips.length === 1 ? " is" : "s are"} not invoiced yet, worth ${m(unb.total)}.` });
  const late60 = age.buckets.slice(3).reduce((s2, b) => s2 + b.amount, 0);
  if (late60 > 0) out.push({ tone: "neg", text: `${m(late60)} has been owed for more than 60 days past due.` });
  if (cash.invoiced > 0 && cash.collectionRate != null && cash.collectionRate < 0.7)
    out.push({ tone: "warn", text: cash.collected > 0 ? `Only ${pc(cash.collectionRate)} of what was invoiced in this period has been collected so far.` : "None of what was invoiced in this period has been collected yet." });
  if (cash.netCash < 0 && cash.spent > 0) out.push({ tone: "warn", text: `More cash went out than came in: ${m(cash.spent)} spent against ${m(cash.collected)} collected.` });
  return out;
}

function label(v: string) {
  const s = v.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Windows to compare fairly. A period that runs past today (this month, this year)
 * is cut at today, and the previous period and last year are cut to the same
 * number of days: 1–19 December is compared with 1–19 November, not all of November.
 */
export function comparable(p: { from: string; to: string; prevFrom: string; prevTo: string }, today: string) {
  if (p.to <= today || p.from > today) return { from: p.from, to: p.to, prevFrom: p.prevFrom, prevTo: p.prevTo, partial: false };
  const days = daysBetween(p.from, today);
  const prevTo = addDays(p.prevFrom, days - 1);
  return { from: p.from, to: today, prevFrom: p.prevFrom, prevTo: prevTo < p.prevTo ? prevTo : p.prevTo, partial: true };
}

/** The earliest date the finance page needs data from, for the given period. */
export function earliestNeeded(from: string, to: string, prevFrom: string) {
  return [yearBefore(from), prevFrom, monthStart(addMonths(to, -11)), addDays(to, -365)].sort()[0];
}
