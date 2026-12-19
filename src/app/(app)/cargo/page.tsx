import type { Metadata } from "next";
import { CargoView } from "@/components/cargo/cargo-view";
import { Card, PageHeader } from "@/components/ui";
import { cargoSummary, checkTrip, type CMeasurement, type CTrip } from "@/lib/cargo";
import { needsMigration } from "@/lib/db-errors";
import { fetchAll } from "@/lib/fetch-all";
import { addDays, resolvePeriod, todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { addMeasurement, saveCargoSettings, voidMeasurement } from "./actions";

export const metadata: Metadata = { title: "Tanker checks" };

export default async function CargoPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; trip?: string; error?: string; message?: string }> }) {
  const params = await searchParams;
  const { supabase, company, can } = await getSession();
  const today = todayIn();
  const period = resolvePeriod(params, today);

  const settings = await supabase.from("companies").select("cargo_loss_allowance, cargo_shortage_rate").eq("id", company.id).maybeSingle();
  if (needsMigration(settings.error)) {
    return (
      <>
        <PageHeader eyebrow="Tanker checks" title="Litres loaded against litres delivered" />
        <Card>
          <p className="font-medium text-fg">One database update needed</p>
          <p className="mt-1 text-sm text-muted">
            Tanker checks need migration 004. In Supabase, open SQL Editor → New query, paste the file <code className="rounded bg-surface-2 px-1">supabase/migrations/004_documents_and_cargo.sql</code> from GitHub, and press Run. It is safe while the app is live.
          </p>
        </Card>
      </>
    );
  }
  const allowance = Number(settings.data?.cargo_loss_allowance ?? 0.005);
  const rate = settings.data?.cargo_shortage_rate != null ? Number(settings.data.cargo_shortage_rate) : null;

  // Trips that could carry a reading in this period, plus anything on the road or about to load.
  const [trips, ms, { data: drivers }, { data: trucks }] = await Promise.all([
    fetchAll<CTrip>((a, b) =>
      supabase
        .from("trips")
        .select("id, reference, origin, destination, status, start_date, end_date, truck_id, driver_id, cargo")
        .neq("status", "cancelled")
        .gte("start_date", addDays(period.from, -60))
        .lte("start_date", period.to > today ? period.to : addDays(period.to, 0))
        .order("start_date", { ascending: false })
        .range(a, b),
    ),
    fetchAll<CMeasurement>((a, b) =>
      supabase
        .from("cargo_measurements")
        .select("id, trip_id, stage, product, compartment, litres, temperature_c, litres_15c, seals, seals_intact, document_no, photo_path, source, recorded_at, voided_at")
        .is("voided_at", null)
        .gte("recorded_at", `${addDays(period.from, -60)}T00:00:00Z`)
        .order("id")
        .range(a, b),
    ),
    supabase.from("drivers").select("id, full_name"),
    supabase.from("trucks").select("id, plate_number"),
  ]);

  const s = cargoSummary(trips, ms, {
    from: period.from,
    to: period.to,
    allowance,
    rate,
    drivers: new Map((drivers ?? []).map((d) => [d.id, d.full_name])),
    trucks: new Map((trucks ?? []).map((t) => [t.id, t.plate_number])),
  });

  const focusId = params.trip && /^[0-9a-f-]{36}$/i.test(params.trip) ? params.trip : null;
  const focusTrip = focusId ? trips.find((t) => t.id === focusId) : null;
  const focus = focusTrip ? (s.checks.find((c) => c.trip.id === focusId) ?? checkTrip(focusTrip, ms.filter((m) => m.trip_id === focusId), allowance, rate)) : null;

  const paths = [...s.checks, ...(focus ? [focus] : [])].flatMap((c) => c.measurements.map((m) => m.photo_path)).filter((x): x is string => !!x);
  const { data: signed } = paths.length ? await supabase.storage.from("field-photos").createSignedUrls(paths, 3600) : { data: [] };
  const photos = new Map((signed ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));

  const openTrips = trips.filter((t) => ["planned", "assigned", "ready", "in_transit", "delayed", "delivered"].includes(t.status)).slice(0, 150);

  return (
    <CargoView
      s={s}
      period={period}
      allowance={allowance}
      rate={rate}
      currency={company.currency}
      focus={focus}
      trips={openTrips}
      plates={new Map((trucks ?? []).map((t) => [t.id, t.plate_number]))}
      driverNames={new Map((drivers ?? []).map((d) => [d.id, d.full_name]))}
      photos={photos}
      canRecord={can("trips")}
      canSettings={can("company")}
      add={addMeasurement}
      remove={voidMeasurement}
      saveSettings={saveCargoSettings}
      error={params.error}
      message={params.message}
    />
  );
}
