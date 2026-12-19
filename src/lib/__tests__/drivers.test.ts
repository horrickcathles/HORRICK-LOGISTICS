import { describe, expect, it } from "vitest";
import { grade, scorecards, teamNotes, type DDriver, type DEvent, type DTripRow } from "../drivers";
import type { Reading } from "../fuel";

let n = 0;
const drv = (id: string, p: Partial<DDriver> = {}): DDriver => ({ id, full_name: id, status: "active", license_expiry: "2028-01-01", user_id: "u", ...p });
const trip = (driver: string, p: Partial<DTripRow> = {}): DTripRow => ({
  id: `t${++n}`,
  driver_id: driver,
  truck_id: "A",
  origin: "Dar",
  destination: "Mwanza",
  status: "delivered",
  start_date: "2026-12-02",
  end_date: "2026-12-04",
  expected_arrival: "2026-12-04",
  distance_km: 1000,
  revenue: 5_000_000,
  ...p,
});
const ev = (t: DTripRow, kind: string, p: Partial<DEvent> = {}): DEvent => ({ driver_id: t.driver_id, trip_id: t.id, kind, problem: null, severity: "info", photo_path: null, created_at: "2026-12-03T08:00:00Z", ...p });
const reading = (tripId: string, kmPerL: number, usual: number, date = "2026-12-05"): Reading =>
  ({ fill: { id: `f${++n}`, truck_id: "A", trip_id: tripId, date, litres: 300, odometer_km: 1, amount: 1 }, previous: {} as never, km: kmPerL * 300, litres: 300, kmPerL, usual }) as Reading;

const P = ["2026-12-01", "2026-12-31", "2026-12-19"] as const;

describe("grade", () => {
  it("needs enough trips before grading", () => {
    expect(grade(1, 2, [0.9, 0.75])).toBe("none");
    expect(grade(0.95, 3, [0.9, 0.75])).toBe("good");
    expect(grade(0.8, 3, [0.9, 0.75])).toBe("ok");
    expect(grade(0.5, 3, [0.9, 0.75])).toBe("poor");
    expect(grade(null, 9, [0.9, 0.75])).toBe("none");
  });
});

describe("scorecards", () => {
  it("counts on-time deliveries and average days late", () => {
    const trips = [trip("Juma"), trip("Juma"), trip("Juma", { end_date: "2026-12-07" }), trip("Juma", { end_date: "2026-12-05" }), trip("Juma", { expected_arrival: null })];
    const [c] = scorecards({ drivers: [drv("Juma")], trips, events: [], submissions: [], readings: [] }, ...P);
    expect(c.delivered).toBe(5);
    expect(c.onTime).toEqual({ value: 0.5, sample: 4, grade: "poor" });
    expect(c.avgLateDays).toBe(2); // 3 days and 1 day late
    expect(c.km).toBe(5000);
  });

  it("only counts trips delivered in the period, and never cancelled ones", () => {
    const trips = [trip("Juma", { end_date: "2026-11-30" }), trip("Juma", { status: "cancelled" }), trip("Juma", { status: "in_transit", end_date: null })];
    const [c] = scorecards({ drivers: [drv("Juma")], trips, events: [], submissions: [], readings: [] }, ...P);
    expect(c.delivered).toBe(0);
    expect(c.inTransit).toBe(1);
    expect(c.started).toBe(2);
  });

  it("rates proof of delivery and road updates from the driver's own events", () => {
    const t = [trip("Juma"), trip("Juma"), trip("Juma"), trip("Juma")];
    const events = [ev(t[0], "delivered", { photo_path: "p.jpg" }), ev(t[1], "delivered", { photo_path: "q.jpg" }), ev(t[2], "started"), ev(t[2], "delivered")];
    const [c] = scorecards({ drivers: [drv("Juma")], trips: t, events, submissions: [], readings: [] }, ...P);
    expect(c.proof).toMatchObject({ value: 0.5, grade: "poor" });
    expect(c.updates).toMatchObject({ value: 0.75, grade: "ok" });
    expect(c.trips.filter((x) => x.photo)).toHaveLength(2);
  });

  it("scores fuel against each truck's own usual figure, on the driver's trips only", () => {
    const a = trip("Juma");
    const b = trip("Baraka");
    const readings = [reading(a.id, 3.3, 3), reading(a.id, 3.0, 3), reading(a.id, 2.7, 3), reading(b.id, 2.0, 2.5), reading(a.id, 1, 3, "2026-11-01")];
    const cards = scorecards({ drivers: [drv("Juma"), drv("Baraka")], trips: [a, b], events: [], submissions: [], readings }, ...P);
    const juma = cards.find((c) => c.name === "Juma")!;
    expect(juma.fuel.value).toBeCloseTo(1);
    expect(juma.fuel).toMatchObject({ sample: 3, grade: "good" });
    expect(cards.find((c) => c.name === "Baraka")!.fuel).toMatchObject({ value: 0.8, sample: 1, grade: "none" });
  });

  it("counts incidents, accidents, costs sent and licence state", () => {
    const t = trip("Juma");
    const events = [ev(t, "problem", { problem: "accident" }), ev(t, "problem", { problem: "tyre" }), ev(t, "problem", { problem: "police", created_at: "2026-11-01T00:00:00Z" })];
    const subs = [
      { driver_id: "Juma", status: "approved", amount: 1, spent_on: "2026-12-03" },
      { driver_id: "Juma", status: "rejected", amount: 1, spent_on: "2026-12-03" },
    ];
    const [c] = scorecards({ drivers: [drv("Juma", { license_expiry: "2026-12-30" })], trips: [t], events, submissions: subs, readings: [] }, ...P);
    expect(c).toMatchObject({ incidents: 2, accidents: 1, breakdowns: 1, costsSent: 2, costsRejected: 1 });
    expect(c.licence.state).toBe("soon");
  });

  it("writes team notes only from the scorecards", () => {
    const mk = (name: string, late: number, extra: Partial<DDriver> = {}) => {
      const ts = [0, 1, 2, 3].map((i) => trip(name, { end_date: i < late ? "2026-12-09" : "2026-12-04" }));
      return { d: drv(name, extra), ts };
    };
    const a = mk("Juma", 0);
    const b = mk("Neema", 3, { license_expiry: "2026-12-01", user_id: null });
    const cards = scorecards({ drivers: [a.d, b.d], trips: [...a.ts, ...b.ts], events: [ev(a.ts[0], "problem", { problem: "accident" })], submissions: [], readings: [] }, ...P);
    const notes = teamNotes(cards).map((x) => x.text);
    expect(notes).toContain("Juma has the best on-time record: 100% of 4 deliveries.");
    expect(notes).toContain("Juma reported an accident in this period.");
    expect(notes).toContain("Neema has an expired driving licence.");
    expect(notes).toContain("1 active driver is not using the driver app yet, so their trips can't be checked for updates or photos.");
  });
});
