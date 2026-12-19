import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildBriefing, type Briefing } from "@/lib/briefing";
import { fuelReport } from "@/lib/fuel";
import { addDays, resolvePeriod } from "@/lib/period";
import { loadFuelRecords } from "@/lib/queries/fuel";
import { loadOverview, type OverviewData } from "@/lib/queries/overview";

type Company = { currency: string };
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/**
 * Gathers the facts for today's briefing (RLS-scoped to the signed-in company)
 * and ranks them. Pass this month's overview if the page already loaded it.
 */
export async function loadBriefing(supabase: SupabaseClient, company: Company, today: string, monthData?: OverviewData): Promise<Briefing> {
  const period = resolvePeriod({ period: "month" }, today);
  const soon = addDays(today, 2);
  const weekAgo = new Date(Date.parse(today + "T00:00:00Z") - 7 * 86_400_000).toISOString();

  const [data, unassigned, departures, arrivals, overdue, problems, pending, late] = await Promise.all([
    monthData ? Promise.resolve(monthData) : loadOverview(supabase, period, today, null, company.currency),
    supabase
      .from("trips")
      .select("reference, origin, destination, start_date, truck_id, driver_id")
      .in("status", ["draft", "planned", "assigned", "ready"])
      .lte("start_date", soon)
      .or("truck_id.is.null,driver_id.is.null")
      .order("start_date")
      .limit(10),
    supabase.from("trips").select("id", { count: "exact", head: true }).in("status", ["planned", "assigned", "ready"]).eq("start_date", today),
    supabase.from("trips").select("id", { count: "exact", head: true }).in("status", ["in_transit", "delayed"]).eq("expected_arrival", today),
    supabase.from("invoice_summary").select("number, customer_id, balance, due_date, currency, fx_rate").eq("state", "overdue").order("balance", { ascending: false }).limit(3),
    // These two need migration 003; before it runs they simply come back empty.
    supabase
      .from("trip_events")
      .select("id, problem, severity, location, detail, created_at, driver:drivers(full_name), trip:trips(reference)")
      .eq("kind", "problem")
      .is("resolved_at", null)
      .gte("created_at", weekAgo)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("expense_submissions").select("amount").eq("status", "pending"),
    supabase
      .from("trips")
      .select("reference, origin, destination, expected_arrival, status, truck:trucks(plate_number)")
      .or(`status.eq.delayed,and(status.eq.in_transit,expected_arrival.lt.${today})`)
      .order("expected_arrival", { nullsFirst: false })
      .limit(5),
  ]);

  // Fuel warnings from the last 7 days, judged against each truck's full history.
  const fuelRecords = await loadFuelRecords(supabase, today).catch(() => []);
  const { data: fuelTrucks } = fuelRecords.length ? await supabase.from("trucks").select("id, plate_number") : { data: [] };
  const fuel = fuelReport(fuelRecords, fuelTrucks ?? [], { from: addDays(today, -6), to: today, currency: company.currency });
  const fuelPlate = new Map((fuelTrucks ?? []).map((t) => [t.id, t.plate_number]));
  const topFuel = fuel.warnings[0];

  // Other dated documents (migration 004). Truck papers and licences already come through reminders.
  const docsRes = await supabase
    .from("documents")
    .select("subject, kind, title, expires_on, truck:trucks(plate_number), driver:drivers(full_name)")
    .is("archived_at", null)
    .not("expires_on", "is", null)
    .lte("expires_on", addDays(today, 30))
    .order("expires_on")
    .limit(20);
  const LABEL: Record<string, string> = { registration: "Registration card", permit: "Permit", medical: "Medical certificate", contract: "Contract", tax: "Tax certificate", insurance: "Insurance", other: "Document" };
  const documents = (docsRes.error ? [] : (docsRes.data ?? []))
    .filter((d) => !(d.subject === "truck" && ["insurance", "road_licence", "inspection"].includes(d.kind)) && !(d.subject === "driver" && d.kind === "driving_licence"))
    .map((d) => ({
      label: (d.title as string | null)?.trim() || LABEL[d.kind as string] || "Document",
      owner: d.subject === "truck" ? (one(d.truck as { plate_number: string } | { plate_number: string }[] | null)?.plate_number ?? "A truck") : d.subject === "driver" ? (one(d.driver as { full_name: string } | { full_name: string }[] | null)?.full_name ?? "A driver") : "Company",
      date: d.expires_on as string,
    }));

  const custIds = [...new Set((overdue.data ?? []).map((i) => i.customer_id))];
  const { data: customers } = custIds.length ? await supabase.from("customers").select("id, name").in("id", custIds) : { data: [] };
  const custName = new Map((customers ?? []).map((c) => [c.id, c.name as string]));
  const o = data.overview;

  return buildBriefing({
    today,
    currency: company.currency,
    month: o.current,
    lastMonth: o.previous,
    fleet: { total: o.fleet.total, onTrip: o.fleet.onTrip, available: o.fleet.available, maintenance: o.fleet.maintenance },
    trips: { inTransit: o.tripCounts.inTransit, delayed: o.tripCounts.delayed, departuresToday: departures.count ?? 0, arrivalsDueToday: arrivals.count ?? 0 },
    delayed: (late.data ?? []).map((t) => ({
      reference: t.reference,
      route: `${t.origin} → ${t.destination}`,
      plate: one(t.truck as { plate_number: string } | { plate_number: string }[] | null)?.plate_number ?? null,
      expected: t.expected_arrival,
      markedDelayed: t.status === "delayed",
    })),
    problems: (problems.data ?? []).map((p) => ({
      id: p.id,
      driver: one(p.driver as { full_name: string } | { full_name: string }[] | null)?.full_name ?? null,
      problem: p.problem ?? "other",
      severity: p.severity,
      location: p.location,
      detail: p.detail,
      at: p.created_at,
      reference: one(p.trip as { reference: string } | { reference: string }[] | null)?.reference ?? null,
    })),
    unassigned: (unassigned.data ?? []).map((t) => ({
      reference: t.reference,
      route: `${t.origin} → ${t.destination}`,
      start_date: t.start_date,
      missing: [...(t.truck_id ? [] : ["truck" as const]), ...(t.driver_id ? [] : ["driver" as const])],
    })),
    overdueInvoices: (overdue.data ?? []).map((i) => ({
      number: i.number,
      customer: custName.get(i.customer_id) ?? "a customer",
      balance: Number(i.balance) * (i.currency === company.currency ? 1 : Number(i.fx_rate) || 1),
      due_date: i.due_date,
    })),
    receivables: data.receivables,
    reminders: data.reminders,
    licences: data.licences.map((d) => ({ full_name: d.full_name, license_expiry: d.license_expiry as string })),
    documents,
    fuel: {
      count: fuel.warnings.filter((w) => w.severity !== "low").length,
      high: fuel.warnings.filter((w) => w.severity === "high").length,
      extraCost: fuel.extraCost,
      top: topFuel && topFuel.severity !== "low" ? `${topFuel.truck_id ? `${fuelPlate.get(topFuel.truck_id) ?? "A truck"}: ` : ""}${topFuel.title.toLowerCase()}` : null,
    },
    pendingApprovals: {
      count: (pending.data ?? []).length,
      total: (pending.data ?? []).reduce((s, r) => s + Number(r.amount), 0),
    },
  });
}
