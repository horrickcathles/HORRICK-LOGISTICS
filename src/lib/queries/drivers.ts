import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DDriver, DEvent, DSubmission, DTripRow } from "@/lib/drivers";
import { fetchAll } from "@/lib/fetch-all";
import { fuelReport } from "@/lib/fuel";
import type { Period } from "@/lib/period";
import { hasPhase3 } from "@/lib/phase";
import { loadFuelRecords } from "@/lib/queries/fuel";

/** Everything the driver scorecards need for a period, RLS-scoped to the company. */
export async function loadDriverData(supabase: SupabaseClient, period: Period, currency: string) {
  const phase3 = await hasPhase3(supabase);
  const [drivers, trips, events, submissions, fuel, trucks] = await Promise.all([
    fetchAll<DDriver>((a, b) => supabase.from("drivers").select((phase3 ? "id, full_name, status, license_expiry, archived_at, user_id" : "id, full_name, status, license_expiry, archived_at") as "*").order("id").range(a, b)),
    fetchAll<DTripRow>((a, b) =>
      supabase
        .from("trips")
        .select("id, reference, driver_id, truck_id, origin, destination, status, start_date, end_date, expected_arrival, distance_km, revenue")
        .not("driver_id", "is", null)
        .lte("start_date", period.to)
        .or(`start_date.gte.${period.from},end_date.gte.${period.from},status.in.(in_transit,delayed)`)
        .order("id")
        .range(a, b),
    ),
    phase3
      ? fetchAll<DEvent>((a, b) =>
          supabase
            .from("trip_events")
            .select("driver_id, trip_id, kind, problem, severity, photo_path, created_at")
            .gte("created_at", `${period.from}T00:00:00Z`)
            .lte("created_at", `${period.to}T23:59:59Z`)
            .order("id")
            .range(a, b),
        )
      : Promise.resolve([] as DEvent[]),
    phase3
      ? fetchAll<DSubmission>((a, b) => supabase.from("expense_submissions").select("driver_id, status, amount, spent_on").gte("spent_on", period.from).lte("spent_on", period.to).order("id").range(a, b))
      : Promise.resolve([] as DSubmission[]),
    loadFuelRecords(supabase, period.to),
    supabase.from("trucks").select("id, plate_number"),
  ]);
  const readings = fuelReport(fuel, trucks.data ?? [], { from: period.from, to: period.to, currency }).readings;
  return { drivers, trips, events, submissions, readings, phase3 };
}
