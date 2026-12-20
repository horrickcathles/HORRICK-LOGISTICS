import { describe, expect, it } from "vitest";
import { change, computeOverview, moneyFor, receivables, type ExpenseRow, type TripRow } from "../metrics";
import { resolvePeriod } from "../period";

const today = "2026-12-18";
const period = resolvePeriod({ period: "month" }, today);

const trucks = [
  { id: "A", plate_number: "T 100 AAA", status: "active" },
  { id: "B", plate_number: "T 200 BBB", status: "active" },
  { id: "C", plate_number: "T 300 CCC", status: "maintenance" },
  { id: "D", plate_number: "T 400 DDD", status: "inactive" },
];

const trip = (p: Partial<TripRow> & { id: string }): TripRow => ({
  truck_id: "A", origin: "Dar es Salaam", destination: "Mbeya", distance_km: null,
  start_date: "2026-12-02", end_date: null, status: "delivered", revenue: 0, ...p,
});

const trips: TripRow[] = [
  trip({ id: "t1", truck_id: "A", revenue: "4500000.50", distance_km: 830, start_date: "2026-12-02", end_date: "2026-12-04" }),
  trip({ id: "t2", truck_id: "B", revenue: 3000000, destination: "Tunduma", distance_km: 950, start_date: "2026-12-10", end_date: null, status: "in_transit" }),
  trip({ id: "t3", truck_id: "A", revenue: 9999999, start_date: "2026-12-05", status: "cancelled" }), // excluded
  trip({ id: "t4", truck_id: "B", revenue: 2000000, start_date: "2026-11-20", end_date: "2026-11-22" }), // previous month
  trip({ id: "t5", truck_id: "A", revenue: 1000000, start_date: "2026-12-12", status: "planned" }), // not left yet: not revenue, not started
];

const exp = (p: Partial<ExpenseRow>): ExpenseRow => ({ truck_id: null, trip_id: null, category: "other", amount: 0, expense_date: "2026-12-03", ...p });
const expenses: ExpenseRow[] = [
  exp({ trip_id: "t1", category: "fuel", amount: "1200000.25" }), // truck via trip
  exp({ truck_id: "B", trip_id: "t2", category: "fuel", amount: 900000 }),
  exp({ truck_id: "A", category: "repairs", amount: 300000 }),
  exp({ category: "permits", amount: 100000 }), // overhead, no truck
  exp({ truck_id: "B", trip_id: "t4", category: "fuel", amount: 700000, expense_date: "2026-11-21" }), // previous month
];
// t1 also had a toll paid before the month started: counts for route/per-km, not for this month's expenses
const tripLinkedExpenses = [...expenses.filter((e) => e.trip_id && ["t1", "t2", "t5"].includes(e.trip_id)), exp({ trip_id: "t1", category: "tolls", amount: 50000, expense_date: "2026-11-30" })];

const o = computeOverview({ trucks, trips, expenses, tripLinkedExpenses, period, today });

describe("money", () => {
  it("revenue = trips that left in the period (not cancelled, not still planned), exact to the cent", () => {
    expect(o.current.revenue).toBe(7500000.5);
  });
  it("expenses = every expense dated in the period, once", () => {
    expect(o.current.expenses).toBe(2500000.25);
  });
  it("profit and margin follow from revenue and expenses", () => {
    expect(o.current.profit).toBe(5000000.25);
    expect(o.current.margin).toBeCloseTo(5000000.25 / 7500000.5, 10);
  });
  it("fuel is the fuel category only", () => {
    expect(o.current.fuel).toBe(2100000.25);
  });
  it("previous period is computed with the same rules", () => {
    expect(o.previous).toMatchObject({ revenue: 2000000, expenses: 700000, profit: 1300000 });
  });
  it("margin is null without revenue, change is null without a baseline", () => {
    expect(moneyFor([], expenses, "2026-12-01", "2026-12-31").margin).toBeNull();
    expect(change(10, 0)).toBeNull();
    expect(change(150, 100)).toBeCloseTo(0.5);
  });
  it("cents arithmetic avoids float drift", () => {
    const many = Array.from({ length: 10 }, () => exp({ amount: "0.10" }));
    expect(moneyFor([], many, "2026-12-01", "2026-12-31").expenses).toBe(1);
  });
});

describe("fleet & trips", () => {
  it("snapshot counts", () => {
    expect(o.fleet).toEqual({ total: 4, active: 2, maintenance: 1, inactive: 1, onTrip: 1, available: 1 });
  });
  it("trip counts", () => {
    expect(o.tripCounts).toEqual({ inTransit: 1, delayed: 0, planned: 1, started: 2, completed: 1, cancelled: 1 });
  });
  it("average duration counts both days", () => {
    expect(o.avgTripDays).toBe(3);
  });
});

