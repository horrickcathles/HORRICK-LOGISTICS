import { Truck as TruckIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { money, shortDate } from "@/lib/format";
import { getSession } from "@/lib/session";

export default async function DashboardPage() {
  const { supabase, company, fullName } = await getSession();

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const monthName = now.toLocaleDateString("en-GB", { month: "long" });

  const [{ data: trucks }, { data: drivers }, { data: monthTrips }, { data: monthExpenses }, { data: onRoad }, { data: licences }] =
    await Promise.all([
      supabase.from("trucks").select("id, plate_number, status"),
      supabase.from("drivers").select("id, status"),
      supabase.from("trips").select("id, truck_id, revenue, status").gte("start_date", monthStart).neq("status", "cancelled"),
      supabase.from("expenses").select("truck_id, amount, category").gte("expense_date", monthStart),
      supabase
        .from("trips")
        .select("id, origin, destination, start_date, truck_id, driver_id, cargo")
        .eq("status", "in_transit")
        .order("start_date"),
      supabase
        .from("drivers")
        .select("id, full_name, license_expiry")
        .neq("status", "inactive")
        .not("license_expiry", "is", null)
        .lte("license_expiry", in30)
        .order("license_expiry"),
    ]);

  const { data: roadDrivers } = await supabase
    .from("drivers")
    .select("id, full_name")
    .in("id", (onRoad ?? []).map((t) => t.driver_id).filter(Boolean) as string[]);

  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const driverName = new Map((roadDrivers ?? []).map((d) => [d.id, d.full_name]));

  const revenue = (monthTrips ?? []).reduce((s, t) => s + Number(t.revenue), 0);
  const costs = (monthExpenses ?? []).reduce((s, e) => s + Number(e.amount), 0);
  const fuel = (monthExpenses ?? []).filter((e) => e.category === "fuel").reduce((s, e) => s + Number(e.amount), 0);
  const profit = revenue - costs;
  const delivered = (monthTrips ?? []).filter((t) => t.status === "delivered").length;

  const truckCount = trucks?.length ?? 0;
  const activeTrucks = (trucks ?? []).filter((t) => t.status === "active").length;
  const inWorkshop = (trucks ?? []).filter((t) => t.status === "maintenance").length;
  const busyTrucks = new Set((onRoad ?? []).map((t) => t.truck_id).filter(Boolean)).size;

  // Profit per truck this month
  const perTruck = new Map<string, number>();
  for (const t of monthTrips ?? []) if (t.truck_id) perTruck.set(t.truck_id, (perTruck.get(t.truck_id) ?? 0) + Number(t.revenue));
  for (const e of monthExpenses ?? []) if (e.truck_id) perTruck.set(e.truck_id, (perTruck.get(e.truck_id) ?? 0) - Number(e.amount));
  const ranked = [...perTruck.entries()].sort((a, b) => b[1] - a[1]);
  const maxAbs = Math.max(1, ...ranked.map(([, v]) => Math.abs(v)));

  const isNew = truckCount === 0 && (drivers?.length ?? 0) === 0;
  const firstName = fullName.split(/[\s@]/)[0];

  return (
    <>
      <PageHeader title={`Habari, ${firstName}`} description={`${company.name}: how ${monthName} is going so far.`} />

      {isNew && (
        <section className="mb-8 rounded-lg border border-line bg-white p-6">
          <h2 className="display text-lg font-bold">Get your fleet set up</h2>
          <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            {[
              { href: "/trucks", title: "Add your trucks", text: "Plate number, make and capacity." },
              { href: "/drivers", title: "Add your drivers", text: "Phone and licence expiry, so you get reminders." },
              { href: "/trips", title: "Record a trip", text: "Then log fuel against it to see its profit." },
            ].map((s, i) => (
              <li key={s.href}>
                <Link href={s.href} className="flex h-full gap-3 rounded-md border border-line p-4 hover:border-ink">
                  <span className="grid size-7 shrink-0 place-items-center rounded bg-signal font-bold">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{s.title}</span>
                    <span className="text-muted">{s.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Money this month */}
      <section className="grid overflow-hidden rounded-lg border border-line bg-white sm:grid-cols-3">
        <div className="border-b border-line p-5 sm:border-r sm:border-b-0">
          <p className="text-sm text-muted">Earned in {monthName}</p>
          <p className="display mt-1 text-2xl font-bold">{money(revenue, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">
            {monthTrips?.length ?? 0} trips, {delivered} delivered
          </p>
        </div>
        <div className="border-b border-line p-5 sm:border-r sm:border-b-0">
          <p className="text-sm text-muted">Spent in {monthName}</p>
          <p className="display mt-1 text-2xl font-bold">{money(costs, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">Fuel {money(fuel, company.currency)}</p>
        </div>
        <div className={`p-5 ${profit < 0 ? "bg-brake-soft" : "bg-moss-soft"}`}>
          <p className="text-sm text-muted">Profit</p>
          <p className={`display mt-1 text-2xl font-bold ${profit < 0 ? "text-brake" : "text-moss"}`}>{money(profit, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">{revenue > 0 ? `${Math.round((profit / revenue) * 100)}% margin` : "No revenue yet"}</p>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {/* On the road — the signature element */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-lg font-bold">On the road</h2>
            <p className="text-sm text-muted">
              {busyTrucks} of {truckCount} trucks moving
            </p>
          </div>
          {(onRoad ?? []).length === 0 ? (
            <EmptyState title="No trucks on the road">
              Set a trip to &ldquo;In transit&rdquo; on the <Link href="/trips" className="underline">Trips page</Link> and it shows up here.
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {(onRoad ?? []).map((t) => (
                <li key={t.id} className="rounded-lg bg-ink p-4 text-white">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold">{t.origin}</span>
                    <span className="font-semibold text-right">{t.destination}</span>
                  </div>
                  <div className="relative my-3 flex items-center" aria-hidden>
                    <span className="size-2.5 rounded-full bg-white" />
                    <span className="h-0.5 flex-1 bg-[repeating-linear-gradient(90deg,var(--color-signal)_0_14px,transparent_14px_24px)]" />
                    <span className="size-2.5 rounded-full border-2 border-white" />
                    <span className="absolute left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded bg-signal text-ink">
                      <TruckIcon size={16} />
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-white/65">
                    <span>
                      {(t.truck_id && plate.get(t.truck_id)) || "No truck"} · {(t.driver_id && driverName.get(t.driver_id)) || "No driver"}
                    </span>
                    <span>
                      {t.cargo ? `${t.cargo}, ` : ""}left {shortDate(t.start_date)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-8">
          <section>
            <h2 className="display mb-3 text-lg font-bold">Fleet</h2>
            <dl className="grid grid-cols-3 rounded-lg border border-line bg-white text-center">
              <div className="p-4">
                <dt className="text-xs text-muted">Trucks</dt>
                <dd className="display text-2xl font-bold">{truckCount}</dd>
              </div>
              <div className="border-x border-line p-4">
                <dt className="text-xs text-muted">Ready</dt>
                <dd className="display text-2xl font-bold text-moss">{activeTrucks}</dd>
              </div>
              <div className="p-4">
                <dt className="text-xs text-muted">In workshop</dt>
                <dd className="display text-2xl font-bold">{inWorkshop}</dd>
              </div>
            </dl>
          </section>

          {ranked.length > 0 && (
            <section>
              <h2 className="display mb-3 text-lg font-bold">Profit by truck, {monthName}</h2>
              <ul className="space-y-2 rounded-lg border border-line bg-white p-4 text-sm">
                {ranked.slice(0, 6).map(([id, v]) => (
                  <li key={id} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3">
                    <span className="truncate font-semibold">{plate.get(id) ?? "—"}</span>
                    <span className="h-2 rounded-full bg-paper">
                      <span
                        className={`block h-2 rounded-full ${v < 0 ? "bg-brake" : "bg-moss"}`}
                        style={{ width: `${(Math.abs(v) / maxAbs) * 100}%` }}
                      />
                    </span>
                    <span className={`whitespace-nowrap ${v < 0 ? "text-brake" : ""}`}>{money(v, company.currency)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(licences ?? []).length > 0 && (
            <section>
              <h2 className="display mb-3 text-lg font-bold">Licences to renew</h2>
              <ul className="divide-y divide-line rounded-lg border border-signal bg-signal-soft text-sm">
                {(licences ?? []).map((d) => (
                  <li key={d.id} className="flex justify-between gap-3 px-4 py-3">
                    <span className="font-semibold">{d.full_name}</span>
                    <span className={d.license_expiry! < now.toISOString().slice(0, 10) ? "font-semibold text-brake" : ""}>
                      {d.license_expiry! < now.toISOString().slice(0, 10) ? "Expired " : "Expires "}
                      {shortDate(d.license_expiry)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
