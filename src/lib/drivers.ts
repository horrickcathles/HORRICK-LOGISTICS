/**
 * Driver performance engine. Pure functions, covered by drivers.test.ts.
 *
 * Every figure comes from records the app already keeps: trips (dates, expected
 * arrival, distance, revenue), the driver's own updates from the road, costs they
 * sent, and fuel readings. Each rating shows the numbers it is based on, and a
 * driver with too few trips is shown as "not enough trips" rather than graded.
 */

import type { Reading } from "./fuel";
import { daysBetween } from "./period";

export const DRIVER_DEFINITIONS = {
  delivered: "Trips marked delivered whose delivery date falls in the period.",
  onTime: "Delivered trips that arrived on or before their expected arrival date ÷ delivered trips that have an expected arrival date.",
  lateDays: "For trips that arrived late: the average number of days after the expected arrival date.",
  fuel:
    "Fuel score: on fills linked to the driver's trips, the truck's km per litre ÷ that same truck's usual km per litre, averaged. 100 means the truck ran as usual; 110 means 10% further per litre. Comparing each truck with itself keeps it fair across different trucks.",
  proof: "Delivered trips where the driver sent the delivery confirmation with a photo of the signed note, ÷ trips delivered.",
  updates: "Delivered trips where the driver sent at least one update from the road (start, arrival, location or delivery) ÷ trips delivered.",
  incidents: "Problems the driver reported in the period. Accidents are counted separately.",
  km: "Distance of the trips they delivered in the period, where a distance was recorded.",
  revenue: "Revenue of trips they started in the period.",
} as const;

/** A rating needs at least this many trips (or fuel readings) behind it. */
export const MIN_SAMPLE = 3;

export type DDriver = { id: string; full_name: string; status: string; license_expiry: string | null; user_id?: string | null; archived_at?: string | null };
export type DTripRow = {
  id: string;
  reference?: string | null;
  driver_id: string | null;
  truck_id: string | null;
  origin: string;
  destination: string;
  status: string;
  start_date: string;
  end_date: string | null;
  expected_arrival: string | null;
  distance_km: number | string | null;
  revenue: number | string | null;
};
export type DEvent = { driver_id: string | null; trip_id: string | null; kind: string; problem: string | null; severity: string; photo_path: string | null; created_at: string };
export type DSubmission = { driver_id: string | null; status: string; amount: number | string; spent_on: string };

export type Grade = "good" | "ok" | "poor" | "none";
export type Rated = { value: number | null; sample: number; grade: Grade };

export type Scorecard = {
  driver_id: string;
  name: string;
  status: string;
  usesApp: boolean;
  licence: { expiry: string | null; state: "ok" | "soon" | "expired" | "missing" };
  started: number;
  delivered: number;
  inTransit: number;
  km: number;
  revenue: number;
  onTime: Rated;
  avgLateDays: number | null;
  fuel: Rated;
  proof: Rated;
  updates: Rated;
  incidents: number;
  accidents: number;
  breakdowns: number;
  costsSent: number;
  costsRejected: number;
  trips: { id: string; reference: string | null; route: string; delivered: string | null; expected: string | null; lateDays: number | null; photo: boolean; status: string }[];
};

/* ───────────────────────────── Grading ───────────────────────────── */

const THRESHOLDS = {
  onTime: [0.9, 0.75], // ≥90% good, ≥75% ok
  fuel: [0.97, 0.9], // within 3% of usual or better is good; down to 10% worse is ok
  proof: [0.9, 0.6],
  updates: [0.9, 0.6],
} as const;

export function grade(value: number | null, sample: number, [good, ok]: readonly [number, number]): Grade {
  if (value == null || sample < MIN_SAMPLE) return "none";
  return value >= good ? "good" : value >= ok ? "ok" : "poor";
}

