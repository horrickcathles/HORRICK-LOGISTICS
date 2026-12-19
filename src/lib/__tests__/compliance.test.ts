import { describe, expect, it } from "vitest";
import { compliance, stateOf, type CDriver, type CTruck, type DocRow } from "../compliance";

const today = "2026-12-19";
const truck = (id: string, p: Partial<CTruck> = {}): CTruck => ({ id, plate_number: `T ${id}`, status: "active", insurance_expiry: "2027-06-01", road_licence_expiry: "2027-06-01", inspection_expiry: "2027-06-01", ...p });
const driver = (id: string, p: Partial<CDriver> = {}): CDriver => ({ id, full_name: id, status: "active", license_expiry: "2028-01-01", ...p });
let n = 0;
const doc = (p: Partial<DocRow>): DocRow => ({
  id: `d${++n}`,
  subject: "company",
  truck_id: null,
  driver_id: null,
  kind: "permit",
  title: null,
  number: null,
  issued_on: null,
  expires_on: null,
  file_path: null,
  file_name: null,
  created_at: `2026-12-0${(n % 9) + 1}T00:00:00Z`,
  ...p,
});

describe("stateOf", () => {
  it("expired, due within 30 days, or valid", () => {
    expect(stateOf("2026-12-18", today)).toEqual({ state: "expired", days: -1 });
    expect(stateOf("2026-12-19", today)).toEqual({ state: "soon", days: 0 });
    expect(stateOf("2027-01-18", today)).toEqual({ state: "soon", days: 30 });
    expect(stateOf("2027-01-19", today).state).toBe("valid");
    expect(stateOf(null, today).state).toBe("no_expiry");
  });
});

describe("compliance", () => {
  it("checks the three required truck papers and flags missing ones", () => {
    const c = compliance({ trucks: [truck("A", { inspection_expiry: null, insurance_expiry: "2026-12-01" })], drivers: [], docs: [] }, today);
    expect(c.trucks[0].cells.insurance.state).toBe("expired");
    expect(c.trucks[0].cells.road_licence.state).toBe("valid");
    expect(c.trucks[0].cells.inspection.state).toBe("missing");
    expect(c.counts).toEqual({ expired: 1, soon: 0, valid: 1, missing: 1 });
  });

  it("uses the newest of the truck's date and its uploaded document, and links the file", () => {
    const d = doc({ subject: "truck", truck_id: "A", kind: "insurance", expires_on: "2027-12-31", file_path: "x/y/policy.pdf" });
    const c = compliance({ trucks: [truck("A", { insurance_expiry: "2026-12-01" })], drivers: [], docs: [d] }, today);
    expect(c.trucks[0].cells.insurance).toMatchObject({ state: "valid", expires: "2027-12-31" });
    expect(c.trucks[0].cells.insurance.doc?.id).toBe(d.id);
  });

  it("checks every driver's licence, leaving out inactive and archived people and trucks", () => {
    const c = compliance(
      { trucks: [truck("A", { status: "inactive" }), truck("B", { archived_at: "2026-01-01" })], drivers: [driver("Juma", { license_expiry: "2027-01-05" }), driver("Ali", { license_expiry: null }), driver("Old", { status: "inactive", license_expiry: "2020-01-01" })], docs: [] },
      today,
    );
    expect(c.trucks).toHaveLength(0);
    expect(c.drivers.map((d) => [d.name, d.licence.state])).toEqual([
      ["Juma", "soon"],
      ["Ali", "missing"],
    ]);
  });

  it("lists other dated documents once per owner and title, newest only, most urgent first", () => {
    const docs = [
      doc({ title: "Transit permit Zambia", expires_on: "2026-12-25" }),
      doc({ title: "Transit permit Zambia", expires_on: "2026-06-01" }), // older copy: replaced by the newer one
      doc({ kind: "tax", expires_on: "2026-11-30" }),
      doc({ subject: "driver", driver_id: "Juma", kind: "medical", expires_on: "2027-09-01" }),
      doc({ kind: "contract", title: "Dangote contract" }), // no expiry: library only
    ];
    const c = compliance({ trucks: [], drivers: [driver("Juma")], docs }, today);
    expect(c.urgent.map((i) => [i.label, i.state])).toEqual([
      ["Tax certificate", "expired"],
      ["Transit permit Zambia", "soon"],
    ]);
    expect(c.items.find((i) => i.kind === "medical")?.owner).toBe("Juma");
    expect(c.library).toHaveLength(5);
  });

  it("ignores archived documents", () => {
    const c = compliance({ trucks: [truck("A", { insurance_expiry: null })], drivers: [], docs: [doc({ subject: "truck", truck_id: "A", kind: "insurance", expires_on: "2028-01-01", archived_at: "2026-12-01" })] }, today);
    expect(c.trucks[0].cells.insurance.state).toBe("missing");
    expect(c.library).toHaveLength(0);
  });
});
