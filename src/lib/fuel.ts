/**
 * Fuel intelligence engine.
 *
 * Pure functions: fuel records in, efficiency and warnings out. No database, no UI.
 * Every number on the Fuel Intelligence page comes from here and is covered by
 * fuel.test.ts.
 *
 * Method (the standard "full-to-full" method fleets use):
 *   km per litre for a fill = kilometres since the truck's previous fill
 *                             ÷ litres put in at this fill.
 * It assumes the tank is filled up each time. A single partial fill can make one
 * reading look bad, so a warning is only raised against the truck's own usual
 * figure, and every warning shows the records it is based on.
 *
 * Money is summed in integer cents, like the metrics engine.
 */

/* ───────────────────────────── Settings ───────────────────────────── */

/** A reading this far below the truck's usual km/L raises a warning (0.8 = 20% worse). */
export const LOW_EFFICIENCY = 0.8;
/** …and this far below is marked high priority (0.65 = 35% worse). */
export const VERY_LOW_EFFICIENCY = 0.65;
/** Readings needed before a truck has a "usual" figure. */
export const MIN_BASELINE = 3;
/** More km than this between two fills means a fill was probably not recorded; the gap is not used. */
export const MAX_GAP_KM = 3000;
/** A price per litre this much above the company's usual price is flagged (0.1 = 10%). */
export const PRICE_ABOVE = 0.1;
/** Priced fills needed before the company has a usual price. */
export const MIN_PRICES = 5;
/** A fill this many times the truck's usual fill size is flagged. */
export const BIG_FILL = 1.6;
/** Two fills of the same truck closer than this (km), or on the same day without odometers, are flagged. */
export const CLOSE_FILL_KM = 150;
/** Readings outside this range are treated as typing mistakes and not used (trucks run roughly 1.5–6 km/L). */
export const PLAUSIBLE_KMPL: [number, number] = [0.5, 15];

export const FUEL_DEFINITIONS = {
  kmPerLitre:
    "Kilometres per litre: kilometres driven between two fills (from the odometer) divided by the litres put in at the second fill. Only fills that have both litres and an odometer reading count.",
  litresPer100: "Litres per 100 km: the same figure the other way round, 100 ÷ km per litre.",
  usual:
    "Usual: the middle value (median) of the truck's own readings, leaving out the one being checked. A truck is only compared with itself, because trucks, loads and roads differ.",
  costPerKm: "Fuel cost per km: fuel spend on fills with a valid reading divided by the kilometres those readings cover.",
  spend: "Fuel spend: every expense in the 'fuel' category dated in the period, converted to the company currency.",
  possibleLoss:
    "Possible extra fuel: for each low reading, the litres put in minus the litres the truck would usually need for that distance, valued at that fill's price. It is an estimate to investigate, not proof of loss.",
  coverage:
    "Data coverage: the share of fuel records in the period that have both litres and an odometer reading. Below 100%, some fuel cannot be checked.",
  price: "Price per litre: amount ÷ litres. The company's usual price is the median over all priced fills.",
} as const;

/* ───────────────────────────── Types ───────────────────────────── */

export type FuelRecord = {
  id: string;
  truck_id: string | null;
  trip_id: string | null;
  date: string; // YYYY-MM-DD
  litres: number | null;
  odometer_km: number | null;
  amount: number; // in its own currency
  currency?: string | null;
  fx_rate?: number | null;
  vendor?: string | null;
  receipt_path?: string | null;
  driver?: string | null;
  route?: string | null;
  trip_ref?: string | null;
};

export type FuelTruck = { id: string; plate_number: string };

export type Reading = {
  fill: FuelRecord;
  previous: FuelRecord;
  km: number;
  litres: number;
  kmPerL: number;
  /** The truck's usual km/L without this reading, when there is enough history. */
  usual: number | null;
};

export type WarningKind = "low_efficiency" | "price" | "big_fill" | "close_fills" | "odometer_backwards" | "missed_fill";

export type FuelWarning = {
  id: string;
  kind: WarningKind;
  severity: "high" | "medium" | "low";
  truck_id: string | null;
  date: string;
  title: string;
  reason: string;
  /** Estimated extra litres and money, where it can be estimated. */
  extraLitres: number | null;
  extraCost: number | null;
  /** The records the warning is based on, newest first. */
  records: FuelRecord[];
  reading?: Reading;
};

