/**
 * Horrick Logistics financial & operational metrics engine.
 *
 * Pure functions: rows in, numbers out. No database access, no UI. Every page
 * that shows a business number gets it from here, so each figure is calculated
 * one way, in one place, and is covered by tests (metrics.test.ts).
 *
 * Money is summed in integer cents to avoid floating-point drift and converted
 * back to major units (e.g. TZS) at the end. All amounts are in the company's
 * single reporting currency; multi-currency conversion arrives with the
 * invoices & payments module.
 */

import { addDays, addMonths, daysBetween, monthEnd, monthStart, type Period } from "./period";

/* ───────────────────────────── Definitions ───────────────────────────── */

export const DEFINITIONS = {
  revenue:
    "Trip revenue: the agreed price of every trip that started in the period, excluding cancelled trips. This is booked revenue, not cash received.",
  expenses:
    "Operating expenses: every expense dated in the period (fuel, tolls, repairs, salaries, permits, other). Each expense is counted once.",
  profit: "Operating profit = trip revenue − operating expenses for the period. Taxes, depreciation and financing are not included.",
  margin: "Operating margin = operating profit ÷ trip revenue.",
  fuel: "Fuel spend: expenses in the 'fuel' category dated in the period.",
  revenuePerKm: "Revenue of trips that have a distance recorded, ÷ their total distance. Trips without a distance are left out.",
  costPerKm: "Expenses linked to trips that have a distance recorded, ÷ their total distance. Unlinked overheads are left out.",
  utilisation:
    "Truck-days spent on trips (in transit or delivered) ÷ truck-days available, for trucks not marked inactive, from the period start up to today.",
  avgTripDays: "Average days from start to delivery for trips delivered in the period (both days counted).",
  completed: "Trips marked delivered whose delivery date falls in the period.",
  truckProfit:
    "Revenue of the truck's trips that started in the period, minus expenses in the period linked to the truck (directly, or through one of its trips).",
  routeProfit: "Revenue of trips on the route that started in the period, minus every expense linked to those trips.",
} as const;

/* ───────────────────────────── Input rows ───────────────────────────── */

export type TruckRow = { id: string; plate_number: string; status: string };
export type TripRow = {
  id: string;
  truck_id: string | null;
  driver_id?: string | null;
  client_name?: string | null;
  origin: string;
  destination: string;
  distance_km: number | string | null;
  start_date: string;
  end_date: string | null;
  status: string;
  revenue: number | string | null;
};
export type ExpenseRow = {
  id?: string;
  truck_id: string | null;
  trip_id: string | null;
  category: string;
  amount: number | string;
  expense_date: string;
};

/* ───────────────────────────── Helpers ───────────────────────────── */

export const cents = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100) || 0;
export const major = (c: number) => c / 100;

const inRange = (d: string | null | undefined, from: string, to: string) => !!d && d >= from && d <= to;
const live = (t: TripRow) => t.status !== "cancelled";

/** % change from previous to current; null when there is nothing to compare against. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

/* ───────────────────────────── Money for a window ───────────────────────────── */

export type MoneySummary = {
  revenue: number;
  expenses: number;
  profit: number;
  margin: number | null;
  fuel: number;
  tripsStarted: number;
};

export function moneyFor(trips: TripRow[], expenses: ExpenseRow[], from: string, to: string): MoneySummary {
  const t = trips.filter((x) => live(x) && inRange(x.start_date, from, to));
  const e = expenses.filter((x) => inRange(x.expense_date, from, to));
  const rev = t.reduce((s, x) => s + cents(x.revenue), 0);
  const exp = e.reduce((s, x) => s + cents(x.amount), 0);
  const fuel = e.filter((x) => x.category === "fuel").reduce((s, x) => s + cents(x.amount), 0);
  return {
    revenue: major(rev),
    expenses: major(exp),
    profit: major(rev - exp),
    margin: rev > 0 ? (rev - exp) / rev : null,
    fuel: major(fuel),
    tripsStarted: t.length,
  };
}

/* ───────────────────────────── The full overview ───────────────────────────── */

export type Overview = ReturnType<typeof computeOverview>;

