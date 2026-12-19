/**
 * Tanker cargo checks: litres loaded at the depot against litres delivered.
 * Pure functions, covered by cargo.test.ts.
 *
 * Liquids, fuel above all, expand when warm and shrink when cool, so a load
 * measured at 32 °C in Dar es Salaam reads less when it is delivered at 18 °C in
 * Mbeya without a single litre going missing. Depots and receivers therefore
 * also state volumes at 15 °C. This engine uses the 15 °C figures when both
 * ends have them (from the notes, or worked out from the temperature), and the
 * plain litres otherwise, and always says which it used.
 */

export const PRODUCTS = ["diesel", "petrol", "kerosene", "jet_fuel", "lpg", "crude", "edible_oil", "water", "other"] as const;
export type Product = (typeof PRODUCTS)[number];
export const PRODUCT_LABELS: Record<Product, string> = {
  diesel: "Diesel (AGO)",
  petrol: "Petrol (PMS)",
  kerosene: "Kerosene (IK)",
  jet_fuel: "Jet fuel",
  lpg: "LPG",
  crude: "Crude oil",
  edible_oil: "Edible oil",
  water: "Water",
  other: "Other",
};

/**
 * Approximate expansion per °C, used to estimate volume at 15 °C when the note
 * doesn't print it. Typical values for each product; the depot's official 15 °C
 * figure, when entered, always takes priority.
 */
export const EXPANSION: Partial<Record<Product, number>> = { diesel: 0.00083, petrol: 0.0012, kerosene: 0.0009, jet_fuel: 0.0009, crude: 0.0008, edible_oil: 0.0007 };

export const CARGO_DEFINITIONS = {
  loaded: "Litres loaded: the sum of every compartment recorded at loading.",
  delivered: "Litres delivered: the sum of every compartment recorded at delivery.",
  basis:
    "Litres at 15 °C are used when both loading and delivery have them (printed on the note, or worked out from temperature and product); otherwise the plain litres are compared. Temperature alone can change a reading by more than 1%.",
  shortage: "Shortage = litres loaded − litres delivered, on the basis above.",
  allowance: "Allowance: the share of the load your company accepts as normal transit loss (evaporation, meter differences). Set it on this page.",
  excess: "Beyond allowance = shortage − allowance × litres loaded. This is the part that usually gets charged or investigated.",
  charge: "Possible charge = litres beyond allowance × your shortage price per litre, when one is set.",
} as const;

export type CMeasurement = {
  id: string;
  trip_id: string;
  stage: "loaded" | "delivered";
  product: Product | null;
  compartment: string | null;
  litres: number;
  temperature_c: number | null;
  litres_15c: number | null;
  seals: string | null;
  seals_intact: boolean | null;
  document_no: string | null;
  photo_path: string | null;
  source: "office" | "driver";
  recorded_at: string;
  voided_at?: string | null;
};
export type CTrip = {
  id: string;
  reference: string | null;
  origin: string;
  destination: string;
  status: string;
  start_date: string;
  end_date: string | null;
  truck_id: string | null;
  driver_id: string | null;
  cargo?: string | null;
};

export type CheckState = "awaiting_delivery" | "no_delivery_reading" | "no_loading_reading" | "within" | "over" | "gain";

export type TripCheck = {
  trip: CTrip;
  product: Product | null;
  loaded: number;
  delivered: number;
  loaded15: number | null;
  delivered15: number | null;
  basis: "15c" | "observed";
  shortage: number; // negative when more was delivered than loaded
  pct: number | null;
  allowed: number;
  excess: number;
  charge: number | null;
  /** Litres of the plain difference explained by temperature, when known. */
  temperatureEffect: number | null;
  sealsBroken: boolean;
  state: CheckState;
  measurements: CMeasurement[];
};

