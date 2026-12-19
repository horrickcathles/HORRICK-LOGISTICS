import { describe, expect, it } from "vitest";
import { ageing, bucketFor, comparable, byCustomer, byTruck, cashFlow, daysToPay, highlights, months, pnl, statement, unbilled, yearBefore, type FInput, type FInvoice, type FTrip } from "../finance";
import { moneyFor, type ExpenseRow } from "../metrics";

let n = 0;
const trip = (p: Partial<FTrip>): FTrip => ({
  id: `t${++n}`,
  truck_id: "A",
  customer_id: "C1",
  client_name: null,
  origin: "Dar es Salaam",
  destination: "Mwanza",
  distance_km: 1150,
  start_date: "2026-12-05",
  end_date: "2026-12-07",
  status: "delivered",
  revenue: 5_000_000,
  ...p,
});
const exp = (p: Partial<ExpenseRow>): ExpenseRow => ({ truck_id: "A", trip_id: null, category: "fuel", amount: 1_000_000, expense_date: "2026-12-06", ...p });
const inv = (p: Partial<FInvoice>): FInvoice => ({
  id: `i${++n}`,
  number: null,
  customer_id: "C1",
  issue_date: "2026-12-08",
  due_date: "2026-12-31",
  currency: "TZS",
  fx_rate: null,
  status: "issued",
  total: 5_000_000,
  paid: 0,
  balance: 5_000_000,
  ...p,
});
const base = (p: Partial<FInput> = {}): FInput => ({
  trips: [],
  expenses: [],
  invoices: [],
  payments: [],
  invoicedTripIds: new Set(),
  trucks: [
    { id: "A", plate_number: "T 100 AAA" },
    { id: "B", plate_number: "T 200 BBB" },
  ],
  customers: [
    { id: "C1", name: "Dangote" },
    { id: "C2", name: "Bakhresa" },
  ],
  currency: "TZS",
  ...p,
});

describe("pnl", () => {
  it("agrees with the metrics engine that drives the Executive Overview", () => {
    const trips = [trip({}), trip({ status: "cancelled" }), trip({ start_date: "2026-11-30" }), trip({ revenue: "1234.56" })];
    const expenses = [exp({}), exp({ category: "tolls", amount: "0.10" }), exp({ category: "tolls", amount: "0.20" }), exp({ expense_date: "2027-01-01" })];
    const a = pnl(trips, expenses, "2026-12-01", "2026-12-31");
    const b = moneyFor(trips, expenses, "2026-12-01", "2026-12-31");
    expect(a.revenue).toBe(b.revenue);
    expect(a.expenses).toBe(b.expenses);
    expect(a.profit).toBe(b.profit);
    expect(a.margin).toBe(b.margin);
    expect(a.lines).toEqual([
      { category: "fuel", amount: 1_000_000 },
      { category: "tolls", amount: 0.3 }, // cents, not floating point
    ]);
  });
});

describe("statement", () => {
  it("compares with the previous period and the same dates last year", () => {
    const input = base({
      trips: [trip({}), trip({ start_date: "2026-11-10", revenue: 4_000_000 }), trip({ start_date: "2025-12-10", revenue: 3_000_000 })],
      expenses: [exp({ amount: 2_000_000 }), exp({ expense_date: "2026-11-10", amount: 1_000_000 }), exp({ expense_date: "2025-12-10", category: "repairs", amount: 500_000 })],
    });
    const s = statement(input, "2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30");
    expect(s.current.profit).toBe(3_000_000);
    expect(s.previous.profit).toBe(3_000_000);
    expect(s.lastYear).toMatchObject({ revenue: 3_000_000, expenses: 500_000 });
    expect(s.rows.find((r) => r.category === "fuel")).toMatchObject({ current: 2_000_000, previous: 1_000_000, change: 1, share: 1 });
    expect(s.rows.find((r) => r.category === "repairs")).toMatchObject({ current: 0, lastYear: 500_000 });
  });

  it("handles 29 February when looking a year back", () => {
    expect(yearBefore("2028-02-29")).toBe("2027-02-28");
    expect(yearBefore("2026-12-31")).toBe("2025-12-31");
  });
});

