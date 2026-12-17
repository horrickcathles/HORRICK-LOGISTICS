import { DeleteButton } from "@/components/delete-button";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { money, number } from "@/lib/format";
import { getSession } from "@/lib/session";
import { TRUCK_STATUSES, type Truck } from "@/lib/types";
import { addTruck, deleteTruck, setTruckStatus } from "./actions";

export default async function TrucksPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { error, message } = await searchParams;
  const { supabase, company } = await getSession();

  const [{ data: trucks }, { data: trips }, { data: expenses }] = await Promise.all([
    supabase.from("trucks").select("*").order("plate_number"),
    supabase.from("trips").select("truck_id, revenue, status"),
    supabase.from("expenses").select("truck_id, amount"),
  ]);

  const revenue = new Map<string, number>();
  const cost = new Map<string, number>();
  const tripCount = new Map<string, number>();
  for (const t of trips ?? []) {
    if (!t.truck_id || t.status === "cancelled") continue;
    revenue.set(t.truck_id, (revenue.get(t.truck_id) ?? 0) + Number(t.revenue));
    tripCount.set(t.truck_id, (tripCount.get(t.truck_id) ?? 0) + 1);
  }
  for (const e of expenses ?? []) {
    if (!e.truck_id) continue;
    cost.set(e.truck_id, (cost.get(e.truck_id) ?? 0) + Number(e.amount));
  }

  const list = (trucks ?? []) as Truck[];

  return (
    <>
      <PageHeader title="Trucks" description="Your fleet, with what each truck has earned and cost so far." />
      <Notice error={error} message={message} />

      <AddPanel title="Add a truck" open={list.length === 0}>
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
            const r = revenue.get(t.id) ?? 0;
            const c = cost.get(t.id) ?? 0;
            return (
              <tr key={t.id}>
                <Td className="font-semibold whitespace-nowrap">{t.plate_number}</Td>
                <Td>{[t.make, t.model, t.year].filter(Boolean).join(" ") || "—"}</Td>
                <Td>{t.capacity_tonnes ? `${number(t.capacity_tonnes, 1)} t` : "—"}</Td>
                <Td>{tripCount.get(t.id) ?? 0}</Td>
                <Td className="whitespace-nowrap">{money(r, company.currency)}</Td>
                <Td className="whitespace-nowrap">{money(c, company.currency)}</Td>
                <Td className={`font-semibold whitespace-nowrap ${r - c < 0 ? "text-brake" : "text-moss"}`}>{money(r - c, company.currency)}</Td>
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
