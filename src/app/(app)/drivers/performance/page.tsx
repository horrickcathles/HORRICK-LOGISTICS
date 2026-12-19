import type { Metadata } from "next";
import { DriverPerformanceView } from "@/components/drivers/performance-view";
import { scorecards } from "@/lib/drivers";
import { resolvePeriod, todayIn } from "@/lib/period";
import { loadDriverData } from "@/lib/queries/drivers";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Driver performance" };

export default async function DriverPerformancePage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; driver?: string }> }) {
  const params = await searchParams;
  const { supabase, company } = await getSession();
  const today = todayIn();
  const period = resolvePeriod({ period: params.period ?? "quarter", from: params.from, to: params.to }, today);
  const data = await loadDriverData(supabase, period, company.currency);
  const cards = scorecards(data, period.from, period.to, today);
  const driver = params.driver && /^[0-9a-f-]{36}$/i.test(params.driver) ? params.driver : null;
  return <DriverPerformanceView cards={cards} period={period} driverId={driver} currency={company.currency} phase3={data.phase3} />;
}
