/**
 * Dispatch suggestions: which truck and which driver fit a trip best.
 *
 * Transparent rules, not a black box. Every suggestion lists its reasons, and
 * anything that rules a truck or driver out (busy, too small, expired papers,
 * expired licence) is shown too. Location means "where their last trip
 * ended", taken from trip records, not GPS. Tested in __tests__/dispatch.test.ts.
 */

import { addDays } from "./period";

export type DTrip = {
  id: string;
  truck_id: string | null;
  driver_id: string | null;
  origin: string;
  destination: string;
  status: string;
  start_date: string;
  expected_arrival: string | null;
  end_date: string | null;
  cargo_weight_tonnes?: number | string | null;
};
export type DTruck = {
  id: string;
  plate_number: string;
  status: string;
  capacity_tonnes: number | string | null;
  insurance_expiry?: string | null;
  road_licence_expiry?: string | null;
  inspection_expiry?: string | null;
};
export type DDriver = { id: string; full_name: string; status: string; license_expiry: string | null; user_id?: string | null };

export type Suggestion = { id: string; label: string; score: number; reasons: string[] };
export type Blocked = { id: string; label: string; why: string };
export type Suggestions = { trucks: Suggestion[]; drivers: Suggestion[]; blockedTrucks: Blocked[]; blockedDrivers: Blocked[] };

const MOVING = ["in_transit", "delayed"];
const BOOKED = ["assigned", "ready", "planned"];

/** "Dar es Salaam Port" ≈ "dar es salaam"; "Mwanza (TZ)" ≈ "mwanza". */
export function samePlace(a: string, b: string): boolean {
  const n = (s: string) =>
    s
      .toLowerCase()
      .replace(/\(.*?\)/g, "")
      .replace(/\b(port|city|town|depot|yard|icd|terminal|region)\b/g, "")
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const x = n(a);
  const y = n(b);
  return !!x && !!y && (x === y || x.startsWith(y + " ") || y.startsWith(x + " "));
}

