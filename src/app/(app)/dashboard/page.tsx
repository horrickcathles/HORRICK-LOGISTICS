import type { Metadata } from "next";
import { BriefingCard } from "@/components/overview/briefing-card";
import { OverviewView } from "@/components/overview/overview-view";
import { getDict } from "@/lib/i18n-server";
import { resolvePeriod, todayIn } from "@/lib/period";
import { loadBriefing } from "@/lib/queries/briefing";
import { loadOverview } from "@/lib/queries/overview";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Executive Overview" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; truck?: string }>;
}) {
  const params = await searchParams;
  const { supabase, company, fullName } = await getSession();

  const today = todayIn();
  const period = resolvePeriod(params, today);
  const truck = params.truck && /^[0-9a-f-]{36}$/i.test(params.truck) ? params.truck : null;

  const [data, { t, lang }] = await Promise.all([loadOverview(supabase, period, today, truck, company.currency), getDict()]);
  // The briefing is always about today and this month, for the whole fleet; reuse the data when the page shows exactly that.
  const briefing = await loadBriefing(supabase, company, today, period.key === "month" && !truck ? data : undefined);

  return (
    <OverviewView
      top={<BriefingCard b={briefing} companyId={company.id} lang={lang} />}
      data={data}
      period={period}
      currency={company.currency}
      company={company.name}
      firstName={fullName.split(/[\s@]/)[0] || "there"}
      truck={truck}
      today={today}
      t={t}
      lang={lang}
    />
  );
}