export const GRADE_RULES = {
  onTime: `Good from ${THRESHOLDS.onTime[0] * 100}% on time, needs work below ${THRESHOLDS.onTime[1] * 100}%.`,
  fuel: `Good when within ${Math.round((1 - THRESHOLDS.fuel[0]) * 100)}% of the truck's usual or better, needs work when more than ${Math.round((1 - THRESHOLDS.fuel[1]) * 100)}% worse.`,
  proof: `Good from ${THRESHOLDS.proof[0] * 100}% of deliveries with a photo, needs work below ${THRESHOLDS.proof[1] * 100}%.`,
  updates: `Good from ${THRESHOLDS.updates[0] * 100}% of trips with road updates, needs work below ${THRESHOLDS.updates[1] * 100}%.`,
  sample: `A rating needs at least ${MIN_SAMPLE} trips or fuel readings; fewer show as “not enough yet”.`,
};

/* ───────────────────────────── Scorecards ───────────────────────────── */

const inRange = (d: string | null | undefined, from: string, to: string) => !!d && d >= from && d <= to;
const ROAD_UPDATES = new Set(["started", "arrived", "location", "delivered", "delayed", "resumed"]);

export function scorecards(
  input: { drivers: DDriver[]; trips: DTripRow[]; events: DEvent[]; submissions: DSubmission[]; readings: Reading[] },
  from: string,
  to: string,
  today: string,
): Scorecard[] {
  const tripDriver = new Map(input.trips.map((t) => [t.id, t.driver_id]));
  const eventsByTrip = new Map<string, DEvent[]>();
  for (const e of input.events) if (e.trip_id) eventsByTrip.set(e.trip_id, [...(eventsByTrip.get(e.trip_id) ?? []), e]);

  return input.drivers
    .filter((d) => !d.archived_at)
    .map((d) => {
      const mine = input.trips.filter((t) => t.driver_id === d.id && t.status !== "cancelled");
      const started = mine.filter((t) => inRange(t.start_date, from, to));
      const delivered = mine.filter((t) => t.status === "delivered" && inRange(t.end_date ?? t.start_date, from, to));
      const timed = delivered.filter((t) => t.expected_arrival && t.end_date);
      const late = timed.filter((t) => t.end_date! > t.expected_arrival!);
      const onTimeV = timed.length ? (timed.length - late.length) / timed.length : null;

      const withPhoto = delivered.filter((t) => (eventsByTrip.get(t.id) ?? []).some((e) => e.kind === "delivered" && e.photo_path));
      const withUpdates = delivered.filter((t) => (eventsByTrip.get(t.id) ?? []).some((e) => ROAD_UPDATES.has(e.kind)));
      const proofV = delivered.length ? withPhoto.length / delivered.length : null;
      const updV = delivered.length ? withUpdates.length / delivered.length : null;

      const fuelR = input.readings.filter((r) => r.usual && r.fill.trip_id && tripDriver.get(r.fill.trip_id) === d.id && inRange(r.fill.date, from, to));
      const fuelV = fuelR.length ? fuelR.reduce((s, r) => s + r.kmPerL / r.usual!, 0) / fuelR.length : null;

      const problems = input.events.filter((e) => e.kind === "problem" && (e.driver_id === d.id || (e.trip_id && tripDriver.get(e.trip_id) === d.id)) && inRange(e.created_at.slice(0, 10), from, to));
      const subs = input.submissions.filter((s) => s.driver_id === d.id && inRange(s.spent_on, from, to));

      const licDays = d.license_expiry ? daysBetween(today, d.license_expiry) - 1 : null;
      const photoTrips = new Set(withPhoto.map((t) => t.id));

      return {
        driver_id: d.id,
        name: d.full_name,
        status: d.status,
        usesApp: !!d.user_id,
        licence: {
          expiry: d.license_expiry,
          state: licDays == null ? "missing" : licDays < 0 ? "expired" : licDays <= 30 ? "soon" : "ok",
        },
        started: started.length,
        delivered: delivered.length,
        inTransit: mine.filter((t) => t.status === "in_transit" || t.status === "delayed").length,
        km: delivered.reduce((s, t) => s + Number(t.distance_km ?? 0), 0),
        revenue: started.reduce((s, t) => s + Math.round(Number(t.revenue ?? 0) * 100), 0) / 100,
        onTime: { value: onTimeV, sample: timed.length, grade: grade(onTimeV, timed.length, THRESHOLDS.onTime) },
        avgLateDays: late.length ? late.reduce((s, t) => s + daysBetween(t.expected_arrival!, t.end_date!) - 1, 0) / late.length : null,
        fuel: { value: fuelV, sample: fuelR.length, grade: grade(fuelV, fuelR.length, THRESHOLDS.fuel) },
        proof: { value: proofV, sample: delivered.length, grade: grade(proofV, delivered.length, THRESHOLDS.proof) },
        updates: { value: updV, sample: delivered.length, grade: grade(updV, delivered.length, THRESHOLDS.updates) },
        incidents: problems.length,
        accidents: problems.filter((p) => p.problem === "accident").length,
        breakdowns: problems.filter((p) => p.problem === "breakdown" || p.problem === "tyre").length,
        costsSent: subs.length,
        costsRejected: subs.filter((s) => s.status === "rejected").length,
        trips: delivered
          .map((t) => ({
            id: t.id,
            reference: t.reference ?? null,
            route: `${t.origin} → ${t.destination}`,
            delivered: t.end_date,
            expected: t.expected_arrival,
            lateDays: t.expected_arrival && t.end_date ? Math.max(0, daysBetween(t.expected_arrival, t.end_date) - 1) : null,
            photo: photoTrips.has(t.id),
            status: t.status,
          }))
          .sort((a, b) => ((a.delivered ?? "") < (b.delivered ?? "") ? 1 : -1)),
      } satisfies Scorecard;
    })
    .sort((a, b) => b.delivered - a.delivered || b.started - a.started || a.name.localeCompare(b.name));
}