export type TruckFuel = {
  truck_id: string;
  plate: string;
  fills: number;
  litres: number;
  spend: number;
  km: number;
  kmPerL: number | null;
  costPerKm: number | null;
  usual: number | null;
  /** This period against the truck's usual figure: +0.1 = 10% better. */
  vsUsual: number | null;
  warnings: number;
  coverage: number | null;
};

export type FuelReport = {
  from: string;
  to: string;
  spend: number;
  litres: number;
  km: number;
  kmPerL: number | null;
  costPerKm: number | null;
  pricePerL: number | null;
  usualPrice: number | null;
  fills: number;
  coverage: number | null;
  extraLitres: number;
  extraCost: number;
  trucks: TruckFuel[];
  warnings: FuelWarning[];
  readings: Reading[];
  /** Fleet km/L and spend per month, for the last months up to `to`. */
  months: { month: string; kmPerL: number | null; spend: number; litres: number }[];
};

/* ───────────────────────────── Helpers ───────────────────────────── */

const cents = (v: number) => Math.round(v * 100);
const major = (c: number) => c / 100;

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The amount in the company currency, or null when a foreign amount has no rate. */
export function inBase(r: FuelRecord, base: string): number | null {
  if (!r.currency || r.currency === base) return Number(r.amount);
  const rate = Number(r.fx_rate);
  return rate > 0 ? Number(r.amount) * rate : null;
}

const hasLitres = (r: FuelRecord) => r.litres != null && Number(r.litres) > 0;
const hasOdo = (r: FuelRecord) => r.odometer_km != null && Number(r.odometer_km) >= 0;
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

function pricePerL(r: FuelRecord, base: string): number | null {
  const amt = inBase(r, base);
  return amt != null && amt > 0 && hasLitres(r) ? amt / Number(r.litres) : null;
}

/** Order a truck's fills: by odometer where both have one, otherwise by date. */
function byOrder(a: FuelRecord, b: FuelRecord) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (hasOdo(a) && hasOdo(b)) return Number(a.odometer_km) - Number(b.odometer_km);
  return a.id < b.id ? -1 : 1;
}

/* ───────────────────────────── Readings ───────────────────────────── */

type TruckHistory = { readings: Reading[]; problems: FuelWarning[] };

/** Turns one truck's fills (any order) into km/L readings, plus odometer problems. */
export function readingsFor(fills: FuelRecord[]): TruckHistory {
  const sorted = [...fills].sort(byOrder);
  const readings: Reading[] = [];
  const problems: FuelWarning[] = [];
  let prev: FuelRecord | null = null;

  for (const f of sorted) {
    if (!hasOdo(f)) {
      // Fuel went in without an odometer reading, so the next distance would be
      // covered partly by litres we can't count. Start a fresh chain after it.
      if (hasLitres(f)) prev = null;
      continue;
    }
    if (prev) {
      const km = Number(f.odometer_km) - Number(prev.odometer_km);
      if (km <= 0) {
        problems.push({
          id: `odo-${f.id}`,
          kind: "odometer_backwards",
          severity: "medium",
          truck_id: f.truck_id,
          date: f.date,
          title: "Odometer went backwards",
          reason: `This fill shows ${fmt(Number(f.odometer_km))} km, but the previous fill ${f.date === prev.date ? "the same day" : `on ${day(prev.date)}`} showed ${fmt(Number(prev.odometer_km))} km. One of them is probably mistyped, so this distance can't be checked.`,
          extraLitres: null,
          extraCost: null,
          records: [f, prev],
        });
        continue; // keep the earlier, higher reading as the reference
      }
      if (km > MAX_GAP_KM) {
        problems.push({
          id: `gap-${f.id}`,
          kind: "missed_fill",
          severity: "low",
          truck_id: f.truck_id,
          date: f.date,
          title: "Possible missing fuel record",
          reason: `${fmt(km)} km since the previous recorded fill is more than one tank usually covers. A fill was probably not recorded, so this stretch is left out of km per litre.`,
          extraLitres: null,
          extraCost: null,
          records: [f, prev],
        });
      } else if (hasLitres(f)) {
        const litres = Number(f.litres);
        const kmPerL = km / litres;
        if (kmPerL >= PLAUSIBLE_KMPL[0] && kmPerL <= PLAUSIBLE_KMPL[1]) {
          readings.push({ fill: f, previous: prev, km, litres, kmPerL, usual: null });
        }
      }
    }
    prev = f;
  }

  // Usual figure for each reading: the median of the truck's other readings.
  for (const r of readings) {
    const others = readings.filter((x) => x !== r).map((x) => x.kmPerL);
    r.usual = others.length >= MIN_BASELINE ? median(others) : null;
  }
  return { readings, problems };
}