export function computeOverview(input: {
  trucks: TruckRow[];
  trips: TripRow[];
  /** Expenses dated anywhere from the earliest window needed (trend / previous period) to period end. */
  expenses: ExpenseRow[];
  /** Every expense linked to a trip that started in the period, whatever its date (for route and per-km costs). */
  tripLinkedExpenses: ExpenseRow[];
  period: Period;
  today: string;
  truckFilter?: string | null;
}) {
  const { period, today, truckFilter } = input;

  const tripTruck = new Map(input.trips.map((t) => [t.id, t.truck_id]));
  /** The truck an expense belongs to: its own truck, else its trip's truck. */
  const expenseTruck = (e: ExpenseRow) => e.truck_id ?? (e.trip_id ? (tripTruck.get(e.trip_id) ?? null) : null);

  const trips = truckFilter ? input.trips.filter((t) => t.truck_id === truckFilter) : input.trips;
  const expenses = truckFilter ? input.expenses.filter((e) => expenseTruck(e) === truckFilter) : input.expenses;
  const linked = truckFilter ? input.tripLinkedExpenses.filter((e) => expenseTruck(e) === truckFilter) : input.tripLinkedExpenses;

  /* Fleet snapshot (right now, not period-bound) */
  const inTransitNow = input.trips.filter((t) => t.status === "in_transit");
  const busyTrucks = new Set(inTransitNow.map((t) => t.truck_id).filter(Boolean) as string[]);
  const fleet = {
    total: input.trucks.length,
    active: input.trucks.filter((t) => t.status === "active").length,
    maintenance: input.trucks.filter((t) => t.status === "maintenance").length,
    inactive: input.trucks.filter((t) => t.status === "inactive").length,
    onTrip: input.trucks.filter((t) => busyTrucks.has(t.id)).length,
    available: input.trucks.filter((t) => t.status === "active" && !busyTrucks.has(t.id)).length,
  };

  /* Money: this period vs previous */
  const current = moneyFor(trips, expenses, period.from, period.to);
  const previous = moneyFor(trips, expenses, period.prevFrom, period.prevTo);

  /* Trip counts */
  const periodTrips = trips.filter((t) => live(t) && inRange(t.start_date, period.from, period.to));
  const delivered = trips.filter((t) => t.status === "delivered" && inRange(t.end_date ?? t.start_date, period.from, period.to));
  const tripCounts = {
    inTransit: trips.filter((t) => t.status === "in_transit").length,
    planned: trips.filter((t) => t.status === "planned").length,
    started: periodTrips.length,
    completed: delivered.length,
    cancelled: trips.filter((t) => t.status === "cancelled" && inRange(t.start_date, period.from, period.to)).length,
  };

  /* Average trip duration */
  const durations = delivered.filter((t) => t.end_date && t.end_date >= t.start_date).map((t) => daysBetween(t.start_date, t.end_date!));
  const avgTripDays = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;

  /* Per-km economics (only trips with a distance) */
  const withKm = periodTrips.filter((t) => Number(t.distance_km) > 0);
  const km = withKm.reduce((s, t) => s + Number(t.distance_km), 0);
  const withKmIds = new Set(withKm.map((t) => t.id));
  const kmRevenue = withKm.reduce((s, t) => s + cents(t.revenue), 0);
  const kmCost = linked.filter((e) => e.trip_id && withKmIds.has(e.trip_id)).reduce((s, e) => s + cents(e.amount), 0);
  const perKm = {
    km,
    tripsWithDistance: withKm.length,
    tripsTotal: periodTrips.length,
    revenuePerKm: km > 0 ? major(kmRevenue) / km : null,
    costPerKm: km > 0 ? major(kmCost) / km : null,
    profitPerKm: km > 0 ? major(kmRevenue - kmCost) / km : null,
  };

  /* Fleet utilisation */
  const end = period.to < today ? period.to : today;
  let utilisation: { pct: number | null; busyDays: number; availableDays: number } = { pct: null, busyDays: 0, availableDays: 0 };
  if (end >= period.from) {
    const countable = input.trucks.filter((t) => t.status !== "inactive" && (!truckFilter || t.id === truckFilter));
    const ids = new Set(countable.map((t) => t.id));
    const busy = new Set<string>();
    for (const t of trips) {
      if (!t.truck_id || !ids.has(t.truck_id)) continue;
      if (t.status !== "in_transit" && t.status !== "delivered") continue;
      const tripEnd = t.end_date ?? (t.status === "in_transit" ? today : t.start_date);
      let d = t.start_date > period.from ? t.start_date : period.from;
      const last = tripEnd < end ? tripEnd : end;
      for (; d <= last; d = addDays(d, 1)) busy.add(`${t.truck_id}|${d}`);
    }
    const availableDays = countable.length * daysBetween(period.from, end);
    utilisation = { pct: availableDays ? busy.size / availableDays : null, busyDays: busy.size, availableDays };
  }

  /* Expense breakdown */
  const byCat = new Map<string, number>();
  for (const e of expenses) if (inRange(e.expense_date, period.from, period.to)) byCat.set(e.category, (byCat.get(e.category) ?? 0) + cents(e.amount));
  const expenseBreakdown = [...byCat.entries()].map(([category, c]) => ({ category, amount: major(c) })).sort((a, b) => b.amount - a.amount);

  /* Six-month trend ending in the period's last month */
  const trend: { month: string; revenue: number; expenses: number; profit: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const m = addMonths(period.to, -i);
    const s = moneyFor(trips, expenses, monthStart(m), monthEnd(m));
    trend.push({ month: m.slice(0, 7), revenue: s.revenue, expenses: s.expenses, profit: s.profit });
  }

  /* Profit by truck */
  const plate = new Map(input.trucks.map((t) => [t.id, t.plate_number]));
  const truckAgg = new Map<string, { revenue: number; expenses: number; trips: number }>();
  const agg = (id: string) => truckAgg.get(id) ?? truckAgg.set(id, { revenue: 0, expenses: 0, trips: 0 }).get(id)!;
  for (const t of periodTrips) if (t.truck_id) {
    const a = agg(t.truck_id);
    a.revenue += cents(t.revenue);
    a.trips += 1;
  }
  for (const e of expenses) {
    const id = expenseTruck(e);
    if (id && inRange(e.expense_date, period.from, period.to)) agg(id).expenses += cents(e.amount);
  }
  const truckProfit = [...truckAgg.entries()]
    .map(([id, a]) => ({ id, plate: plate.get(id) ?? "Unknown truck", trips: a.trips, revenue: major(a.revenue), expenses: major(a.expenses), profit: major(a.revenue - a.expenses) }))
    .sort((a, b) => b.profit - a.profit);

  /* Profit by route */
  const tripCost = new Map<string, number>();
  for (const e of linked) if (e.trip_id) tripCost.set(e.trip_id, (tripCost.get(e.trip_id) ?? 0) + cents(e.amount));
  const routeAgg = new Map<string, { origin: string; destination: string; trips: number; revenue: number; costs: number }>();
  for (const t of periodTrips) {
    const key = `${t.origin.trim().toLowerCase()}→${t.destination.trim().toLowerCase()}`;
    const r = routeAgg.get(key) ?? routeAgg.set(key, { origin: t.origin.trim(), destination: t.destination.trim(), trips: 0, revenue: 0, costs: 0 }).get(key)!;
    r.trips += 1;
    r.revenue += cents(t.revenue);
    r.costs += tripCost.get(t.id) ?? 0;
  }
  const routes = [...routeAgg.values()]
    .map((r) => ({ ...r, revenue: major(r.revenue), costs: major(r.costs), profit: major(r.revenue - r.costs) }))
    .sort((a, b) => b.profit - a.profit);

  return { fleet, current, previous, tripCounts, avgTripDays, avgTripSample: durations.length, perKm, utilisation, expenseBreakdown, trend, truckProfit, routes };
}