/** Volume at 15 °C: the note's figure, or an estimate from temperature and product. */
export function at15(m: Pick<CMeasurement, "litres" | "temperature_c" | "litres_15c" | "product">): number | null {
  if (m.litres_15c != null && m.litres_15c > 0) return Number(m.litres_15c);
  const a = m.product ? EXPANSION[m.product] : undefined;
  if (a == null || m.temperature_c == null) return null;
  return Number(m.litres) * (1 - a * (Number(m.temperature_c) - 15));
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export function checkTrip(trip: CTrip, ms: CMeasurement[], allowance: number, rate: number | null): TripCheck {
  const live = ms.filter((m) => !m.voided_at);
  const L = live.filter((m) => m.stage === "loaded");
  const D = live.filter((m) => m.stage === "delivered");
  const sum = (xs: CMeasurement[]) => r1(xs.reduce((s, m) => s + Number(m.litres), 0));
  const sum15 = (xs: CMeasurement[]) => {
    if (!xs.length) return null;
    const v = xs.map(at15);
    return v.every((x) => x != null) ? r1((v as number[]).reduce((s, x) => s + x, 0)) : null;
  };
  const loaded = sum(L);
  const delivered = sum(D);
  const loaded15 = sum15(L);
  const delivered15 = sum15(D);
  const basis = loaded15 != null && delivered15 != null ? "15c" : "observed";
  const bl = basis === "15c" ? loaded15! : loaded;
  const bd = basis === "15c" ? delivered15! : delivered;
  const both = L.length > 0 && D.length > 0;
  const shortage = both ? r1(bl - bd) : 0;
  const allowed = r1(bl * allowance);
  const excess = both ? Math.max(0, r1(shortage - allowed)) : 0;

  let state: CheckState;
  if (!L.length && D.length) state = "no_loading_reading";
  else if (L.length && !D.length) state = trip.status === "delivered" ? "no_delivery_reading" : "awaiting_delivery";
  else if (excess > 0) state = "over";
  else if (shortage < -allowed) state = "gain";
  else state = "within";

  return {
    trip,
    product: (live.find((m) => m.product)?.product ?? null) as Product | null,
    loaded,
    delivered,
    loaded15,
    delivered15,
    basis,
    shortage,
    pct: both && bl > 0 ? shortage / bl : null,
    allowed,
    excess,
    charge: excess > 0 && rate ? Math.round(excess * rate) : null,
    temperatureEffect: both && basis === "15c" ? r1(loaded - delivered - shortage) : null,
    sealsBroken: live.some((m) => m.seals_intact === false),
    state,
    measurements: [...live].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)),
  };
}

export type CargoSummary = {
  checks: TripCheck[];
  trips: number;
  compared: number;
  loaded: number;
  delivered: number;
  shortage: number;
  pct: number | null;
  overCount: number;
  excess: number;
  charge: number;
  sealsBroken: number;
  missing: number;
  byDriver: Group[];
  byTruck: Group[];
};
export type Group = { id: string; name: string; trips: number; compared: number; loaded: number; shortage: number; pct: number | null; over: number; excess: number };

