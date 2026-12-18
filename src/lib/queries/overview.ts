import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chunk, fetchAll } from "@/lib/fetch-all";
import { computeOverview, receivables, type ExpenseRow, type TripRow, type TruckRow } from "@/lib/metrics";
import { addMonths, monthStart, type Period } from "@/lib/period";

/**
 * Loads exactly the rows the overview needs (all pages, RLS-scoped to the
 * signed-in user's company) and hands them to the metrics engine.
 */
export async function loadOverview(supabase: SupabaseClient, period: Period, today: string, truckFilter: string | null, currency: string) {
  const trendFrom = monthStart(addMonths(period.to, -5));
  const earliest = [period.prevFrom, trendFrom].sort()[0];

  const tripCols = "id, reference, truck_id, driver_id, client_name, origin, destination, distance_km, start_date, end_date, expected_arrival, status, revenue";
  const expenseCols = "id, truck_id, trip_id, category, amount, expense_date";

  const in30 = new Date(Date.parse(today) + 30 * 86_400_000).toISOString().slice(0, 10);
  type FleetRow = TruckRow & { insurance_expiry: string | null; road_licence_expiry: string | null; inspection_expiry: string | null; odometer_km: number | null };
  const [trucks, trips, expenses, licences, recentTrips, recentExpenses, invoices, maintenance] = await Promise.all([
    fetchAll<FleetRow>((a, b) =>
      supabase.from("trucks").select("id, plate_number, status, archived_at, insurance_expiry, road_licence_expiry, inspection_expiry, odometer_km").order("id").range(a, b),
    ),
    // Trips that touch any window we report on, plus everything currently in transit.
    fetchAll<TripRow>((a, b) =>
      supabase
        .from("trips")
        .select(tripCols)
        .or(`and(start_date.lte.${period.to},or(start_date.gte.${earliest},end_date.gte.${earliest})),status.in.(in_transit,planned)`)
        .order("id")
        .range(a, b),
    ),
    fetchAll<ExpenseRow>((a, b) =>
      supabase.from("expenses").select(expenseCols).gte("expense_date", earliest).lte("expense_date", period.to).order("id").range(a, b),
    ),
    supabase
      .from("drivers")
      .select("id, full_name, license_expiry")
      .neq("status", "inactive")
      .not("license_expiry", "is", null)
      .is("archived_at", null)
      .lte("license_expiry", in30)
      .order("license_expiry")
      .limit(8),
    supabase.from("trips").select("id, reference, origin, destination, status, revenue, created_at").order("created_at", { ascending: false }).limit(6),
    supabase.from("expenses").select("id, category, amount, created_at, truck_id").order("created_at", { ascending: false }).limit(6),
    fetchAll<{ balance: number; state: string; currency: string; fx_rate: number | null; due_date: string }>((a, b) =>
      supabase.from("invoice_summary").select("id, balance, state, currency, fx_rate, due_date").neq("status", "void").order("id").range(a, b),
    ),
    supabase.from("maintenance_records").select("truck_id, service_date, next_service_date, next_service_km").order("service_date", { ascending: false }).limit(2000),
  ]);

  // Every expense linked to a trip that started in the period, whatever its date.
  const periodTripIds = trips.filter((t) => t.start_date >= period.from && t.start_date <= period.to && t.status !== "cancelled").map((t) => t.id);
  const linkedPages = await Promise.all(
    chunk(periodTripIds).map((ids) =>
      fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select(expenseCols).in("trip_id", ids).order("id").range(a, b)),
    ),
  );

  const overview = computeOverview({ trucks, trips, expenses, tripLinkedExpenses: linkedPages.flat(), period, today, truckFilter });

  const plate = new Map(trucks.map((t) => [t.id, t.plate_number]));
  const activity = [
    ...(recentTrips.data ?? []).map((t) => ({
      id: `trip-${t.id}`,
      at: t.created_at as string,
      kind: "trip" as const,
      title: `${t.origin} → ${t.destination}`,
      status: t.status as string,
      amount: Number(t.revenue),
    })),
    ...(recentExpenses.data ?? []).map((e) => ({
      id: `exp-${e.id}`,
      at: e.created_at as string,
      kind: "expense" as const,
      title: `${e.category.charAt(0).toUpperCase() + e.category.slice(1)}${e.truck_id && plate.get(e.truck_id) ? ` · ${plate.get(e.truck_id)}` : ""}`,
      status: e.category as string,
      amount: -Number(e.amount),
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 7);

  // Compliance & service reminders (actual dates from your records, not predictions)
  const latestService = new Map<string, { next_service_date: string | null; next_service_km: number | null }>();
  for (const m of maintenance.data ?? []) if (!latestService.has(m.truck_id)) latestService.set(m.truck_id, m);
  const reminders: { id: string; label: string; detail: string; date: string | null; overdue: boolean }[] = [];
  for (const t of trucks) {
    if (t.archived_at) continue;
    for (const [label, d] of [["Insurance", t.insurance_expiry], ["Road licence", t.road_licence_expiry], ["Inspection", t.inspection_expiry]] as const) {
      if (d && d <= in30) reminders.push({ id: `${t.id}-${label}`, label: `${t.plate_number} · ${label}`, detail: d < today ? "expired" : "expires", date: d, overdue: d < today });
    }
    const s = latestService.get(t.id);
    if (s?.next_service_date && s.next_service_date <= in30)
      reminders.push({ id: `${t.id}-svc`, label: `${t.plate_number} · Service`, detail: s.next_service_date < today ? "overdue since" : "due", date: s.next_service_date, overdue: s.next_service_date < today });
    else if (s?.next_service_km && t.odometer_km && Number(t.odometer_km) >= Number(s.next_service_km) - 1000)
      reminders.push({ id: `${t.id}-km`, label: `${t.plate_number} · Service`, detail: `due at ${Number(s.next_service_km).toLocaleString("en-US")} km`, date: null, overdue: Number(t.odometer_km) >= Number(s.next_service_km) });
  }
  reminders.sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.date ?? "").localeCompare(b.date ?? ""));

  const onRoad = trips
    .filter((t) => t.status === "in_transit" || t.status === "delayed")
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((t) => ({
      id: t.id,
      origin: t.origin,
      destination: t.destination,
      start_date: t.start_date,
      plate: (t.truck_id && plate.get(t.truck_id)) || null,
      late: t.status === "delayed" || (!!t.expected_arrival && t.expected_arrival < today),
    }));

  return {
    overview,
    trucks: trucks.filter((t) => !t.archived_at).map((t) => ({ id: t.id, plate: t.plate_number })).sort((a, b) => a.plate.localeCompare(b.plate)),
    receivables: receivables(invoices, currency),
    reminders: reminders.slice(0, 8),
    licences: licences.data ?? [],
    activity,
    onRoad,
    hasAnyData: trucks.length > 0 || trips.length > 0 || expenses.length > 0,
  };
}

export type OverviewData = Awaited<ReturnType<typeof loadOverview>>;
