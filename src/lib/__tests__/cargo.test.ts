import { describe, expect, it } from "vitest";
import { at15, cargoNotes, cargoSummary, checkTrip, type CMeasurement, type CTrip } from "../cargo";

let n = 0;
const trip = (p: Partial<CTrip> = {}): CTrip => ({ id: `t${++n}`, reference: `HL-${n}`, origin: "Dar", destination: "Mbeya", status: "delivered", start_date: "2026-12-02", end_date: "2026-12-04", truck_id: "A", driver_id: "Juma", ...p });
const m = (t: CTrip, stage: "loaded" | "delivered", litres: number, p: Partial<CMeasurement> = {}): CMeasurement => ({
  id: `m${++n}`,
  trip_id: t.id,
  stage,
  product: "diesel",
  compartment: null,
  litres,
  temperature_c: null,
  litres_15c: null,
  seals: null,
  seals_intact: null,
  document_no: null,
  photo_path: null,
  source: "office",
  recorded_at: `2026-12-0${stage === "loaded" ? 2 : 4}T08:00:${String(n % 60).padStart(2, "0")}Z`,
  ...p,
});

describe("at15", () => {
  it("prefers the note's 15 °C figure, otherwise estimates from temperature and product", () => {
    expect(at15({ litres: 30000, temperature_c: 35, litres_15c: 29510, product: "diesel" })).toBe(29510);
    expect(at15({ litres: 30000, temperature_c: 35, litres_15c: null, product: "diesel" })).toBeCloseTo(30000 * (1 - 0.00083 * 20));
    expect(at15({ litres: 30000, temperature_c: 35, litres_15c: null, product: "water" })).toBeNull();
    expect(at15({ litres: 30000, temperature_c: null, litres_15c: null, product: "diesel" })).toBeNull();
  });
});

describe("checkTrip", () => {
  it("adds compartments and compares loaded with delivered against the allowance", () => {
    const t = trip();
    const c = checkTrip(t, [m(t, "loaded", 15000, { compartment: "1" }), m(t, "loaded", 15000, { compartment: "2" }), m(t, "delivered", 29700)], 0.005, 2900);
    expect(c).toMatchObject({ loaded: 30000, delivered: 29700, basis: "observed", shortage: 300, allowed: 150, excess: 150, charge: 435000, state: "over" });
    expect(c.pct).toBeCloseTo(0.01);
  });

  it("uses 15 °C volumes when both ends have them, and shows how much was just temperature", () => {
    const t = trip();
    // Loaded hot at 35 °C, delivered cool at 20 °C: the plain litres look 375 short, the 15 °C volumes don't.
    const c = checkTrip(t, [m(t, "loaded", 30000, { temperature_c: 35 }), m(t, "delivered", 29625, { temperature_c: 20 })], 0.005, null);
    expect(c.basis).toBe("15c");
    expect(Math.abs(c.shortage)).toBeLessThan(20);
    expect(c.state).toBe("within");
    expect(c.temperatureEffect).toBeGreaterThan(355);
  });

  it("falls back to plain litres when one end has no 15 °C figure", () => {
    const t = trip();
    expect(checkTrip(t, [m(t, "loaded", 30000, { temperature_c: 35 }), m(t, "delivered", 29900)], 0.005, null).basis).toBe("observed");
  });

  it("knows when a reading is missing or still on the road, and flags gains and broken seals", () => {
    const t1 = trip({ status: "in_transit", end_date: null });
    expect(checkTrip(t1, [m(t1, "loaded", 30000)], 0.005, null).state).toBe("awaiting_delivery");
    const t2 = trip();
    expect(checkTrip(t2, [m(t2, "loaded", 30000)], 0.005, null).state).toBe("no_delivery_reading");
    const t3 = trip();
    expect(checkTrip(t3, [m(t3, "delivered", 30000)], 0.005, null).state).toBe("no_loading_reading");
    const t4 = trip();
    const g = checkTrip(t4, [m(t4, "loaded", 30000), m(t4, "delivered", 30400, { seals_intact: false })], 0.005, null);
    expect(g.state).toBe("gain");
    expect(g.sealsBroken).toBe(true);
    const t5 = trip();
    expect(checkTrip(t5, [m(t5, "loaded", 30000), m(t5, "delivered", 1000, { voided_at: "x" })], 0.005, null).state).toBe("no_delivery_reading");
  });
});

describe("cargoSummary and notes", () => {
  it("totals the period, groups by driver and truck, and spots repeat shortages", () => {
    const ts = [trip(), trip(), trip({ driver_id: "Ali", truck_id: "B" }), trip({ end_date: "2026-11-01" })];
    const ms = [
      m(ts[0], "loaded", 30000), m(ts[0], "delivered", 29700),
      m(ts[1], "loaded", 30000), m(ts[1], "delivered", 29600),
      m(ts[2], "loaded", 30000), m(ts[2], "delivered", 29950),
      m(ts[3], "loaded", 30000), m(ts[3], "delivered", 20000),
    ];
    const s = cargoSummary(ts, ms, { from: "2026-12-01", to: "2026-12-31", allowance: 0.005, rate: 3000, drivers: new Map([["Juma", "Juma"], ["Ali", "Ali"]]), trucks: new Map([["A", "T 100 AAA"], ["B", "T 200 BBB"]]) });
    expect(s).toMatchObject({ trips: 3, compared: 3, loaded: 90000, shortage: 750, overCount: 2, excess: 400, charge: 1_200_000 });
    expect(s.checks[0].state).toBe("over");
    expect(s.byDriver[0]).toMatchObject({ name: "Juma", over: 2, trips: 2 });
    const notes = cargoNotes(s, 0.005).map((x) => x.text);
    expect(notes[0]).toBe("Juma was over the allowance on 2 of 2 loads, 400 L in all. A repeated pattern is worth investigating.");
    expect(notes).toContain("Truck T 100 AAA came up short on 2 loads. Check its tank, valves and seals, as well as who drove it.");
  });
});
