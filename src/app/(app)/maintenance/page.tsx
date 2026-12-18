import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { AddPanel, Badge, Card, CardHeader, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td } from "@/components/ui";
import { fetchAll } from "@/lib/fetch-all";
import { label, money, number, shortDate } from "@/lib/format";
import { cents, major } from "@/lib/metrics";
import { addDays, todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { MAINTENANCE_KINDS } from "@/lib/types";
import { addMaintenance, deleteMaintenance } from "./actions";

export const metadata: Metadata = { title: "Maintenance & Repairs" };

type Rec = {
  id: string;
  truck_id: string;
  kind: string;
  description: string;
  service_date: string;
  odometer_km: number | null;
  workshop: string | null;
  parts_cost: number;
  labour_cost: number;
  next_service_date: string | null;
  next_service_km: number | null;
};

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string; truck?: string }> }) {
  const { error, message, add, truck } = await searchParams;
  const { supabase, company, can } = await getSession();
  const today = todayIn();
  const in30 = addDays(today, 30);

  const [records, { data: trucks }] = await Promise.all([
    fetchAll<Rec>((a, b) => {
      const q = supabase.from("maintenance_records").select("*").order("service_date", { ascending: false }).order("id").range(a, b);
      return truck ? q.eq("truck_id", truck) : q;
    }),
    supabase
      .from("trucks")
      .select("id, plate_number, odometer_km, insurance_expiry, road_licence_expiry, inspection_expiry")
      .is("archived_at", null)
      .order("plate_number"),
  ]);

  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const latest = new Map<string, Rec>();
  for (const r of records) if (!latest.has(r.truck_id)) latest.set(r.truck_id, r);

  // Reminders are actual dates and odometer thresholds you entered — not predictions.
  const due: { key: string; truckId: string; plate: string; what: string; when: string; overdue: boolean }[] = [];
  for (const t of trucks ?? []) {
    const r = latest.get(t.id);
    if (r?.next_service_date && r.next_service_date <= in30)
      due.push({ key: `${t.id}d`, truckId: t.id, plate: t.plate_number, what: "Service", when: `${r.next_service_date < today ? "Overdue since" : "Due"} ${shortDate(r.next_service_date)}`, overdue: r.next_service_date < today });
    if (r?.next_service_km && t.odometer_km && Number(t.odometer_km) >= Number(r.next_service_km) - 1000)
      due.push({ key: `${t.id}k`, truckId: t.id, plate: t.plate_number, what: "Service", when: `Due at ${number(r.next_service_km)} km (now ${number(t.odometer_km)} km)`, overdue: Number(t.odometer_km) >= Number(r.next_service_km) });
    for (const [what, d] of [["Insurance", t.insurance_expiry], ["Road licence", t.road_licence_expiry], ["Inspection", t.inspection_expiry]] as const)
      if (d && d <= in30) due.push({ key: `${t.id}${what}`, truckId: t.id, plate: t.plate_number, what, when: `${d < today ? "Expired" : "Expires"} ${shortDate(d)}`, overdue: d < today });
  }
  due.sort((a, b) => Number(b.overdue) - Number(a.overdue));

  const yearStart = `${today.slice(0, 4)}-01-01`;
  const spendYear = major(records.filter((r) => r.service_date >= yearStart).reduce((s, r) => s + cents(r.parts_cost) + cents(r.labour_cost), 0));
  const breakdowns = records.filter((r) => r.kind === "breakdown" && r.service_date >= yearStart).length;
  const perTruck = new Map<string, number>();
  for (const r of records) if (r.service_date >= yearStart) perTruck.set(r.truck_id, (perTruck.get(r.truck_id) ?? 0) + cents(r.parts_cost) + cents(r.labour_cost));
  const topTruck = [...perTruck.entries()].sort((a, b) => b[1] - a[1])[0];
  const editable = can("maintenance");

  return (
    <>
      <PageHeader title="Maintenance & Repairs" description="Service history, repair costs and what's coming due. Costs flow into Fuel & Expenses automatically, counted once." />
      <Notice error={error} message={message} />

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-muted">Maintenance spend, {today.slice(0, 4)}</p>
          <p className="display num mt-1 text-2xl font-semibold">{money(spendYear, company.currency)}</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Breakdowns, {today.slice(0, 4)}</p>
          <p className={`display num mt-1 text-2xl font-semibold ${breakdowns ? "text-neg" : ""}`}>{breakdowns}</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Highest maintenance cost</p>
          <p className="mt-1 truncate text-lg font-semibold">{topTruck ? `${plate.get(topTruck[0]) ?? "—"} · ${money(major(topTruck[1]), company.currency)}` : "—"}</p>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Coming due" description="Next 30 days, from the service dates, odometer targets and document expiry dates you've entered." />
        {due.length === 0 ? (
          <p className="text-sm text-muted">Nothing due. Add a next-service date or km when you log a service, and expiry dates on each truck&apos;s profile.</p>
        ) : (
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {due.map((d) => (
              <li key={d.key} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2">
                <Link href={`/trucks/${d.truckId}`} className="truncate hover:text-accent-fg">
                  <span className="font-medium">{d.plate}</span> · {d.what}
                </Link>
                <Badge tone={d.overdue ? "neg" : "warn"}>{d.when}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editable && (
        <AddPanel title="Log a service or repair" open={add === "1"}>
          <form action={addMaintenance}>
            <FormGrid>
              <Field label="Truck">
                <Select name="truck_id" required placeholder="Choose a truck" defaultValue={truck ?? ""} options={(trucks ?? []).map((t) => ({ value: t.id, label: t.plate_number }))} />
              </Field>
              <Field label="Type">
                <Select name="kind" options={MAINTENANCE_KINDS} />
              </Field>
              <Field label="Date">
                <Input name="service_date" type="date" defaultValue={today} />
              </Field>
              <Field label="What was done" wide>
                <Input name="description" required placeholder="e.g. 20,000 km service, oil + filters" />
              </Field>
              <Field label="Odometer (km)">
                <Input name="odometer_km" type="number" min={0} />
              </Field>
              <Field label="Workshop">
                <Input name="workshop" placeholder="e.g. CFAO Motors, Dar" />
              </Field>
              <Field label={`Parts (${company.currency})`}>
                <Input name="parts_cost" type="number" min={0} step="any" />
              </Field>
              <Field label={`Labour (${company.currency})`}>
                <Input name="labour_cost" type="number" min={0} step="any" />
              </Field>
              <Field label="Next service date">
                <Input name="next_service_date" type="date" />
              </Field>
              <Field label="Next service at (km)">
                <Input name="next_service_km" type="number" min={0} />
              </Field>
            </FormGrid>
            <SubmitButton>Save record</SubmitButton>
          </form>
        </AddPanel>
      )}

      {records.length === 0 ? (
        <EmptyState title="No maintenance logged yet">Log services, repairs, tyres and breakdowns to track costs per truck and get reminders.</EmptyState>
      ) : (
        <Table head={["Date", "Truck", "Work", "Odometer", "Workshop", "Cost", "Next service", ""]} align={["left", "left", "left", "right", "left", "right"]}>
          {records.slice(0, 300).map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{shortDate(r.service_date)}</Td>
              <Td className="font-medium whitespace-nowrap">
                <Link href={`/trucks/${r.truck_id}`} className="hover:text-accent-fg">
                  {plate.get(r.truck_id) ?? "—"}
                </Link>
              </Td>
              <Td>
                <Badge tone={r.kind === "breakdown" ? "neg" : r.kind === "service" ? "accent" : "neutral"}>{label(r.kind)}</Badge>
                <div className="mt-1">{r.description}</div>
              </Td>
              <Td className="text-right whitespace-nowrap">{r.odometer_km ? `${number(r.odometer_km)} km` : "—"}</Td>
              <Td className="text-fg-2">{r.workshop ?? "—"}</Td>
              <Td className="text-right font-medium whitespace-nowrap">{money(Number(r.parts_cost) + Number(r.labour_cost), company.currency)}</Td>
              <Td className="whitespace-nowrap text-fg-2">
                {[r.next_service_date && shortDate(r.next_service_date), r.next_service_km && `${number(r.next_service_km)} km`].filter(Boolean).join(" / ") || "—"}
              </Td>
              <Td>
                {editable && <ConfirmButton action={deleteMaintenance} id={r.id} label="Delete record" confirm="Delete this record and its expense? This can't be undone." />}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
