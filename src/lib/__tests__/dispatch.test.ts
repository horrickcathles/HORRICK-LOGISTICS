import { describe, expect, it } from "vitest";
import { samePlace, suggest, type DDriver, type DTrip, type DTruck } from "../dispatch";

const today = "2026-12-19";
const trip = (p: Partial<DTrip>): DTrip => ({
  id: Math.random().toString(36).slice(2),
  truck_id: null,
  driver_id: null,
  origin: "Dar es Salaam",
  destination: "Mwanza",
  status: "planned",
  start_date: "2026-12-20",
  expected_arrival: "2026-12-22",
  end_date: null,
  ...p,
});
const truck = (id: string, p: Partial<DTruck> = {}): DTruck => ({ id, plate_number: `T ${id}`, status: "active", capacity_tonnes: 30, ...p });
const driver = (id: string, p: Partial<DDriver> = {}): DDriver => ({ id, full_name: id, status: "active", license_expiry: "2028-01-01", ...p });

describe("samePlace", () => {
  it("matches the same city written differently", () => {
    expect(samePlace("Dar es Salaam Port", "dar es salaam")).toBe(true);
    expect(samePlace("Mwanza (TZ)", "Mwanza")).toBe(true);
    expect(samePlace("Dar es Salaam", "Dodoma")).toBe(false);
    expect(samePlace("", "Dodoma")).toBe(false);
  });
});

describe("suggest", () => {
  const target = trip({ id: "target", cargo_weight_tonnes: 28 });

  it("leaves out busy, too-small, workshop and expired-paper trucks, with the reason", () => {
    const trucks = [
      truck("A"),
      truck("B"),
      truck("C", { capacity_tonnes: 20 }),
      truck("D", { status: "maintenance" }),
      truck("E", { insurance_expiry: "2026-12-01" }),
    ];
    const trips = [trip({ truck_id: "B", status: "in_transit", start_date: "2026-12-18", expected_arrival: "2026-12-21" }), target];
    const s = suggest(target, trucks, [], trips, today);
    expect(s.trucks.map((t) => t.id)).toEqual(["A"]);
    const why = Object.fromEntries(s.blockedTrucks.map((b) => [b.id, b.why]));
    expect(why.B).toMatch(/On the road/);
    expect(why.C).toMatch(/Too small: 20 t for 28 t/);
    expect(why.D).toBe("In the workshop");
    expect(why.E).toMatch(/Insurance expired/);
  });

  it("a truck booked on other dates is free; overlapping dates are not", () => {
    const trips = [
      trip({ truck_id: "A", status: "assigned", start_date: "2026-12-25", expected_arrival: "2026-12-27" }),
      trip({ truck_id: "B", status: "assigned", start_date: "2026-12-21", expected_arrival: "2026-12-23" }),
      target,
    ];
    const s = suggest(target, [truck("A"), truck("B")], [], trips, today);
    expect(s.trucks.map((t) => t.id)).toEqual(["A"]);
    expect(s.blockedTrucks[0].why).toMatch(/Booked/);
  });

  it("a truck on the road with no expected arrival counts as busy", () => {
    const trips = [trip({ truck_id: "A", status: "in_transit", start_date: "2026-12-10", expected_arrival: null }), target];
    expect(suggest(target, [truck("A")], [], trips, today).trucks).toHaveLength(0);
  });

  it("prefers the truck whose last trip ended at the pickup point, and says so", () => {
    const trips = [
      trip({ truck_id: "B", status: "delivered", origin: "Mwanza", destination: "Dar es Salaam Port", start_date: "2026-12-10", end_date: "2026-12-14" }),
      trip({ truck_id: "A", status: "delivered", origin: "Dar es Salaam", destination: "Arusha", start_date: "2026-12-10", end_date: "2026-12-12" }),
      target,
    ];
    const s = suggest(target, [truck("A"), truck("B")], [], trips, today);
    expect(s.trucks[0].id).toBe("B");
    expect(s.trucks[0].reasons).toContain("Last trip ended in Dar es Salaam Port");
  });

  it("drivers: expired licence and leave are excluded; usual driver of the truck is preferred", () => {
    const drivers = [driver("Juma"), driver("Ali"), driver("Neema", { license_expiry: "2026-11-30" }), driver("Said", { status: "on_leave" })];
    const trips = [
      trip({ truck_id: "A", driver_id: "Ali", status: "delivered", start_date: "2026-11-01", end_date: "2026-11-03" }),
      trip({ truck_id: "A", driver_id: "Ali", status: "delivered", start_date: "2026-11-10", end_date: "2026-11-12" }),
      target,
    ];
    const s = suggest(target, [truck("A")], drivers, trips, today);
    expect(s.drivers[0].id).toBe("Ali");
    expect(s.drivers[0].reasons.some((r) => r.startsWith("Has driven T A 2×"))).toBe(true);
    expect(s.blockedDrivers.map((b) => b.id).sort()).toEqual(["Neema", "Said"]);
  });

  it("a driver already on the road is not suggested", () => {
    const trips = [trip({ driver_id: "Juma", status: "delayed", start_date: "2026-12-15", expected_arrival: "2026-12-18" }), target];
    const s = suggest(target, [], [driver("Juma")], trips, today);
    expect(s.drivers).toHaveLength(0);
    expect(s.blockedDrivers[0].why).toMatch(/On the road to Mwanza/);
  });
});
