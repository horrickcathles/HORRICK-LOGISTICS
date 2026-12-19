/**
 * Compliance engine: which papers are valid, due soon, expired or missing, for
 * every truck, every driver and the company. Pure, covered by compliance.test.ts.
 *
 * Sources: the expiry dates on trucks and drivers (which documents keep up to
 * date, see migration 004) and every uploaded document that has an expiry date.
 */

import { daysBetween } from "./period";

export const DOC_KINDS = ["insurance", "road_licence", "inspection", "registration", "permit", "driving_licence", "medical", "contract", "tax", "other"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

export const DOC_LABELS: Record<DocKind, string> = {
  insurance: "Insurance",
  road_licence: "Road licence",
  inspection: "Inspection",
  registration: "Registration card",
  permit: "Permit",
  driving_licence: "Driving licence",
  medical: "Medical certificate",
  contract: "Contract",
  tax: "Tax certificate",
  other: "Other",
};

/** Kinds that make sense for each subject, in the order they appear in forms. */
export const KINDS_FOR = {
  truck: ["insurance", "road_licence", "inspection", "registration", "permit", "other"],
  driver: ["driving_licence", "medical", "contract", "other"],
  company: ["permit", "tax", "contract", "insurance", "other"],
} as const satisfies Record<string, readonly DocKind[]>;

/** The papers every truck and driver must have; a missing one is flagged. */
export const REQUIRED = { truck: ["insurance", "road_licence", "inspection"] as DocKind[], driver: ["driving_licence"] as DocKind[] };

/** Days before expiry that a paper counts as "due soon". */
export const DUE_SOON_DAYS = 30;

export type DocRow = {
  id: string;
  subject: "truck" | "driver" | "company";
  truck_id: string | null;
  driver_id: string | null;
  kind: DocKind;
  title: string | null;
  number: string | null;
  issued_on: string | null;
  expires_on: string | null;
  file_path: string | null;
  file_name: string | null;
  notes?: string | null;
  created_at: string;
  archived_at?: string | null;
};
export type CTruck = { id: string; plate_number: string; status: string; archived_at?: string | null; insurance_expiry: string | null; road_licence_expiry: string | null; inspection_expiry: string | null };
export type CDriver = { id: string; full_name: string; status: string; archived_at?: string | null; license_expiry: string | null };

export type State = "expired" | "soon" | "valid" | "missing" | "no_expiry";
export type Item = {
  key: string;
  subject: "truck" | "driver" | "company";
  ownerId: string | null;
  owner: string;
  kind: DocKind;
  label: string;
  expires: string | null;
  days: number | null;
  state: State;
  doc: DocRow | null;
};

export function stateOf(expires: string | null, today: string): { state: State; days: number | null } {
  if (!expires) return { state: "no_expiry", days: null };
  const days = daysBetween(today, expires) - 1;
  return { state: days < 0 ? "expired" : days <= DUE_SOON_DAYS ? "soon" : "valid", days };
}

const TRUCK_FIELD: Partial<Record<DocKind, keyof CTruck>> = { insurance: "insurance_expiry", road_licence: "road_licence_expiry", inspection: "inspection_expiry" };

export type Compliance = {
  items: Item[];
  /** Expired and due-soon items, most urgent first. */
  urgent: Item[];
  missing: Item[];
  counts: { expired: number; soon: number; valid: number; missing: number };
  /** Per truck: the three required papers. */
  trucks: { id: string; plate: string; cells: Record<string, Item> }[];
  drivers: { id: string; name: string; licence: Item }[];
  library: DocRow[];
};

export function compliance(input: { trucks: CTruck[]; drivers: CDriver[]; docs: DocRow[] }, today: string): Compliance {
  const docs = input.docs.filter((d) => !d.archived_at);
  /** The newest document of a kind for an owner: latest expiry, then latest added. */
  const latest = (pred: (d: DocRow) => boolean) =>
    docs.filter(pred).sort((a, b) => (b.expires_on ?? "").localeCompare(a.expires_on ?? "") || b.created_at.localeCompare(a.created_at))[0] ?? null;

  const items: Item[] = [];
  const trucks = input.trucks.filter((t) => !t.archived_at && t.status !== "inactive");
  const drivers = input.drivers.filter((d) => !d.archived_at && d.status !== "inactive");

  const truckRows = trucks.map((t) => {
    const cells: Record<string, Item> = {};
    for (const kind of REQUIRED.truck) {
      const doc = latest((d) => d.subject === "truck" && d.truck_id === t.id && d.kind === kind);
      const field = TRUCK_FIELD[kind];
      const dates = [field ? (t[field] as string | null) : null, doc?.expires_on ?? null].filter((x): x is string => !!x).sort();
      const expires = dates.at(-1) ?? null;
      const s = expires ? stateOf(expires, today) : { state: "missing" as State, days: null };
      const item: Item = { key: `truck-${t.id}-${kind}`, subject: "truck", ownerId: t.id, owner: t.plate_number, kind, label: DOC_LABELS[kind], expires, days: s.days, state: s.state, doc };
      cells[kind] = item;
      items.push(item);
    }
    return { id: t.id, plate: t.plate_number, cells };
  });

  const driverRows = drivers.map((dr) => {
    const doc = latest((d) => d.subject === "driver" && d.driver_id === dr.id && d.kind === "driving_licence");
    const dates = [dr.license_expiry, doc?.expires_on ?? null].filter((x): x is string => !!x).sort();
    const expires = dates.at(-1) ?? null;
    const s = expires ? stateOf(expires, today) : { state: "missing" as State, days: null };
    const item: Item = { key: `driver-${dr.id}-licence`, subject: "driver", ownerId: dr.id, owner: dr.full_name, kind: "driving_licence", label: DOC_LABELS.driving_licence, expires, days: s.days, state: s.state, doc };
    items.push(item);
    return { id: dr.id, name: dr.full_name, licence: item };
  });

  // Every other document with an expiry date: the newest per owner and kind.
  const covered = new Set(items.map((i) => i.doc?.id).filter(Boolean));
  const plate = new Map(input.trucks.map((t) => [t.id, t.plate_number]));
  const name = new Map(input.drivers.map((d) => [d.id, d.full_name]));
  const seen = new Set<string>();
  for (const d of [...docs].sort((a, b) => (b.expires_on ?? "").localeCompare(a.expires_on ?? ""))) {
    if (covered.has(d.id) || !d.expires_on) continue;
    const owner = d.subject === "truck" ? d.truck_id : d.subject === "driver" ? d.driver_id : null;
    if (d.subject === "truck" && REQUIRED.truck.includes(d.kind)) continue; // already in the truck's cell
    if (d.subject === "driver" && d.kind === "driving_licence") continue;
    const group = `${d.subject}-${owner}-${d.kind}-${d.kind === "other" || d.kind === "permit" || d.kind === "contract" ? (d.title ?? "").toLowerCase() : ""}`;
    if (seen.has(group)) continue;
    seen.add(group);
    const s = stateOf(d.expires_on, today);
    items.push({
      key: `doc-${d.id}`,
      subject: d.subject,
      ownerId: owner,
      owner: d.subject === "truck" ? (plate.get(d.truck_id!) ?? "Truck") : d.subject === "driver" ? (name.get(d.driver_id!) ?? "Driver") : "Company",
      kind: d.kind,
      label: d.title?.trim() || DOC_LABELS[d.kind],
      expires: d.expires_on,
      days: s.days,
      state: s.state,
      doc: d,
    });
  }

  const urgent = items.filter((i) => i.state === "expired" || i.state === "soon").sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  const missing = items.filter((i) => i.state === "missing");
  return {
    items,
    urgent,
    missing,
    counts: {
      expired: items.filter((i) => i.state === "expired").length,
      soon: items.filter((i) => i.state === "soon").length,
      valid: items.filter((i) => i.state === "valid").length,
      missing: missing.length,
    },
    trucks: truckRows,
    drivers: driverRows,
    library: [...docs].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}
