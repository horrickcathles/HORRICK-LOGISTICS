import { DeleteButton } from "@/components/delete-button";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { money, number } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { lifetimeByTruck, type ExpenseRow, type TripRow } from "@/lib/metrics";
import { getSession } from "@/lib/session";
import { TRUCK_STATUSES, type Truck } from "@/lib/types";
import { addTruck, deleteTruck, setTruckStatus } from "./actions";

export default async function TrucksPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string }> }) {
  const { error, message, add } = await searchParams;
  const { supabase, company } = await getSession();

  const [{ data: trucks }, trips, expenses] = await Promise.all([
    supabase.from("trucks").select("*").order("plate_number"),
    fetchAll<TripRow>((a, b) => supabase.from("trips").select("id, truck_id, revenue, status, origin, destination, distance_km, start_date, end_date").order("id").range(a, b)),
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, amount, category, expense_date").order("id").range(a, b)),
  ]);

  // All-time totals; expenses logged against a trip count for that trip's truck.
  const totals = lifetimeByTruck(trips, expenses);

  const list = (trucks ?? []) as Truck[];

  return (
    <>
      <PageHeader title="Fleet" description="Every truck, with what it has earned and cost since you started recording." />
      <Notice error={error} message={message} />

      <AddPanel title="Add a truck" open={list.length === 0 || add === "1"}>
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
            <Field label="Capacity (tonnes)">
              <Input name="capacity_tonnes" type="number" step="0.1" min={0} />
            </Field>
            <Field label="Status">
              <Select name="status" options={TRUCK_STATUSES} />
            </Field>
            <Field label="Notes" wide>
              <Textarea name="notes" />
            </Field>
          </FormGrid>
          <SubmitButton>Add truck</SubmitButton>
        </form>
      </AddPanel>

      {list.length === 0 ? (
        <EmptyState title="No trucks yet">Add your first truck above. Trips and expenses can then be linked to it.</EmptyState>
      ) : (
        <Table head={["Plate", "Truck", "Capacity", "Trips", "Revenue", "Costs", "Profit", "Status", ""]}>
          {list.map((t) => {
            const tot = totals.get(t.id);
            const r = tot?.revenue ?? 0;
            const c = tot?.expenses ?? 0;
            return (
              <tr key={t.id}>
                <Td className="font-semibold whitespace-nowrap">{t.plate_number}</Td>
                <Td>{[t.make, t.model, t.year].filter(Boolean).join(" ") || "—"}</Td>
                <Td>{t.capacity_tonnes ? `${number(t.capacity_tonnes, 1)} t` : "—"}</Td>
                <Td>{tot?.trips ?? 0}</Td>
                <Td className="whitespace-nowrap">{money(r, company.currency)}</Td>
                <Td className="whitespace-nowrap">{money(c, company.currency)}</Td>
                <Td className={`font-semibold whitespace-nowrap ${r - c < 0 ? "text-neg" : "text-pos"}`}>{money(r - c, company.currency)}</Td>
                <Td>
                  <StatusSelect action={setTruckStatus} id={t.id} value={t.status} options={TRUCK_STATUSES} />
                </Td>
                <Td>
                  <DeleteButton action={deleteTruck} id={t.id} what="truck" />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
