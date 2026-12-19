import type { Metadata } from "next";
import { FinanceView } from "@/components/finance/finance-view";
import { resolvePeriod, todayIn } from "@/lib/period";
import { loadFinance } from "@/lib/queries/finance";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Money reports" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const params = await searchParams;
  const { supabase, company } = await getSession();
  const today = todayIn();
  const period = resolvePeriod(params, today);
  const input = await loadFinance(supabase, period, company.currency);
  return <FinanceView input={input} period={period} today={today} />;
}