/** The days a trip occupies its truck and driver. Trips on the road with no expected arrival stay busy. */
function window(t: DTrip, today: string): [string, string] {
  const start = t.start_date;
  if (MOVING.includes(t.status)) return [start < today ? start : today, t.expected_arrival && t.expected_arrival >= today ? t.expected_arrival : addDays(today, 365)];
  return [start, t.expected_arrival && t.expected_arrival >= start ? t.expected_arrival : start];
}
const overlaps = (a: [string, string], b: [string, string]) => a[0] <= b[1] && b[0] <= a[1];
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function suggest(trip: DTrip, trucks: DTruck[], drivers: DDriver[], allTrips: DTrip[], today: string): Suggestions {
  const target = window({ ...trip, status: "planned" }, today);
  const others = allTrips.filter((t) => t.id !== trip.id && t.status !== "cancelled");
  const monthAgo = addDays(today, -30);

  const busyWith = (key: "truck_id" | "driver_id", id: string) =>
    others.find((t) => t[key] === id && (MOVING.includes(t.status) || BOOKED.includes(t.status)) && overlaps(window(t, today), target));

  const lastEnd = (key: "truck_id" | "driver_id", id: string) =>
    others
      .filter((t) => t[key] === id && t.status === "delivered")
      .sort((a, b) => (b.end_date ?? b.start_date).localeCompare(a.end_date ?? a.start_date))[0];

  const routeCount = (key: "truck_id" | "driver_id", id: string) =>
    others.filter((t) => t[key] === id && t.status === "delivered" && samePlace(t.origin, trip.origin) && samePlace(t.destination, trip.destination)).length;

  const recentTrips = (key: "truck_id" | "driver_id", id: string) => others.filter((t) => t[key] === id && t.start_date >= monthAgo).length;

  /* Trucks */
  const weight = Number(trip.cargo_weight_tonnes) || 0;
  const blockedTrucks: Blocked[] = [];
  const truckList: Suggestion[] = [];
  const busiest = Math.max(1, ...trucks.map((t) => recentTrips("truck_id", t.id)));

  for (const t of trucks) {
    const label = t.plate_number;
    if (t.status !== "active") {
      blockedTrucks.push({ id: t.id, label, why: t.status === "maintenance" ? "In the workshop" : "Inactive" });
      continue;
    }
    const busy = busyWith("truck_id", t.id);
    if (busy) {
      blockedTrucks.push({ id: t.id, label, why: MOVING.includes(busy.status) ? `On the road to ${busy.destination}` : `Booked ${short(busy.start_date)} (${busy.origin} → ${busy.destination})` });
      continue;
    }
    const cap = Number(t.capacity_tonnes) || 0;
    if (weight && cap && cap < weight) {
      blockedTrucks.push({ id: t.id, label, why: `Too small: ${cap} t for ${weight} t` });
      continue;
    }
    const expired = (
      [
        ["Insurance", t.insurance_expiry],
        ["Road licence", t.road_licence_expiry],
        ["Inspection", t.inspection_expiry],
      ] as const
    ).find(([, d]) => d && d < trip.start_date);
    if (expired) {
      blockedTrucks.push({ id: t.id, label, why: `${expired[0]} expired ${short(expired[1]!)}` });
      continue;
    }

    let score = 50;
    const reasons = ["Free on these dates"];
    if (weight && cap) {
      score += 10;
      reasons.push(`Fits ${weight} t (capacity ${cap} t)`);
    }
    const last = lastEnd("truck_id", t.id);
    if (last && samePlace(last.destination, trip.origin)) {
      score += 25;
      reasons.push(`Last trip ended in ${last.destination}`);
    }
    const rc = routeCount("truck_id", t.id);
    if (rc) {
      score += Math.min(5, rc);
      reasons.push(`Done this route ${rc}×`);
    }
    const expiring = (
      [
        ["Insurance", t.insurance_expiry],
        ["Road licence", t.road_licence_expiry],
        ["Inspection", t.inspection_expiry],
      ] as const
    ).find(([, d]) => d && d <= target[1]);
    if (expiring) {
      score -= 10;
      reasons.push(`${expiring[0]} expires ${short(expiring[1]!)}, during the trip`);
    }
    const recent = recentTrips("truck_id", t.id);
    score += Math.round(10 * (1 - recent / busiest));
    if (recent === 0) reasons.push("No trips in the last 30 days");
    truckList.push({ id: t.id, label, score, reasons });
  }
  truckList.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

  /* Drivers */
  const pairTruck = trip.truck_id ?? truckList[0]?.id ?? null;
  const pairPlate = trucks.find((t) => t.id === pairTruck)?.plate_number;
  const blockedDrivers: Blocked[] = [];
  const driverList: Suggestion[] = [];
  const busiestD = Math.max(1, ...drivers.map((d) => recentTrips("driver_id", d.id)));

  for (const d of drivers) {
    const label = d.full_name;
    if (d.status !== "active") {
      blockedDrivers.push({ id: d.id, label, why: d.status === "on_leave" ? "On leave" : "Inactive" });
      continue;
    }
    if (d.license_expiry && d.license_expiry < trip.start_date) {
      blockedDrivers.push({ id: d.id, label, why: `Licence expired ${short(d.license_expiry)}` });
      continue;
    }
    const busy = busyWith("driver_id", d.id);
    if (busy) {
      blockedDrivers.push({ id: d.id, label, why: MOVING.includes(busy.status) ? `On the road to ${busy.destination}` : `Booked ${short(busy.start_date)} (${busy.origin} → ${busy.destination})` });
      continue;
    }
    let score = 50;
    const reasons = ["Free on these dates"];
    const together = pairTruck ? others.filter((t) => t.driver_id === d.id && t.truck_id === pairTruck && t.status !== "cancelled").length : 0;
    if (together) {
      score += 15;
      reasons.push(`Has driven ${pairPlate} ${together}×`);
    }
    const last = lastEnd("driver_id", d.id);
    if (last && samePlace(last.destination, trip.origin)) {
      score += 20;
      reasons.push(`Last trip ended in ${last.destination}`);
    }
    const rc = routeCount("driver_id", d.id);
    if (rc) {
      score += Math.min(10, rc * 2);
      reasons.push(`Driven this route ${rc}×`);
    }
    if (d.user_id) {
      score += 5;
      reasons.push("Uses the driver app");
    }
    if (d.license_expiry && d.license_expiry <= addDays(trip.start_date, 30)) {
      score -= 5;
      reasons.push(`Licence expires ${short(d.license_expiry)}`);
    }
    const recent = recentTrips("driver_id", d.id);
    score += Math.round(10 * (1 - recent / busiestD));
    driverList.push({ id: d.id, label, score, reasons });
  }
  driverList.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

  return { trucks: truckList, drivers: driverList, blockedTrucks, blockedDrivers };
}
