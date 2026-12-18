import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, CardHeader, Field, FormGrid, Input, Notice, PageHeader, Select, StatusPill, SubmitButton, Textarea } from "@/components/ui";
import { fetchAll } from "@/lib/fetch-all";
import { label, money, number, shortDate } from "@/lib/format";
import { cents, lifetimeByTruck, major, type ExpenseRow, type TripRow } from "@/lib/metrics";
import { todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { OWNERSHIP, type Truck } from "@/lib/types";
import { updateTruck } from "../actions";

export const metadata: Metadata = { title: "Vehicle profile" };

export default async function TruckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; message?: string }> }) {
  const { id } = await params;
  const { error, message } = await searchParams;
  const { supabase, company, can } = await getSession();
  const today = todayIn();
  const in30 = new Date(Date.parse(today) + 30 * 86_400_000).toISOString().slice(0, 10);

  const { data: truck } = await supabase.from("trucks").select("*").eq("id", id).maybeSingle<Truck>();
  if (!truck) notFound();

  const [trips, expenses, { data: maintenance }] = await Promise.all([
    fetchAll<TripRow & { reference: string | null }>((a, b) =>
      supabase.from("trips").select("id, reference, truck_id, origin, destination, distance_km, start_date, end_date, status, revenue").eq("truck_id", id).order("start_date", { ascending: false }).range(a, b),
    ),
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, category, amount, expense_date").eq("truck_id", id).order("id").range(a, b)),
    supabase.from("maintenance_records").select("id, kind, description, service_date, odometer_km, parts_cost, labour_cost, next_service_date, next_service_km").eq("truck_id", id).order("service_date", { ascending: false }).limit(10),
  ]);

  // Expenses logged on this truck's trips without the truck set still belong to it.
  const tripIds = trips.map((t) => t.id);
  let tripExpenses: ExpenseRow[] = [];
  for (let i = 0; i < tripIds.length; i += 150) {
    const ids = tripIds.slice(i, i + 150);
    tripExpenses = tripExpenses.concat(
      await fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, category, amount, expense_date").in("trip_id", ids).is("truck_id", null).order("id").range(a, b)),
    );
  }
  const allExpenses = [...expenses, ...tripExpenses];
  const life = lifetimeByTruck(trips, allExpenses).get(id) ?? { revenue: 0, expenses: 0, profit: 0, trips: 0 };
  const live = trips.filter((t) => t.status !== "cancelled");
  const km = live.reduce((s, t) => s + (Number(t.distance_km) || 0), 0);
  const byCat = new Map<string, number>();
  for (const e of allExpenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + cents(e.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const editable = can("fleet");

  const docs = [
    ["Insurance", truck.insurance_expiry],
    ["Road licence", truck.road_licence_expiry],
    ["Inspection", truck.inspection_expiry],
  ] as const;

  return (
    <>
      <Link href="/trucks" className="mb-3 inline-block text-sm text-muted hover:text-fg">
        ← Fleet
      </Link>
      <PageHeader
        eyebrow={[truck.vehicle_type, truck.ownership && label(truck.ownership)].filter(Boolean).join(" · ") || "Vehicle profile"}
        title={truck.plate_number}
        description={[truck.make, truck.model, truck.year].filter(Boolean).join(" ") || undefined}
      >
        <div className="flex items-center gap-2">
          {truck.archived_at ? <Badge>Archived</Badge> : <StatusPill status={truck.status} />}
          {can("maintenance") && <ButtonLink href={`/maintenance?add=1&truck=${id}`} variant="secondary">Log service</ButtonLink>}
        </div>
      </PageHeader>
      <Notice error={error} message={message} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Revenue (all time)", money(life.revenue, company.currency), `${life.trips} trips`],
          ["Expenses (all time)", money(life.expenses, company.currency), "Fuel, repairs, allowances…"],
          ["Operating profit", money(life.profit, company.currency), life.revenue ? `${Math.round((life.profit / life.revenue) * 100)}% margin` : "—"],
          ["Distance on trips", `${number(km)} km`, km ? `${money(life.revenue / km, company.currency)} revenue / km` : "Add distances to trips"],
        ].map(([t, v, sub], i) => (
          <Card key={t} className={i === 2 ? "spotlight dark" : ""}>
            <p className="text-xs text-muted">{t}</p>
            <p className={`display num mt-1 text-xl font-semibold ${i === 2 && life.profit < 0 ? "text-neg" : "text-fg"}`}>{v}</p>
            <p className="mt-1 text-xs text-muted">{sub}</p>
          </Card>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Documents" description="Expiry dates, with 30-day warnings" />
          <ul className="space-y-2.5 text-sm">
            {docs.map(([name, d]) => (
              <li key={name} className="flex items-center justify-between">
                <span className="text-fg-2">{name}</span>
                {d ? (
                  <Badge tone={d < today ? "neg" : d <= in30 ? "warn" : "pos"}>
                    {d < today ? "Expired" : "Valid to"} {shortDate(d)}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted">Not recorded</span>
                )}
              </li>
            ))}
            <li className="flex items-center justify-between border-t border-line pt-2.5">
              <span className="text-fg-2">Odometer</span>
              <span className="num">{truck.odometer_km ? `${number(truck.odometer_km)} km` : "—"}</span>
            </li>
          </ul>
        </Card>
        <Card>
          <CardHeader title="Cost breakdown" description="All time" />
          {cats.length === 0 ? (
            <p className="text-sm text-muted">No expenses linked to this truck yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {cats.map(([c, v]) => (
                <li key={c}>
                  <div className="flex justify-between">
                    <span className="text-fg-2">{label(c)}</span>
                    <span className="num">{money(major(v), company.currency)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                    <div className="h-1.5 rounded-full bg-series-1" style={{ width: `${(v / cats[0][1]) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Service history" action={<Link href="/maintenance" className="text-xs text-accent-fg hover:underline">All</Link>} />
          {(maintenance ?? []).length === 0 ? (
            <p className="text-sm text-muted">No services or repairs logged.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {(maintenance ?? []).slice(0, 6).map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate">{m.description}</span>
                    <span className="text-xs text-muted">
                      {shortDate(m.service_date)} · {label(m.kind)}
                      {m.odometer_km ? ` · ${number(m.odometer_km)} km` : ""}
                    </span>
                  </span>
                  <span className="num shrink-0 text-xs">{money(Number(m.parts_cost) + Number(m.labour_cost), company.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-3" padded={false}>
        <div className="p-5 pb-2">
          <CardHeader title="Recent trips" />
        </div>
        {trips.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-muted">No trips yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {trips.slice(0, 8).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="min-w-0 truncate">
                  <span className="mr-2 font-mono text-xs text-muted">{t.reference}</span>
                  {t.origin} → {t.destination} <span className="text-muted">· {shortDate(t.start_date)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="num">{money(t.revenue, company.currency)}</span>
                  <StatusPill status={t.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editable && (
        <Card className="mt-3">
          <CardHeader title="Edit vehicle profile" />
          <form action={updateTruck}>
            <input type="hidden" name="id" value={truck.id} />
            <FormGrid>
              <Field label="Plate number">
                <Input name="plate_number" defaultValue={truck.plate_number} required />
              </Field>
              <Field label="Make">
                <Input name="make" defaultValue={truck.make ?? ""} />
              </Field>
              <Field label="Model">
                <Input name="model" defaultValue={truck.model ?? ""} />
              </Field>
              <Field label="Year">
                <Input name="year" type="number" min={1980} max={2100} defaultValue={truck.year ?? ""} />
              </Field>
              <Field label="Type">
                <Input name="vehicle_type" defaultValue={truck.vehicle_type ?? ""} placeholder="Prime mover, tipper, tanker…" />
              </Field>
              <Field label="Capacity (tonnes)">
                <Input name="capacity_tonnes" type="number" step="0.1" min={0} defaultValue={truck.capacity_tonnes ?? ""} />
              </Field>
              <Field label="VIN / chassis number">
                <Input name="vin" defaultValue={truck.vin ?? ""} />
              </Field>
              <Field label="Engine">
                <Input name="engine" defaultValue={truck.engine ?? ""} placeholder="e.g. DC13 460hp" />
              </Field>
              <Field label="Ownership">
                <Select name="ownership" placeholder="—" defaultValue={truck.ownership ?? ""} options={OWNERSHIP} />
              </Field>
              <Field label="Acquired on">
                <Input name="acquisition_date" type="date" defaultValue={truck.acquisition_date ?? ""} />
              </Field>
              <Field label={`Acquisition cost (${company.currency})`}>
                <Input name="acquisition_cost" type="number" min={0} step="any" defaultValue={truck.acquisition_cost ?? ""} />
              </Field>
              <Field label="Odometer (km)">
                <Input name="odometer_km" type="number" min={0} defaultValue={truck.odometer_km ?? ""} />
              </Field>
              <Field label="Service every (km)">
                <Input name="service_interval_km" type="number" min={1} defaultValue={truck.service_interval_km ?? ""} />
              </Field>
              <Field label="Insurance expiry">
                <Input name="insurance_expiry" type="date" defaultValue={truck.insurance_expiry ?? ""} />
              </Field>
              <Field label="Road licence expiry">
                <Input name="road_licence_expiry" type="date" defaultValue={truck.road_licence_expiry ?? ""} />
              </Field>
              <Field label="Inspection expiry">
                <Input name="inspection_expiry" type="date" defaultValue={truck.inspection_expiry ?? ""} />
              </Field>
              <Field label="Notes" wide>
                <Textarea name="notes" defaultValue={truck.notes ?? ""} />
              </Field>
            </FormGrid>
            <SubmitButton>Save profile</SubmitButton>
          </form>
        </Card>
      )}
    </>
  );
}
