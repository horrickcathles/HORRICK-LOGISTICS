import type { Metadata } from "next";
import { DispatchView, type DispatchEvent as Ev, type DispatchTrip as Trip } from "@/components/dispatch/dispatch-view";
import { needsMigration } from "@/lib/db-errors";
import { fetchAll } from "@/lib/fetch-all";
import { addDays, todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Dispatch" };

export default async function DispatchPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { error, message } = await searchParams;
  const { supabase, can } = await getSession();
  const editable = can("trips");
  const today = todayIn();
  const since = addDays(today, -180);
  let outdated = false;

  const tripCols = "id, reference, truck_id, driver_id, client_name, origin, destination, status, start_date, expected_arrival, end_date, cargo, cargo_weight_tonnes";
  const loadTrips = (cols: string) =>
    fetchAll<Trip>((a, b) =>
      supabase.from("trips").select(cols).or(`start_date.gte.${since},status.in.(draft,planned,assigned,ready,in_transit,delayed)`).order("id").range(a, b) as unknown as PromiseLike<{ data: Trip[] | null; error: { message: string } | null }>,
    );
  const [trips, trucksRes, driversFull, eventsRes] = await Promise.all([
    loadTrips(`${tripCols}, driver_instructions`).catch(() => {
      outdated = true;
      return loadTrips(tripCols);
    }),
    supabase.from("trucks").select("id, plate_number, status, capacity_tonnes, insurance_expiry, road_licence_expiry, inspection_expiry").is("archived_at", null).order("plate_number"),
    supabase.from("drivers").select("id, full_name, status, license_expiry, phone, user_id").is("archived_at", null).order("full_name"),
    supabase.from("trip_events").select("id, trip_id, driver_id, kind, problem, severity, detail, location, created_at, resolved_at").gte("created_at", `${addDays(today, -30)}T00:00:00Z`).order("created_at", { ascending: false }).limit(400),
  ]);
  let drivers = driversFull.data as { id: string; full_name: string; status: string; license_expiry: string | null; phone: string | null; user_id?: string | null }[] | null;
  if (needsMigration(driversFull.error)) {
    outdated = true;
    drivers = (await supabase.from("drivers").select("id, full_name, status, license_expiry, phone").is("archived_at", null).order("full_name")).data;
  }
  if (needsMigration(eventsRes.error)) outdated = true;

  return (
    <DispatchView
      trips={trips}
      trucks={trucksRes.data ?? []}
      people={drivers ?? []}
      events={(eventsRes.data ?? []) as Ev[]}
      today={today}
      editable={editable}
      outdated={outdated}
      error={error}
      message={message}
    />
  );
}