function day(d: string) {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function fmt(n: number, d = 0) {
  return n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
}

/* ───────────────────────────── Report ───────────────────────────── */

export function fuelReport(
  all: FuelRecord[],
  trucks: FuelTruck[],
  opts: { from: string; to: string; currency: string; months?: number },
): FuelReport {
  const { from, to, currency } = opts;
  const fuel = all.filter((r) => r.date <= to);
  const plate = new Map(trucks.map((t) => [t.id, t.plate_number]));

  // Company usual price per litre, from all history up to the end of the period.
  const prices = fuel.map((r) => pricePerL(r, currency)).filter((x): x is number => x != null);
  const usualPrice = prices.length >= MIN_PRICES ? median(prices) : null;

  const byTruck = new Map<string, FuelRecord[]>();
  for (const r of fuel) if (r.truck_id) byTruck.set(r.truck_id, [...(byTruck.get(r.truck_id) ?? []), r]);

  const warnings: FuelWarning[] = [];
  const readings: Reading[] = [];
  const truckRows: TruckFuel[] = [];

  for (const [truckId, fills] of byTruck) {
    const { readings: rs, problems } = readingsFor(fills);
    readings.push(...rs);
    warnings.push(...problems.filter((p) => inRange(p.date, from, to)));

    // Low efficiency against the truck's own usual figure.
    const low: FuelWarning[] = [];
    for (const r of rs) {
      if (!inRange(r.fill.date, from, to) || r.usual == null || r.kmPerL >= r.usual * LOW_EFFICIENCY) continue;
      const expected = r.km / r.usual;
      const extraLitres = r.litres - expected;
      const ppl = pricePerL(r.fill, currency);
      const more = r.usual / r.kmPerL - 1; // share of extra fuel for the same distance
      low.push({
        id: `eff-${r.fill.id}`,
        kind: "low_efficiency",
        severity: r.kmPerL < r.usual * VERY_LOW_EFFICIENCY ? "high" : "medium",
        truck_id: truckId,
        date: r.fill.date,
        title: `Used ${Math.round(more * 100)}% more fuel than usual`,
        reason: `${fmt(r.km)} km on ${fmt(r.litres, 1)} L is ${fmt(r.kmPerL, 2)} km/L. This truck usually does ${fmt(r.usual, 2)} km/L, so it would normally need about ${fmt(expected, 0)} L for that distance.`,
        extraLitres,
        extraCost: ppl != null ? extraLitres * ppl : null,
        records: [r.fill, r.previous],
        reading: r,
      });
    }
    warnings.push(...(low.length >= 2 ? [pattern(low, rs)] : low));

    // Unusually large fill for this truck.
    const sizes = fills.filter(hasLitres).map((f) => Number(f.litres));
    const usualSize = sizes.length >= 4 ? median(sizes) : null;
    if (usualSize) {
      for (const f of fills) {
        if (!inRange(f.date, from, to) || !hasLitres(f) || Number(f.litres) <= usualSize * BIG_FILL) continue;
        warnings.push({
          id: `big-${f.id}`,
          kind: "big_fill",
          severity: "medium",
          truck_id: truckId,
          date: f.date,
          title: "Unusually large fill",
          reason: `${fmt(Number(f.litres), 1)} L is ${fmt(Number(f.litres) / usualSize, 1)}× this truck's usual fill of ${fmt(usualSize, 0)} L. Check it fits the tank and matches the receipt.`,
          extraLitres: null,
          extraCost: null,
          records: [f],
        });
      }
    }

    // Two fills very close together.
    const sorted = [...fills].sort(byOrder);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      if (!inRange(b.date, from, to)) continue;
      const km = hasOdo(a) && hasOdo(b) ? Number(b.odometer_km) - Number(a.odometer_km) : null;
      const close = km != null ? km >= 0 && km < CLOSE_FILL_KM : a.date === b.date;
      if (!close) continue;
      warnings.push({
        id: `close-${b.id}`,
        kind: "close_fills",
        severity: "medium",
        truck_id: truckId,
        date: b.date,
        title: "Two fills close together",
        reason:
          km != null
            ? `Fuelled again after only ${fmt(km)} km. A truck rarely needs fuel twice in such a short distance.`
            : "Two fills on the same day, without odometer readings to show the distance in between.",
        extraLitres: null,
        extraCost: null,
        records: [b, a],
      });
    }

    // Per-truck figures for the period.
    const inPeriod = fills.filter((f) => inRange(f.date, from, to));
    const pr = rs.filter((r) => inRange(r.fill.date, from, to));
    const km = pr.reduce((s, r) => s + r.km, 0);
    const litresR = pr.reduce((s, r) => s + r.litres, 0);
    const spendR = pr.reduce((s, r) => s + cents(inBase(r.fill, currency) ?? 0), 0);
    const kmPerL = litresR > 0 ? km / litresR : null;
    const usual = rs.length >= MIN_BASELINE ? median(rs.map((r) => r.kmPerL)) : null;
    if (!inPeriod.length) continue;
    truckRows.push({
      truck_id: truckId,
      plate: plate.get(truckId) ?? "Unknown truck",
      fills: inPeriod.length,
      litres: inPeriod.reduce((s, f) => s + (hasLitres(f) ? Number(f.litres) : 0), 0),
      spend: major(inPeriod.reduce((s, f) => s + cents(inBase(f, currency) ?? 0), 0)),
      km,
      kmPerL,
      costPerKm: km > 0 && spendR > 0 ? major(spendR) / km : null,
      usual,
      vsUsual: kmPerL != null && usual ? kmPerL / usual - 1 : null,
      warnings: 0,
      coverage: inPeriod.filter((f) => hasLitres(f) && hasOdo(f)).length / inPeriod.length,
    });
  }

  // Price above the company's usual price (any truck, or none).
  if (usualPrice) {
    for (const r of fuel) {
      if (!inRange(r.date, from, to)) continue;
      const ppl = pricePerL(r, currency);
      if (ppl == null || ppl <= usualPrice * (1 + PRICE_ABOVE)) continue;
      const extra = (ppl - usualPrice) * Number(r.litres);
      warnings.push({
        id: `price-${r.id}`,
        kind: "price",
        severity: ppl > usualPrice * 1.25 ? "high" : "low",
        truck_id: r.truck_id,
        date: r.date,
        title: `Paid ${Math.round((ppl / usualPrice - 1) * 100)}% above the usual price`,
        reason: `${fmt(ppl, 0)} ${currency} per litre${r.vendor ? ` at ${r.vendor}` : ""}, against the company's usual ${fmt(usualPrice, 0)} ${currency}. Check the receipt and the station.`,
        extraLitres: null,
        extraCost: extra,
        records: [r],
      });
    }
  }

  const order = { high: 0, medium: 1, low: 2 };
  warnings.sort((a, b) => order[a.severity] - order[b.severity] || (b.extraCost ?? 0) - (a.extraCost ?? 0) || (a.date < b.date ? 1 : -1));
  for (const t of truckRows) t.warnings = warnings.filter((w) => w.truck_id === t.truck_id).length;
  truckRows.sort((a, b) => (a.vsUsual ?? 0) - (b.vsUsual ?? 0) || b.spend - a.spend);

  // Fleet totals for the period.
  const period = fuel.filter((r) => inRange(r.date, from, to));
  const pr = readings.filter((r) => inRange(r.fill.date, from, to));
  const km = pr.reduce((s, r) => s + r.km, 0);
  const litresR = pr.reduce((s, r) => s + r.litres, 0);
  const spendR = pr.reduce((s, r) => s + cents(inBase(r.fill, currency) ?? 0), 0);
  const priced = period.filter((r) => pricePerL(r, currency) != null);
  const pricedSpend = priced.reduce((s, r) => s + cents(inBase(r, currency) ?? 0), 0);
  const pricedLitres = priced.reduce((s, r) => s + Number(r.litres), 0);
  const eff = warnings.filter((w) => w.kind === "low_efficiency");

  return {
    from,
    to,
    spend: major(period.reduce((s, r) => s + cents(inBase(r, currency) ?? 0), 0)),
    litres: period.reduce((s, r) => s + (hasLitres(r) ? Number(r.litres) : 0), 0),
    km,
    kmPerL: litresR > 0 ? km / litresR : null,
    costPerKm: km > 0 && spendR > 0 ? major(spendR) / km : null,
    pricePerL: pricedLitres > 0 ? major(pricedSpend) / pricedLitres : null,
    usualPrice,
    fills: period.length,
    coverage: period.length ? period.filter((r) => hasLitres(r) && hasOdo(r)).length / period.length : null,
    extraLitres: eff.reduce((s, w) => s + (w.extraLitres ?? 0), 0),
    extraCost: major(eff.reduce((s, w) => s + cents(w.extraCost ?? 0), 0)),
    trucks: truckRows,
    warnings,
    readings: pr.sort((a, b) => (a.fill.date < b.fill.date ? 1 : -1)),
    months: monthly(fuel, readings, to, currency, opts.months ?? 6),
  };
}

