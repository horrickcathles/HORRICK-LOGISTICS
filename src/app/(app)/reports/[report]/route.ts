import { NextResponse } from "next/server";
import { cargoSummary, type CMeasurement, type CTrip } from "@/lib/cargo";
import { compliance, DOC_LABELS, type CDriver, type CTruck, type DocRow } from "@/lib/compliance";
import { csvResponse, type Cell } from "@/lib/csv";
import { scorecards } from "@/lib/drivers";
import { fetchAll } from "@/lib/fetch-all";
import { label } from "@/lib/format";
import { fuelReport } from "@/lib/fuel";
import { addDays, resolvePeriod, todayIn } from "@/lib/period";
import { loadDriverData } from "@/lib/queries/drivers";
import { loadFuelRecords } from "@/lib/queries/fuel";
import { CSV_REPORTS, type ReportKey } from "@/lib/reports";
import { getSession } from "@/lib/session";

type Report = Exclude<ReportKey, "money">;

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const pct = (v: number | null) => (v == null ? null : Math.round(v * 1000) / 10);
const r2 = (v: number | null | undefined) => (v == null ? null : Math.round(Number(v) * 100) / 100);

/** One report as a CSV file, for the period in the query string. Row Level Security applies as on the pages. */
export async function GET(req: Request, { params }: { params: Promise<{ report: string }> }) {
  const { report } = await params;
  if (!(CSV_REPORTS as readonly string[]).includes(report)) return new NextResponse("Unknown report.", { status: 404 });
  const { supabase, company, isDriver } = await getSession();
  if (isDriver) return new NextResponse("Not available for drivers.", { status: 403 });

  const q = new URL(req.url).searchParams;
  const today = todayIn();
  const period = resolvePeriod({ period: q.get("period") ?? "month", from: q.get("from") ?? undefined, to: q.get("to") ?? undefined }, today);
  const { from, to } = period;
  const cur = company.currency;
  const rows: Cell[][] = [];

  switch (report as Report) {
    case "trips": {
      const data = await fetchAll<Record<string, unknown>>((a, b) =>
        supabase
          .from("trips")
          .select("reference, status, origin, destination, start_date, expected_arrival, end_date, distance_km, cargo, cargo_weight_tonnes, revenue, client_name, truck:trucks(plate_number), driver:drivers(full_name), customer:customers(name)")
          .gte("start_date", from)
          .lte("start_date", to)
          .order("start_date")
          .range(a, b),
      );
      rows.push(["Reference", "Status", "From", "To", "Start", "Expected arrival", "Delivered", "Distance km", "Cargo", "Tonnes", `Revenue (${cur})`, "Customer", "Truck", "Driver"]);
      for (const t of data)
        rows.push([
          t.reference as string,
          label(String(t.status)),
          t.origin as string,
          t.destination as string,
          t.start_date as string,
          t.expected_arrival as string,
          t.end_date as string,
          r2(t.distance_km as number),
          t.cargo as string,
          r2(t.cargo_weight_tonnes as number),
          r2(t.revenue as number),
          one(t.customer as { name: string })?.name ?? (t.client_name as string),
          one(t.truck as { plate_number: string })?.plate_number,
          one(t.driver as { full_name: string })?.full_name,
        ]);
      break;
    }
    case "expenses": {
      const data = await fetchAll<Record<string, unknown>>((a, b) =>
        supabase
          .from("expenses")
          .select("expense_date, category, amount, currency, fx_rate, vendor, litres, odometer_km, notes, truck:trucks(plate_number), trip:trips(reference)")
          .gte("expense_date", from)
          .lte("expense_date", to)
          .order("expense_date")
          .range(a, b),
      );
      rows.push(["Date", "Category", "Amount", "Currency", "Exchange rate", "Station / vendor", "Litres", "Odometer km", "Truck", "Trip", "Notes"]);
      for (const e of data)
        rows.push([e.expense_date as string, label(String(e.category)), r2(e.amount as number), e.currency as string, r2(e.fx_rate as number), e.vendor as string, r2(e.litres as number), r2(e.odometer_km as number), one(e.truck as { plate_number: string })?.plate_number, one(e.trip as { reference: string })?.reference, e.notes as string]);
      break;
    }
    case "invoices": {
      const data = await fetchAll<Record<string, unknown>>((a, b) =>
        supabase.from("invoice_summary").select("number, customer_id, issue_date, due_date, currency, fx_rate, status, state, total, paid, balance").gte("issue_date", from).lte("issue_date", to).order("issue_date").range(a, b),
      );
      const { data: customers } = await supabase.from("customers").select("id, name");
      const name = new Map((customers ?? []).map((c) => [c.id, c.name as string]));
      rows.push(["Number", "Customer", "Issued", "Due", "State", "Currency", "Exchange rate", "Total", "Paid", "Balance"]);
      for (const i of data) rows.push([i.number as string, name.get(i.customer_id as string), i.issue_date as string, i.due_date as string, label(String(i.state)), i.currency as string, r2(i.fx_rate as number), r2(i.total as number), r2(i.paid as number), r2(i.balance as number)]);
      break;
    }
    case "payments": {
      const data = await fetchAll<Record<string, unknown>>((a, b) =>
        supabase.from("payments").select("paid_on, amount, method, reference, invoice:invoices(number, currency, customer:customers(name))").gte("paid_on", from).lte("paid_on", to).order("paid_on").range(a, b),
      );
      rows.push(["Paid on", "Invoice", "Customer", "Amount", "Currency", "Method", "Reference"]);
      for (const p of data) {
        const inv = one(p.invoice as { number: string; currency: string; customer: unknown });
        rows.push([p.paid_on as string, inv?.number, one(inv?.customer as { name: string })?.name, r2(p.amount as number), inv?.currency, label(String(p.method)), p.reference as string]);
      }
      break;
    }
    case "fuel": {
      const [records, { data: trucks }] = await Promise.all([loadFuelRecords(supabase, to), supabase.from("trucks").select("id, plate_number")]);
      const rep = fuelReport(records, trucks ?? [], { from, to, currency: cur });
      const reading = new Map(rep.readings.map((r) => [r.fill.id, r]));
      const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
      const flagged = new Map<string, string>();
      for (const w of rep.warnings) for (const r of w.records.slice(0, 1)) flagged.set(r.id, w.title);
      rows.push(["Date", "Truck", "Litres", "Odometer km", "Km since last fill", "Km per litre", "Truck's usual km/L", `Amount (${cur})`, "Price per litre", "Station", "Trip", "Driver", "Warning"]);
      for (const f of records.filter((x) => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date))) {
        const r = reading.get(f.id);
        rows.push([f.date, f.truck_id ? plate.get(f.truck_id) : null, r2(f.litres), r2(f.odometer_km), r?.km ?? null, r ? r2(r.kmPerL) : null, r?.usual ? r2(r.usual) : null, r2(f.amount), f.litres ? r2(f.amount / f.litres) : null, f.vendor, f.trip_ref, f.driver, flagged.get(f.id) ?? null]);
      }
      break;
    }
    case "cargo": {
      const settings = await supabase.from("companies").select("cargo_loss_allowance, cargo_shortage_rate").eq("id", company.id).maybeSingle();
      if (settings.error) return new NextResponse("Tanker checks need migration 004.", { status: 409 });
      const allowance = Number(settings.data?.cargo_loss_allowance ?? 0.005);
      const rate = settings.data?.cargo_shortage_rate != null ? Number(settings.data.cargo_shortage_rate) : null;
      const [trips, ms, { data: drv }, { data: trk }] = await Promise.all([
        fetchAll<CTrip>((a, b) => supabase.from("trips").select("id, reference, origin, destination, status, start_date, end_date, truck_id, driver_id").neq("status", "cancelled").gte("start_date", addDays(from, -60)).lte("start_date", to).order("id").range(a, b)),
        fetchAll<CMeasurement>((a, b) =>
          supabase.from("cargo_measurements").select("id, trip_id, stage, product, compartment, litres, temperature_c, litres_15c, seals, seals_intact, document_no, photo_path, source, recorded_at, voided_at").is("voided_at", null).order("id").range(a, b),
        ),
        supabase.from("drivers").select("id, full_name"),
        supabase.from("trucks").select("id, plate_number"),
      ]);
      const dn = new Map((drv ?? []).map((d) => [d.id, d.full_name as string]));
      const tp = new Map((trk ?? []).map((t) => [t.id, t.plate_number as string]));
      const s = cargoSummary(trips, ms, { from, to, allowance, rate, drivers: dn, trucks: tp });
      rows.push(["Trip", "Route", "Delivered", "Truck", "Driver", "Product", "Loaded L", "Delivered L", "Loaded L at 15 °C", "Delivered L at 15 °C", "Compared on", "Shortage L", "Shortage %", "Allowance L", "Beyond allowance L", `Possible charge (${cur})`, "Seals broken", "Result"]);
      for (const c of s.checks)
        rows.push([c.trip.reference, `${c.trip.origin} → ${c.trip.destination}`, c.trip.end_date, c.trip.truck_id ? tp.get(c.trip.truck_id) : null, c.trip.driver_id ? dn.get(c.trip.driver_id) : null, c.product, c.loaded, c.delivered, c.loaded15, c.delivered15, c.basis === "15c" ? "15 °C" : "Plain litres", c.pct != null ? c.shortage : null, pct(c.pct), c.allowed, c.excess, c.charge, c.sealsBroken ? "Yes" : "No", label(c.state)]);
      break;
    }
    case "drivers": {
      const data = await loadDriverData(supabase, period, cur);
      rows.push(["Driver", "Trips started", "Trips delivered", "Km delivered", `Revenue (${cur})`, "On time %", "On-time sample", "Avg days late", "Fuel score", "Fuel readings", "Proof of delivery %", "Road updates %", "Incidents", "Accidents", "Costs sent", "Costs rejected", "Licence expiry", "Uses app"]);
      for (const c of scorecards(data, from, to, today))
        rows.push([c.name, c.started, c.delivered, c.km, r2(c.revenue), pct(c.onTime.value), c.onTime.sample, c.avgLateDays != null ? r2(c.avgLateDays) : null, c.fuel.value != null ? Math.round(c.fuel.value * 100) : null, c.fuel.sample, pct(c.proof.value), pct(c.updates.value), c.incidents, c.accidents, c.costsSent, c.costsRejected, c.licence.expiry, c.usesApp ? "Yes" : "No"]);
      break;
    }
    case "documents": {
      const docs = await supabase.from("documents").select("id, subject, truck_id, driver_id, kind, title, number, issued_on, expires_on, file_path, file_name, created_at, archived_at").is("archived_at", null);
      if (docs.error) return new NextResponse("Documents need migration 004.", { status: 409 });
      const [trucks, drivers] = await Promise.all([
        fetchAll<CTruck>((a, b) => supabase.from("trucks").select("id, plate_number, status, archived_at, insurance_expiry, road_licence_expiry, inspection_expiry").order("id").range(a, b)),
        fetchAll<CDriver>((a, b) => supabase.from("drivers").select("id, full_name, status, archived_at, license_expiry").order("id").range(a, b)),
      ]);
      const c = compliance({ trucks, drivers, docs: (docs.data ?? []) as DocRow[] }, today);
      rows.push(["For", "Owner", "Paper", "Type", "Number", "Expires", "Days left", "State", "File"]);
      for (const i of [...c.items].sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999)))
        rows.push([label(i.subject), i.owner, i.label, DOC_LABELS[i.kind], i.doc?.number, i.expires, i.days, i.state === "soon" ? "Due soon" : label(i.state), i.doc?.file_name ?? (i.doc?.file_path ? "Yes" : null)]);
      break;
    }
  }

  return csvResponse(rows, `${report}-${from}-to-${to}.csv`);
}
