import { describe, expect, it } from "vitest";
import { fuelReport, inBase, median, readingsFor, type FuelRecord } from "../fuel";

let n = 0;
const fill = (p: Partial<FuelRecord>): FuelRecord => ({
  id: `f${String(++n).padStart(3, "0")}`,
  truck_id: "A",
  trip_id: null,
  date: "2026-12-01",
  litres: 300,
  odometer_km: null,
  amount: 300 * 3000,
  currency: "TZS",
  ...p,
});

/** A truck doing 3 km/L: 900 km per 300 L fill, at 3,000 TZS/L. */
function steady(truck: string, startOdo: number, dates: string[]) {
  return dates.map((date, i) => fill({ truck_id: truck, date, odometer_km: startOdo + i * 900 }));
}

const trucks = [
  { id: "A", plate_number: "T 100 AAA" },
  { id: "B", plate_number: "T 200 BBB" },
];
const opts = { from: "2026-12-01", to: "2026-12-31", currency: "TZS" };

describe("median", () => {
  it("handles odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("inBase", () => {
  it("converts foreign amounts with their rate and refuses ones without", () => {
    expect(inBase(fill({ amount: 100, currency: "USD", fx_rate: 2500 }), "TZS")).toBe(250000);
    expect(inBase(fill({ amount: 100, currency: "USD", fx_rate: null }), "TZS")).toBeNull();
    expect(inBase(fill({ amount: 100, currency: "TZS" }), "TZS")).toBe(100);
  });
});

describe("readingsFor", () => {
  it("computes km per litre full-to-full: distance since the previous fill ÷ litres at this fill", () => {
    const { readings } = readingsFor(steady("A", 10000, ["2026-12-01", "2026-12-04", "2026-12-07"]));
    expect(readings).toHaveLength(2);
    expect(readings[0].km).toBe(900);
    expect(readings[0].kmPerL).toBe(3);
  });

  it("orders fills by date then odometer, whatever order they arrive in", () => {
    const f = steady("A", 10000, ["2026-12-01", "2026-12-04", "2026-12-07"]).reverse();
    expect(readingsFor(f).readings.map((r) => r.km)).toEqual([900, 900]);
  });

  it("starts a fresh chain after fuel that went in without an odometer reading", () => {
    const f = [
      fill({ date: "2026-12-01", odometer_km: 1000 }),
      fill({ date: "2026-12-02", odometer_km: null }), // 300 L in, distance unknown
      fill({ date: "2026-12-03", odometer_km: 2800 }),
      fill({ date: "2026-12-04", odometer_km: 3700 }),
    ];
    const { readings } = readingsFor(f);
    // 1,800 km on 300 L would wrongly read 6 km/L; only the last stretch counts.
    expect(readings.map((r) => r.km)).toEqual([900]);
  });

  it("skips the distance into a fill that has no litres, but keeps its odometer for the next one", () => {
    const f = [
      fill({ date: "2026-12-01", odometer_km: 1000 }),
      fill({ date: "2026-12-02", odometer_km: 1900, litres: null }),
      fill({ date: "2026-12-03", odometer_km: 2800 }),
    ];
    const { readings } = readingsFor(f);
    expect(readings).toHaveLength(1);
    expect(readings[0].km).toBe(900);
  });

  it("flags an odometer that goes backwards and keeps the higher reading as reference", () => {
    const f = [fill({ date: "2026-12-01", odometer_km: 5000 }), fill({ date: "2026-12-02", odometer_km: 4000 }), fill({ date: "2026-12-03", odometer_km: 5900 })];
    const { readings, problems } = readingsFor(f);
    expect(problems.map((p) => p.kind)).toEqual(["odometer_backwards"]);
    expect(readings[0].km).toBe(900);
  });

  it("leaves out gaps longer than a tank and says a fill is probably missing", () => {
    const f = [fill({ date: "2026-12-01", odometer_km: 1000 }), fill({ date: "2026-12-09", odometer_km: 6000 })];
    const { readings, problems } = readingsFor(f);
    expect(readings).toHaveLength(0);
    expect(problems[0].kind).toBe("missed_fill");
  });

  it("ignores impossible readings (typing mistakes)", () => {
    const f = [fill({ date: "2026-12-01", odometer_km: 1000 }), fill({ date: "2026-12-02", odometer_km: 1900, litres: 3 })];
    expect(readingsFor(f).readings).toHaveLength(0);
  });

  it("gives each reading the truck's usual figure without itself, once there are enough others", () => {
    const { readings } = readingsFor(steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]));
    expect(readings[0].usual).toBe(3);
    expect(readingsFor(steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03"])).readings[0].usual).toBeNull();
  });
});

describe("fuelReport", () => {
  it("raises a low-efficiency warning with the extra litres and their cost", () => {
    const f = [...steady("A", 10000, ["2026-12-01", "2026-12-03", "2026-12-05", "2026-12-07", "2026-12-09"])];
    // Next stretch: 900 km but 450 L → 2 km/L instead of 3. Usual need is 300 L, so 150 L extra.
    f.push(fill({ date: "2026-12-11", odometer_km: 10000 + 5 * 900, litres: 450, amount: 450 * 3000 }));
    const r = fuelReport(f, trucks, opts);
    const w = r.warnings.find((x) => x.kind === "low_efficiency")!;
    expect(w.severity).toBe("medium"); // 2 km/L against 3: below 80%, above 65%
    expect(w.title).toBe("Used 50% more fuel than usual"); // 450 L where 300 L would do
    expect(w.extraLitres).toBeCloseTo(150);
    expect(w.extraCost).toBeCloseTo(450000);
    expect(w.records.map((x) => x.date)).toEqual(["2026-12-11", "2026-12-09"]);
    expect(r.extraLitres).toBeCloseTo(150);
    expect(r.extraCost).toBe(450000);
  });

  it("marks very poor readings as high priority, and stays quiet for normal variation", () => {
    const f = steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    f.push(fill({ date: "2026-12-06", odometer_km: 4500, litres: 600 })); // 1.5 km/L
    f.push(fill({ date: "2026-12-07", odometer_km: 5400, litres: 330 })); // 2.73 km/L, 9% worse: fine
    const w = fuelReport(f, trucks, opts).warnings.filter((x) => x.kind === "low_efficiency");
    expect(w).toHaveLength(1);
    expect(w[0].severity).toBe("high");
  });

  it("compares each truck only with itself", () => {
    // B always does 2 km/L: that is normal for B, so no warning.
    const b = [0, 1, 2, 3, 4, 5].map((i) => fill({ truck_id: "B", date: `2026-12-0${i + 1}`, odometer_km: i * 600 }));
    const r = fuelReport([...steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]), ...b], trucks, opts);
    expect(r.warnings.filter((x) => x.kind === "low_efficiency")).toHaveLength(0);
    const rowB = r.trucks.find((t) => t.truck_id === "B")!;
    expect(rowB.kmPerL).toBe(2);
    expect(rowB.vsUsual).toBe(0);
  });

  it("flags a price well above the company's usual price", () => {
    const f = steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    f.push(fill({ date: "2026-12-06", odometer_km: 4500, litres: 300, amount: 300 * 3600, vendor: "Highway Station" })); // +20%
    const w = fuelReport(f, trucks, opts).warnings.find((x) => x.kind === "price")!;
    expect(w.title).toContain("20%");
    expect(w.extraCost).toBeCloseTo(300 * 600);
    expect(w.reason).toContain("Highway Station");
  });

  it("flags unusually large fills and two fills close together", () => {
    const f = steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    f.push(fill({ date: "2026-12-05", odometer_km: 2800, litres: 600, amount: 600 * 3000 }));
    f.push(fill({ date: "2026-12-05", odometer_km: 2850, litres: 100, amount: 100 * 3000 }));
    const kinds = fuelReport(f, trucks, opts).warnings.map((x) => x.kind);
    expect(kinds).toContain("big_fill");
    expect(kinds).toContain("close_fills");
  });

  it("only reports warnings and totals inside the period, but learns the usual figure from all history", () => {
    const f = steady("A", 0, ["2026-11-01", "2026-11-05", "2026-11-10", "2026-11-15", "2026-11-20"]);
    f.push(fill({ date: "2026-12-02", odometer_km: 4500, litres: 450, amount: 450 * 3000 }));
    const r = fuelReport(f, trucks, opts);
    expect(r.fills).toBe(1);
    expect(r.spend).toBe(1350000);
    expect(r.warnings.map((w) => w.kind)).toEqual(["low_efficiency"]);
    expect(r.months.at(-1)).toMatchObject({ month: "2026-12", litres: 450 });
    expect(r.months.at(-2)?.kmPerL).toBe(3);
  });

  it("works out fleet km/L, cost per km, price per litre and data coverage", () => {
    const f = steady("A", 0, ["2026-12-01", "2026-12-02", "2026-12-03"]);
    f.push(fill({ date: "2026-12-04", odometer_km: null })); // can't be checked
    const r = fuelReport(f, trucks, opts);
    expect(r.km).toBe(1800);
    expect(r.kmPerL).toBe(3);
    expect(r.costPerKm).toBe(1000); // 3,000 TZS/L ÷ 3 km/L
    expect(r.pricePerL).toBe(3000);
    expect(r.coverage).toBe(0.75);
  });

  it("returns an empty report when there is no fuel", () => {
    const r = fuelReport([], trucks, opts);
    expect(r).toMatchObject({ spend: 0, litres: 0, kmPerL: null, coverage: null, warnings: [], trucks: [] });
    expect(r.months).toHaveLength(6);
  });

  it("joins several low readings of one truck into one sustained-drop warning", () => {
    const f = steady("A", 10000, ["2026-11-01", "2026-11-04", "2026-11-07", "2026-11-10", "2026-11-13"]);
    f.push(fill({ date: "2026-12-02", odometer_km: 10000 + 5 * 900, litres: 450, amount: 450 * 3000 }));
    f.push(fill({ date: "2026-12-05", odometer_km: 10000 + 6 * 900, litres: 450, amount: 450 * 3000 }));
    const w = fuelReport(f, trucks, opts).warnings.filter((x) => x.kind === "low_efficiency");
    expect(w).toHaveLength(1);
    expect(w[0].title).toBe("Fuel use up 50% across 2 fills");
    expect(w[0].extraLitres).toBeCloseTo(300);
    expect(w[0].extraCost).toBeCloseTo(900000);
    expect(w[0].records.map((x) => x.date)).toEqual(["2026-12-05", "2026-12-02", "2026-11-13"]);
  });
});