/** Plain-language notes about the team, only from the scorecards. */
export function teamNotes(cards: Scorecard[]): { tone: "pos" | "neg" | "warn"; text: string }[] {
  const out: { tone: "pos" | "neg" | "warn"; text: string }[] = [];
  const rated = (k: "onTime" | "fuel") => cards.filter((c) => c[k].grade !== "none").sort((a, b) => b[k].value! - a[k].value!);
  const ot = rated("onTime");
  if (ot.length >= 2) out.push({ tone: "pos", text: `${ot[0].name} has the best on-time record: ${Math.round(ot[0].onTime.value! * 100)}% of ${ot[0].onTime.sample} deliveries.` });
  const fu = rated("fuel");
  if (fu.length >= 2) {
    out.push({ tone: "pos", text: `${fu[0].name} gets the most out of fuel: ${Math.round(fu[0].fuel.value! * 100)} against a usual of 100.` });
    const worst = fu[fu.length - 1];
    if (worst.fuel.grade === "poor") out.push({ tone: "warn", text: `Trucks use ${Math.round((1 / worst.fuel.value! - 1) * 100)}% more fuel than usual on ${worst.name}'s trips. Worth a conversation, and a look at the fuel page.` });
  }
  for (const c of cards.filter((x) => x.accidents > 0)) out.push({ tone: "neg", text: `${c.name} reported ${c.accidents === 1 ? "an accident" : `${c.accidents} accidents`} in this period.` });
  const noPhoto = cards.filter((c) => c.proof.grade === "poor");
  if (noPhoto.length) out.push({ tone: "warn", text: `${noPhoto.map((c) => c.name).join(", ")} ${noPhoto.length === 1 ? "often delivers" : "often deliver"} without a photo of the signed note. Proof of delivery protects you in disputes.` });
  const expired = cards.filter((c) => c.licence.state === "expired");
  if (expired.length) out.push({ tone: "neg", text: `${expired.map((c) => c.name).join(", ")} ${expired.length === 1 ? "has" : "have"} an expired driving licence.` });
  const notOnApp = cards.filter((c) => !c.usesApp && c.status === "active");
  if (notOnApp.length) out.push({ tone: "warn", text: `${notOnApp.length} active driver${notOnApp.length === 1 ? " is" : "s are"} not using the driver app yet, so their trips can't be checked for updates or photos.` });
  return out;
}