describe("cashFlow", () => {
  it("counts invoices issued, payments received (in company currency) and expenses spent", () => {
    const usd = inv({ currency: "USD", fx_rate: 2500, total: 1000, balance: 400, issue_date: "2026-12-02" });
    const input = base({
      invoices: [inv({}), usd, inv({ status: "draft" }), inv({ status: "void" }), inv({ issue_date: "2026-11-20" })],
      payments: [
        { invoice_id: usd.id, amount: 600, paid_on: "2026-12-10" },
        { invoice_id: "missing", amount: 99, paid_on: "2026-12-10" },
      ],
      expenses: [exp({ amount: 1_200_000 })],
    });
    const c = cashFlow(input, "2026-12-01", "2026-12-31");
    expect(c.invoiced).toBe(5_000_000 + 2_500_000);
    expect(c.collected).toBe(1_500_000);
    expect(c.spent).toBe(1_200_000);
    expect(c.netCash).toBe(300_000);
    expect(c.collectionRate).toBeCloseTo(0.2);
  });
});

describe("ageing", () => {
  it("puts open balances in buckets by days past due", () => {
    expect(bucketFor("2026-12-19", "2026-12-19")).toBe("Not due yet");
    expect(bucketFor("2026-12-18", "2026-12-19")).toBe("1–30 days late");
    expect(bucketFor("2026-11-19", "2026-12-19")).toBe("1–30 days late");
    expect(bucketFor("2026-11-18", "2026-12-19")).toBe("31–60 days late");
    expect(bucketFor("2026-08-01", "2026-12-19")).toBe("Over 90 days late");
  });

  it("totals by bucket and by customer, biggest first, leaving out paid, draft and void invoices", () => {
    const input = base({
      invoices: [
        inv({ due_date: "2026-12-30", balance: 1_000_000 }),
        inv({ due_date: "2026-10-01", balance: 2_000_000 }),
        inv({ customer_id: "C2", due_date: "2026-12-01", balance: 500_000 }),
        inv({ balance: 0 }),
        inv({ status: "draft" }),
        inv({ status: "void" }),
      ],
    });
    const a = ageing(input, "2026-12-19");
    expect(a.total).toBe(3_500_000);
    expect(a.buckets.map((b) => b.amount)).toEqual([1_000_000, 500_000, 0, 2_000_000, 0]);
    expect(a.customers[0]).toMatchObject({ name: "Dangote", total: 3_000_000, invoices: 2, oldest: "2026-10-01" });
  });
});

describe("daysToPay", () => {
  it("is weighted by amount", () => {
    const a = inv({ issue_date: "2026-12-01" });
    const b = inv({ issue_date: "2026-12-01" });
    const input = base({
      invoices: [a, b],
      payments: [
        { invoice_id: a.id, amount: 3_000_000, paid_on: "2026-12-11" }, // 10 days
        { invoice_id: b.id, amount: 1_000_000, paid_on: "2026-12-31" }, // 30 days
      ],
    });
    expect(daysToPay(input, "2026-01-01", "2026-12-31")).toBe(15);
  });
});

describe("unbilled", () => {
  it("lists delivered trips with revenue that are not on an invoice, oldest first", () => {
    const a = trip({ end_date: "2026-12-01" });
    const b = trip({ end_date: "2026-12-15", customer_id: null, client_name: "Walk-in" });
    const billed = trip({});
    const input = base({ trips: [a, b, billed, trip({ status: "in_transit" }), trip({ revenue: 0 })], invoicedTripIds: new Set([billed.id]) });
    const u = unbilled(input, "2026-12-19");
    expect(u.total).toBe(10_000_000);
    expect(u.trips.map((t) => [t.customer, t.days])).toEqual([
      ["Dangote", 18],
      ["Walk-in", 4],
    ]);
  });
});

