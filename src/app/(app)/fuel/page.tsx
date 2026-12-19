import type { Metadata } from "next";
import { FuelView } from "@/components/fuel/fuel-view";
import { fuelReport } from "@/lib/fuel";
import { resolvePeriod, todayIn } from "@/lib/period";
import { loadFuelRecords } from "@/lib/queries/fuel";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fuel Intelligence" };

export default async function FuelPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; truck?: string }> }) {
  const params = await searchParams;
  const { supabase, company } = await getSession();
  const period = resolvePeriod(params, todayIn());
  const truckId = params.truck && /^[0-9a-f-]{36}$/i.test(params.truck) ? params.truck : null;

  const [records, { data: trucks }] = await Promise.all([
    loadFuelRecords(supabase, period.to),
    supabase.from("trucks").select("id, plate_number").order("plate_number"),
  ]);

  // Signed links to the receipt photos behind the warnings that will be shown.
  const report = fuelReport(truckId ? records.filter((r) => r.truck_id === truckId) : records, trucks ?? [], { from: period.from, to: period.to, currency: company.currency });
  const paths = [...new Set(report.warnings.slice(0, 12).flatMap((w) => w.records.map((r) => r.receipt_path)).filter((x): x is string => !!x))];
  const { data: signed } = paths.length ? await supabase.storage.from("field-photos").createSignedUrls(paths, 3600) : { data: [] };
  const photo = new Map((signed ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));

  return <FuelView records={records} trucks={trucks ?? []} period={period} truckId={truckId} company={company} photo={photo} />;
}
