import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/fetch-all";
import type { FuelRecord } from "@/lib/fuel";

type Row = {
  id: string;
  truck_id: string | null;
  trip_id: string | null;
  expense_date: string;
  litres: number | null;
  odometer_km: number | null;
  amount: number;
  currency: string | null;
  fx_rate: number | null;
  vendor: string | null;
  receipt_path: string | null;
  trip: unknown;
};
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const n = (v: unknown) => (v == null ? null : Number(v));

/**
 * Every fuel expense up to `to`, with its trip and driver. All history is loaded,
 * not just the period: each truck's usual km per litre comes from its past fills.
 */
export async function loadFuelRecords(supabase: SupabaseClient, to: string): Promise<FuelRecord[]> {
  const rows = await fetchAll<Row>((a, b) =>
    supabase
      .from("expenses")
      .select("id, truck_id, trip_id, expense_date, litres, odometer_km, amount, currency, fx_rate, vendor, receipt_path, trip:trips(reference, origin, destination, driver:drivers(full_name))")
      .eq("category", "fuel")
      .lte("expense_date", to)
      .order("id")
      .range(a, b),
  );
  return rows.map((r) => {
    const trip = one(r.trip as { reference: string | null; origin: string; destination: string; driver: unknown } | null);
    const driver = one(trip?.driver as { full_name: string } | null);
    return {
      id: r.id,
      truck_id: r.truck_id,
      trip_id: r.trip_id,
      date: r.expense_date,
      litres: n(r.litres),
      odometer_km: n(r.odometer_km),
      amount: Number(r.amount),
      currency: r.currency,
      fx_rate: n(r.fx_rate),
      vendor: r.vendor,
      receipt_path: r.receipt_path,
      driver: driver?.full_name ?? null,
      route: trip ? `${trip.origin} → ${trip.destination}` : null,
      trip_ref: trip?.reference ?? null,
    };
  });
}