describe("byTruck and byCustomer", () => {
  it("attributes expenses to a truck directly or through its trip, and splits fuel from other costs", () => {
    const t1 = trip({ truck_id: "A" });
    const input = base({
      trips: [t1, trip({ truck_id: "B", revenue: 1_000_000, distance_km: 500 })],
      expenses: [exp({ truck_id: null, trip_id: t1.id, amount: 1_500_000 }), exp({ truck_id: "A", category: "repairs", amount: 500_000 }), exp({ truck_id: "B", category: "tyres", amount: 2_000_000 })],
    });
    const rows = byTruck(input, "2026-12-01", "2026-12-31");
    expect(rows[0]).toMatchObject({ plate: "T 100 AAA", revenue: 5_000_000, fuel: 1_500_000, other: 500_000, profit: 3_000_000 });
    expect(rows[0].profitPerKm).toBeCloseTo(3_000_000 / 1150);
    expect(rows[1]).toMatchObject({ plate: "T 200 BBB", profit: -1_000_000 });
  });

  it("joins trips, invoices and payments per customer", () => {
    const i = inv({ balance: 2_000_000 });
    const input = base({
      trips: [trip({}), trip({ customer_id: "C2", revenue: 5_000_000 }), trip({ customer_id: null, client_name: "Walk-in", revenue: 0 })],
      invoices: [i],
      payments: [{ invoice_id: i.id, amount: 3_000_000, paid_on: "2026-12-12" }],
    });
    const rows = byCustomer(input, "2026-12-01", "2026-12-31");
    const d = rows.find((r) => r.name === "Dangote")!;
    expect(d).toMatchObject({ revenue: 5_000_000, trips: 1, invoiced: 5_000_000, collected: 3_000_000, owed: 2_000_000, share: 0.5 });
    expect(rows.find((r) => r.name === "Walk-in")).toBeUndefined();
  });
});

describe("months and highlights", () => {
  it("builds 12 months ending with the period's month", () => {
    const m = months(base({ trips: [trip({})], expenses: [exp({})] }), "2026-12-31");
    expect(m).toHaveLength(12);
    expect(m[0].month).toBe("2026-01");
    expect(m[11]).toMatchObject({ month: "2026-12", revenue: 5_000_000, expenses: 1_000_000, fuel: 1_000_000 });
  });

  it("writes plain observations only from the figures", () => {
    const input = base({
      trips: [trip({}), trip({ start_date: "2026-11-10" }), trip({ truck_id: "B", revenue: 100_000 })],
      expenses: [exp({ amount: 3_000_000 }), exp({ expense_date: "2026-11-10", amount: 1_000_000 }), exp({ truck_id: "B", category: "repairs", amount: 900_000 })],
      invoices: [inv({ due_date: "2026-09-01" })],
    });
    const s = statement(input, "2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30");
    const h = highlights(s, cashFlow(input, "2026-12-01", "2026-12-31"), byTruck(input, "2026-12-01", "2026-12-31"), ageing(input, "2026-12-19"), unbilled(input, "2026-12-19"), "TZS");
    const text = h.map((x) => x.text);
    expect(text).toContain("Operating profit is down 70% on the previous period: TZS 1,200,000 against TZS 4,000,000.");
    expect(text).toContain("Fuel costs rose 200% to TZS 3,000,000, the biggest increase of any cost.");
    expect(text).toContain("T 200 BBB lost money in this period: TZS 800,000.");
    expect(text).toContain("TZS 5,000,000 has been owed for more than 60 days past due.");
    expect(text).toContain("None of what was invoiced in this period has been collected yet.");
  });
});

describe("comparable", () => {
  const month = { from: "2026-12-01", to: "2026-12-31", prevFrom: "2026-11-01", prevTo: "2026-11-30" };
  it("cuts a period still running at today, and the previous one to the same number of days", () => {
    expect(comparable(month, "2026-12-19")).toEqual({ from: "2026-12-01", to: "2026-12-19", prevFrom: "2026-11-01", prevTo: "2026-11-19", partial: true });
  });
  it("never runs past the end of a shorter previous period", () => {
    expect(comparable({ from: "2026-03-01", to: "2026-03-31", prevFrom: "2026-02-01", prevTo: "2026-02-28" }, "2026-03-30").prevTo).toBe("2026-02-28");
  });
  it("leaves finished periods alone", () => {
    expect(comparable(month, "2027-01-05").partial).toBe(false);
  });
});