/**
 * Several low readings for one truck in the period read as one sustained drop,
 * which is more telling than any single fill (a single partial fill can look bad).
 */
function pattern(low: FuelWarning[], all: Reading[]): FuelWarning {
  const rs = low.map((w) => w.reading!).sort((a, b) => (a.fill.date < b.fill.date ? -1 : 1));
  const flagged = new Set(rs);
  const normal = all.filter((r) => !flagged.has(r)).map((r) => r.kmPerL);
  const usual = median(normal.length >= MIN_BASELINE ? normal : all.map((r) => r.kmPerL)) ?? rs[0].usual!;
  const km = rs.reduce((s, r) => s + r.km, 0);
  const litres = rs.reduce((s, r) => s + r.litres, 0);
  const kmPerL = km / litres;
  const extraLitres = low.reduce((s, w) => s + (w.extraLitres ?? 0), 0);
  const extraCost = low.some((w) => w.extraCost != null) ? low.reduce((s, w) => s + (w.extraCost ?? 0), 0) : null;
  const first = rs[0];
  const records = [...rs.map((r) => r.fill).reverse(), first.previous];
  return {
    id: `pattern-${first.fill.truck_id}-${first.fill.id}`,
    kind: "low_efficiency",
    severity: low.some((w) => w.severity === "high") ? "high" : "medium",
    truck_id: first.fill.truck_id,
    date: rs[rs.length - 1].fill.date,
    title: `Fuel use up ${Math.round((usual / kmPerL - 1) * 100)}% across ${rs.length} fills`,
    reason: `Since ${day(first.fill.date)}: ${fmt(km)} km on ${fmt(litres, 1)} L is ${fmt(kmPerL, 2)} km/L, against this truck's usual ${fmt(usual, 2)} km/L. A drop that lasts several fills is unlikely to be one partial fill: check for a leak, an engine or injector fault, tyre pressure, overloading, or fuel going missing.`,
    extraLitres,
    extraCost,
    records,
  };
}

function monthly(fuel: FuelRecord[], readings: Reading[], to: string, currency: string, n: number) {
  const out: FuelReport["months"] = [];
  let y = Number(to.slice(0, 4));
  let m = Number(to.slice(5, 7));
  for (let i = 0; i < n; i++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const rs = readings.filter((r) => r.fill.date.startsWith(key));
    const km = rs.reduce((s, r) => s + r.km, 0);
    const l = rs.reduce((s, r) => s + r.litres, 0);
    const recs = fuel.filter((r) => r.date.startsWith(key));
    out.unshift({
      month: key,
      kmPerL: l > 0 ? km / l : null,
      spend: major(recs.reduce((s, r) => s + cents(inBase(r, currency) ?? 0), 0)),
      litres: recs.reduce((s, r) => s + (hasLitres(r) ? Number(r.litres) : 0), 0),
    });
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}
