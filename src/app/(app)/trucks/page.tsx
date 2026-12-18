import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, Badge, EmptyState, FilterTabs, StatusPill, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { money, number } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { lifetimeByTruck, type ExpenseRow, type TripRow } from "@/lib/metrics";
import { getSession } from "@/lib/session";
import { todayIn } from "@/lib/period";
import { OWNERSHIP, TRUCK_STATUSES, type Truck } from "@/lib/types";
import { addTruck, setTruckArchived, setTruckStatus } from "./actions";

export default async function TrucksPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string; archived?: string }> }) {
  const { error, message, add, archived } = await searchParams;
  const { supabase, company, can } = await getSession();
  const showArchived = archived === "1";
  const editable = can("fleet");
  const today = todayIn();
  const in30 = new Date(Date.parse(today) + 30 * 86_400_000).toISOString().slice(0, 10);

  const [{ data: trucks }, trips, expenses] = await Promise.all([
    showArchived
      ? supabase.from("trucks").select("*").not("archived_at", "is", null).order("plate_number")
      : supabase.from("trucks").select("*").is("archived_at", null).order("plate_number"),
    fetchAll<TripRow>((a, b) => supabase.from("trips").select("id, truck_id, revenue, status, origin, destination, distance_km, start_date, end_date").order("id").range(a, b)),
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, amount, category, expense_date").order("id").range(a, b)),
  ]);

  // All-time totals; expenses logged against a trip count for that trip's truck.
  const totals = lifetimeByTruck(trips, expenses);

  const list = (trucks ?? []) as Truck[];

  return (
    <>
      <PageHeader title="Fleet" description="Every truck, with what it has earned and cost since you started recording. Click a plate for the full vehicle profile.">
        <FilterTabs
          label="Show"
          items={[
            { href: "/trucks", label: "In service", active: !showArchived },
            { href: "/trucks?archived=1", label: "Archived", active: showArchived },
          ]}
        />
      </PageHeader>
      <Notice error={error} message={message} />

      {editable && !showArchived && <AddPanel title="Add a truck" open={list.length === 0 || add === "1"}>
        <form action={addTruck}>
          <FormGrid>
            <Field label="Plate number">
              <Input name="plate_number" required placeholder="T 123 ABC" />
            </Field>
            <Field label="Make">
              <Input name="make" placeholder="Scania" />
            </Field>
            <Field label="Model">
              <Input name="model" placeholder="R460" />
            </Field>
            <Field label="Year">
              <Input name="year" type="number" min={1980} max={2100} />
            </Field>
            <Field label="Type">
              <Input name="vehicle_type" placeholder="Prime mover, tipper, tanker…" />
            </Field>
            <Field label="Capacity (tonnes)">
              <Input name="capacity_tonnes" type="number" step="0.1" min={0} />
            </Field>
            <Field label="Ownership">
              <Select name="ownership" placeholder="—" options={OWNERSHIP} />
            </Field>
            <Field label="Odometer (km)">
              <Input name="odometer_km" type="number" min={0} />
            </Field>
            <Field label="Insurance expiry">
              <Input name="insurance_expiry" type="date" />
            </Field>
            <Field label="Road licence expiry">
              <Input name="road_licence_expiry" type="date" />
            </Field>
            <Field label="Inspection expiry">
              <Input name="inspection_expiry" type="date" />
            </Field>
            <Field label="Status">
              <Select name="status" options={TRUCK_STATUSES} />
            </Field>
            <Field label="Notes" wide>
              <Textarea name="notes" />
            </Field>
          </FormGrid>
          <SubmitButton>Add truck</SubmitButton>
          <p className="mt-2 text-xs text-muted">VIN, engine, purchase details and more can be added on the truck&apos;s profile afterwards.</p>
        </form>
      </AddPanel>}

      {list.length === 0 ? (
        <EmptyState title={showArchived ? "No archived trucks" : "No trucks yet"}>{showArchived ? "Trucks you archive appear here, with their history intact." : "Add your first truck above. Trips and expenses can then be linked to it."}</EmptyState>
      ) : (
        <Table head={["Plate", "Truck", "Capacity", "Trips", "Revenue", "Costs", "Profit", "Status", ""]}>
          {list.map((t) => {
            const tot = totals.get(t.id);
            const r = tot?.revenue ?? 0;
            const c = tot?.expenses ?? 0;
            return (
              <tr key={t.id}>
                <Td className="whitespace-nowrap">
                  <Link href={`/trucks/${t.id}`} className="font-semibold text-accent-fg hover:underline">
                    {t.plate_number}
                  </Link>
                  {[t.insurance_expiry, t.road_licence_expiry, t.inspection_expiry].some((d) => d && d <= in30) && (
                    <div className="mt-1">
                      <Badge tone={[t.insurance_expiry, t.road_licence_expiry, t.inspection_expiry].some((d) => d && d < today) ? "neg" : "warn"}>Documents due</Badge>
                    </div>
                  )}
                </Td>
                <Td>{[t.make, t.model, t.year].filter(Boolean).join(" ") || "—"}</Td>
                <Td>{t.capacity_tonnes ? `${number(t.capacity_tonnes, 1)} t` : "—"}</Td>
                <Td>{tot?.trips ?? 0}</Td>
                <Td className="whitespace-nowrap">{money(r, company.currency)}</Td>
                <Td className="whitespace-nowrap">{money(c, company.currency)}</Td>
                <Td className={`font-semibold whitespace-nowrap ${r - c < 0 ? "text-neg" : "text-pos"}`}>{money(r - c, company.currency)}</Td>
                <Td>
                  {editable ? <StatusSelect action={setTruckStatus} id={t.id} value={t.status} options={TRUCK_STATUSES} /> : <StatusPill status={t.status} />}
                </Td>
                <Td>
                  {editable && (
                    <ConfirmButton
                      action={setTruckArchived}
                      id={t.id}
                      icon={showArchived ? "restore" : "archive"}
                      label={showArchived ? "Restore truck" : "Archive truck"}
                      fields={{ archive: showArchived ? "0" : "1" }}
                      confirm={showArchived ? undefined : `Archive ${t.plate_number}? It leaves the active fleet; its trips and costs are kept.`}
                    />
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
