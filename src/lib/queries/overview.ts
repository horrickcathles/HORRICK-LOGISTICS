import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chunk, fetchAll } from "@/lib/fetch-all";
import { computeOverview, type ExpenseRow, type TripRow, type TruckRow } from "@/lib/metrics";
import { addMonths, monthStart, type Period } from "@/lib/period";

/**
 * Loads exactly the rows the overview needs (all pages, RLS-scoped to the
 * signed-in user's company) and hands them to the metrics engine.
 */
export async function loadOverview(supabase: SupabaseClient, period: Period, today: string, truckFilter?: string | null) {
  const trendFrom = monthStart(addMonths(period.to, -5));
  const earliest = [period.prevFrom, trendFrom].sort()[0];

  const tripCols = "id, truck_id, driver_id, client_name, origin, destination, distance_km, start_date, end_date, status, revenue";
  const expenseCols = "id, truck_id, trip_id, category, amount, expense_date";

  const [trucks, trips, expenses, licences, recentTrips, recentExpenses] = await Promise.all([
    fetchAll<TruckRow>((a, b) => supabase.from("trucks").select("id, plate_number, status").order("id").range(a, b)),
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
      .lte("license_expiry", new Date(Date.parse(today) + 30 * 86_400_000).toISOString().slice(0, 10))
      .order("license_expiry")
      .limit(8),
    supabase.from("trips").select("id, origin, destination, status, revenue, created_at").order("created_at", { ascending: false }).limit(6),
    supabase.from("expenses").select("id, category, amount, created_at, truck_id").order("created_at", { ascending: false }).limit(6),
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

  const onRoad = trips
    .filter((t) => t.status === "in_transit")
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((t) => ({ id: t.id, origin: t.origin, destination: t.destination, start_date: t.start_date, plate: (t.truck_id && plate.get(t.truck_id)) || null }));

  return {
    overview,
    trucks: trucks.map((t) => ({ id: t.id, plate: t.plate_number })).sort((a, b) => a.plate.localeCompare(b.plate)),
    licences: licences.data ?? [],
    activity,
    onRoad,
    hasAnyData: trucks.length > 0 || trips.length > 0 || expenses.length > 0,
  };
}

export type OverviewData = Awaited<ReturnType<typeof loadOverview>>;
