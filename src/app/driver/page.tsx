import { signOut } from "@/app/auth/actions";
import { Assistant } from "@/components/assistant";
import { DriverApp, type DEvent, type DSub, type DTrip } from "@/components/driver/driver-app";
import { needsMigration } from "@/lib/db-errors";
import { getLang } from "@/lib/i18n-server";
import { driverDict } from "@/lib/i18n-driver";
import { todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";

export default async function DriverPage() {
  const s = await getSession();
  const lang = await getLang();
  const t = driverDict(lang);

  const [me, trips, subs, events, company] = await Promise.all([
    s.supabase.rpc("my_driver_id"),
    s.supabase.rpc("driver_trips"),
    s.supabase.rpc("driver_my_submissions"),
    s.supabase.rpc("driver_my_events"),
    s.supabase.from("companies").select("phone").eq("id", s.company.id).maybeSingle(),
  ]);

  const state = needsMigration(me.error) || needsMigration(trips.error) ? "needs_update" : me.data ? "ready" : "not_linked";

  return (
    <>
      <DriverApp
        state={state}
        t={t}
        lang={lang}
        name={s.fullName.split(/[\s@]/)[0] || ""}
        email={s.user.email ?? ""}
        company={s.company.name}
        companyId={s.company.id}
        userId={s.user.id}
        currency={s.company.currency}
        phone={(company.data?.phone as string | null) ?? null}
        today={todayIn(s.company.time_zone ?? undefined)}
        trips={(trips.data ?? []) as DTrip[]}
        submissions={(subs.data ?? []) as DSub[]}
        events={(events.data ?? []) as DEvent[]}
        signOut={signOut}
      />
      {state === "ready" && <Assistant lang={lang} mode="driver" />}
    </>
  );
}