/** All-time revenue, expenses and trip count per truck (Fleet page). Same attribution rules as truckProfit. */
export function lifetimeByTruck(trips: TripRow[], expenses: ExpenseRow[]) {
  const tripTruck = new Map(trips.map((t) => [t.id, t.truck_id]));
  const out = new Map<string, { revenue: number; expenses: number; trips: number }>();
  const get = (id: string) => out.get(id) ?? out.set(id, { revenue: 0, expenses: 0, trips: 0 }).get(id)!;
  for (const t of trips) if (t.truck_id && live(t)) {
    const a = get(t.truck_id);
    a.revenue += cents(t.revenue);
    a.trips += 1;
  }
  for (const e of expenses) {
    const id = e.truck_id ?? (e.trip_id ? tripTruck.get(e.trip_id) : null);
    if (id) get(id).expenses += cents(e.amount);
  }
  return new Map([...out].map(([id, a]) => [id, { revenue: major(a.revenue), expenses: major(a.expenses), profit: major(a.revenue - a.expenses), trips: a.trips }]));
}

/** Total of linked expenses per trip. */
export function costByTrip(expenses: ExpenseRow[]) {
  const m = new Map<string, number>();
  for (const e of expenses) if (e.trip_id) m.set(e.trip_id, (m.get(e.trip_id) ?? 0) + cents(e.amount));
  return new Map([...m].map(([k, v]) => [k, major(v)]));
}