/** Every trip with a reading, in the period (by delivery date, else start date). */
export function cargoSummary(
  trips: CTrip[],
  ms: CMeasurement[],
  opts: { from: string; to: string; allowance: number; rate: number | null; drivers: Map<string, string>; trucks: Map<string, string> },
): CargoSummary {
  const byTrip = new Map<string, CMeasurement[]>();
  for (const m of ms) if (!m.voided_at) byTrip.set(m.trip_id, [...(byTrip.get(m.trip_id) ?? []), m]);
  const checks = trips
    .filter((t) => byTrip.has(t.id))
    .filter((t) => {
      const d = t.end_date ?? t.start_date;
      return d >= opts.from && d <= opts.to;
    })
    .map((t) => checkTrip(t, byTrip.get(t.id)!, opts.allowance, opts.rate))
    .sort((a, b) => order(a) - order(b) || b.excess - a.excess || (b.trip.end_date ?? b.trip.start_date).localeCompare(a.trip.end_date ?? a.trip.start_date));

  const compared = checks.filter((c) => c.state === "within" || c.state === "over" || c.state === "gain");
  const loaded = r1(compared.reduce((s, c) => s + (c.basis === "15c" ? c.loaded15! : c.loaded), 0));
  const shortage = r1(compared.reduce((s, c) => s + c.shortage, 0));

  const group = (key: (t: CTrip) => string | null, names: Map<string, string>): Group[] => {
    const g = new Map<string, TripCheck[]>();
    for (const c of checks) {
      const k = key(c.trip);
      if (k) g.set(k, [...(g.get(k) ?? []), c]);
    }
    return [...g]
      .map(([id, cs]) => {
        const cmp = cs.filter((c) => c.state === "within" || c.state === "over" || c.state === "gain");
        const l = cmp.reduce((s, c) => s + (c.basis === "15c" ? c.loaded15! : c.loaded), 0);
        const sh = cmp.reduce((s, c) => s + c.shortage, 0);
        return { id, name: names.get(id) ?? "Unknown", trips: cs.length, compared: cmp.length, loaded: r1(l), shortage: r1(sh), pct: l > 0 ? sh / l : null, over: cs.filter((c) => c.state === "over").length, excess: r1(cs.reduce((s, c) => s + c.excess, 0)) };
      })
      .sort((a, b) => b.over - a.over || (b.pct ?? -1) - (a.pct ?? -1));
  };

  return {
    checks,
    trips: checks.length,
    compared: compared.length,
    loaded,
    delivered: r1(loaded - shortage),
    shortage,
    pct: loaded > 0 ? shortage / loaded : null,
    overCount: checks.filter((c) => c.state === "over").length,
    excess: r1(checks.reduce((s, c) => s + c.excess, 0)),
    charge: checks.reduce((s, c) => s + (c.charge ?? 0), 0),
    sealsBroken: checks.filter((c) => c.sealsBroken).length,
    missing: checks.filter((c) => c.state === "no_delivery_reading" || c.state === "no_loading_reading").length,
    byDriver: group((t) => t.driver_id, opts.drivers),
    byTruck: group((t) => t.truck_id, opts.trucks),
  };
}

function order(c: TripCheck) {
  return { over: 0, no_delivery_reading: 1, no_loading_reading: 2, gain: 3, awaiting_delivery: 4, within: 5 }[c.state] + (c.sealsBroken ? -0.5 : 0);
}

/** Patterns worth a closer look: the same driver or truck short again and again. */
export function cargoNotes(s: CargoSummary, allowance: number): { tone: "neg" | "warn" | "pos"; text: string }[] {
  const out: { tone: "neg" | "warn" | "pos"; text: string }[] = [];
  const pc = (v: number) => `${(v * 100).toFixed(2)}%`;
  for (const g of s.byDriver.filter((x) => x.over >= 2)) out.push({ tone: "neg", text: `${g.name} was over the allowance on ${g.over} of ${g.trips} loads, ${Math.round(g.excess).toLocaleString("en-US")} L in all. A repeated pattern is worth investigating.` });
  for (const g of s.byTruck.filter((x) => x.over >= 2)) out.push({ tone: "warn", text: `Truck ${g.name} came up short on ${g.over} loads. Check its tank, valves and seals, as well as who drove it.` });
  if (s.sealsBroken) out.push({ tone: "neg", text: `${s.sealsBroken} load${s.sealsBroken === 1 ? " was" : "s were"} reported with broken or missing seals.` });
  if (s.missing) out.push({ tone: "warn", text: `${s.missing} delivered load${s.missing === 1 ? " has" : "s have"} only one side recorded, so ${s.missing === 1 ? "it" : "they"} can't be checked.` });
  if (s.compared >= 3 && s.overCount === 0) out.push({ tone: "pos", text: `Every compared load was within the ${pc(allowance)} allowance.` });
  return out;
}