describe("per km", () => {
  it("only trips with a distance, with all their linked costs", () => {
    expect(o.perKm.km).toBe(1780);
    expect(o.perKm.tripsWithDistance).toBe(2);
    expect(o.perKm.revenuePerKm).toBeCloseTo(7500000.5 / 1780, 6);
    expect(o.perKm.costPerKm).toBeCloseTo((1200000.25 + 900000 + 50000) / 1780, 6);
  });
});

describe("utilisation", () => {
  it("busy truck-days over available truck-days up to today", () => {
    // A: 2–4 Dec (3 days). B: 10–18 Dec in transit (9 days). Countable trucks A,B,C × 18 days = 54.
    expect(o.utilisation.busyDays).toBe(12);
    expect(o.utilisation.availableDays).toBe(54);
    expect(o.utilisation.pct).toBeCloseTo(12 / 54);
  });
  it("is unknown for a period entirely in the future", () => {
    const future = resolvePeriod({ period: "custom", from: "2027-02-01", to: "2027-02-10" }, today);
    expect(computeOverview({ trucks, trips, expenses, tripLinkedExpenses, period: future, today }).utilisation.pct).toBeNull();
  });
});

describe("breakdowns", () => {
  it("truck profit attributes trip-linked expenses to the trip's truck", () => {
    const a = o.truckProfit.find((t) => t.id === "A")!;
    expect(a).toMatchObject({ revenue: 4500000.5, expenses: 1500000.25, profit: 3000000.25, trips: 1 });
    const b = o.truckProfit.find((t) => t.id === "B")!;
    expect(b).toMatchObject({ revenue: 3000000, expenses: 900000, profit: 2100000 });
    expect(o.truckProfit[0].id).toBe("A");
  });
  it("route profit uses all costs linked to the route's trips", () => {
    const r = o.routes.find((x) => x.destination === "Mbeya")!;
    expect(r).toMatchObject({ trips: 1, revenue: 4500000.5, costs: 1250000.25 });
  });
  it("expense breakdown is sorted largest first and totals the period", () => {
    expect(o.expenseBreakdown[0].category).toBe("fuel");
    expect(o.expenseBreakdown.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(o.current.expenses, 2);
  });
  it("trend covers six months ending in the period", () => {
    expect(o.trend.map((t) => t.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(o.trend[5].revenue).toBe(o.current.revenue);
    expect(o.trend[4].profit).toBe(1300000);
  });
  it("truck filter narrows money but not the fleet snapshot", () => {
    const f = computeOverview({ trucks, trips, expenses, tripLinkedExpenses, period, today, truckFilter: "B" });
    expect(f.current).toMatchObject({ revenue: 3000000, expenses: 900000 });
    expect(f.fleet.total).toBe(4);
  });
});

describe("phase 2", () => {
  const t2: TripRow[] = [
    trip({ id: "a", end_date: "2026-12-04", expected_arrival: "2026-12-05" }), // early
    trip({ id: "b", end_date: "2026-12-06", expected_arrival: "2026-12-06" }), // on the day
    trip({ id: "c", end_date: "2026-12-09", expected_arrival: "2026-12-07" }), // late
    trip({ id: "d", end_date: "2026-12-09" }), // no ETA: left out of on-time
    trip({ id: "e", status: "in_transit", expected_arrival: "2026-12-15" }), // overdue on the road
    trip({ id: "f", status: "delayed", truck_id: "B" }),
    trip({ id: "g", status: "in_transit", expected_arrival: "2026-12-30" }),
  ];
  const p2 = computeOverview({ trucks: [...trucks, { id: "Z", plate_number: "OLD", status: "active", archived_at: "2026-01-01" }], trips: t2, expenses: [], tripLinkedExpenses: [], period, today });
  it("on-time % only counts trips with an expected arrival", () => {
    expect(p2.onTime).toEqual({ pct: 2 / 3, sample: 3 });
  });
  it("delayed = marked delayed + in transit past ETA", () => {
    expect(p2.tripCounts.delayed).toBe(2);
    expect(p2.tripCounts.inTransit).toBe(3);
  });
  it("archived trucks are not part of the fleet", () => {
    expect(p2.fleet.total).toBe(4);
  });
  it("receivables convert foreign invoices and skip paid/void", () => {
    const r = receivables(
      [
        { balance: "1000000", state: "overdue", currency: "TZS", fx_rate: null, due_date: "2026-11-30" },
        { balance: 100, state: "unpaid", currency: "USD", fx_rate: "2650", due_date: "2027-01-10" },
        { balance: 500, state: "paid", currency: "TZS", fx_rate: null, due_date: "2026-11-01" },
        { balance: 900, state: "void", currency: "TZS", fx_rate: null, due_date: "2026-11-01" },
      ],
      "TZS",
    );
    expect(r).toEqual({ outstanding: 1265000, overdue: 1000000, overdueCount: 1, openCount: 2 });
  });
});
