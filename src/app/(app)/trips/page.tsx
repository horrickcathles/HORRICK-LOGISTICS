import { DeleteButton } from "@/components/delete-button";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { money, number, shortDate } from "@/lib/format";
import { PLACES } from "@/lib/places";
import { getSession } from "@/lib/session";
import { TRIP_STATUSES, type Trip } from "@/lib/types";
import { addTrip, deleteTrip, setTripStatus } from "./actions";

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; status?: string }>;
}) {
  const { error, message, status } = await searchParams;
  const { supabase, company } = await getSession();

  let tripQuery = supabase.from("trips").select("*").order("start_date", { ascending: false }).limit(200);
  if (status && (TRIP_STATUSES as readonly string[]).includes(status)) tripQuery = tripQuery.eq("status", status);

  const [{ data: trips }, { data: trucks }, { data: drivers }, { data: expenses }] = await Promise.all([
    tripQuery,
    supabase.from("trucks").select("id, plate_number").order("plate_number"),
    supabase.from("drivers").select("id, full_name").order("full_name"),
    supabase.from("expenses").select("trip_id, amount").not("trip_id", "is", null),
  ]);

  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const driverName = new Map((drivers ?? []).map((d) => [d.id, d.full_name]));
  const tripCost = new Map<string, number>();
  for (const e of expenses ?? []) tripCost.set(e.trip_id!, (tripCost.get(e.trip_id!) ?? 0) + Number(e.amount));

  const list = (trips ?? []) as Trip[];
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Trips" description="Every load, from pickup to delivery, with what it earned and what it cost.">
        <nav className="flex flex-wrap gap-1 text-sm" aria-label="Filter trips">
          {[undefined, ...TRIP_STATUSES].map((s) => (
            <a
              key={s ?? "all"}
              href={s ? `/trips?status=${s}` : "/trips"}
              className={`rounded px-3 py-1.5 ${status === s ? "bg-ink text-white" : "bg-white text-ink-3 ring-1 ring-line hover:ring-ink"}`}
            >
              {s ? s.replace("_", " ").replace(/^./, (c) => c.toUpperCase()) : "All"}
            </a>
          ))}
        </nav>
      </PageHeader>
      <Notice error={error} message={message} />

      <AddPanel title="Add a trip" open={list.length === 0 && !status}>
        <form action={addTrip}>
          <datalist id="places">
            {PLACES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <FormGrid>
            <Field label="From">
              <Input name="origin" required list="places" placeholder="Dar es Salaam Port" />
            </Field>
            <Field label="To">
              <Input name="destination" required list="places" placeholder="Lusaka (Zambia)" />
            </Field>
            <Field label="Start date">
              <Input name="start_date" type="date" defaultValue={today} />
            </Field>
            <Field label="Truck">
              <Select name="truck_id" placeholder="Choose a truck" options={(trucks ?? []).map((t) => ({ value: t.id, label: t.plate_number }))} />
            </Field>
            <Field label="Driver">
              <Select name="driver_id" placeholder="Choose a driver" options={(drivers ?? []).map((d) => ({ value: d.id, label: d.full_name }))} />
            </Field>
            <Field label="Status">
              <Select name="status" options={TRIP_STATUSES} />
            </Field>
            <Field label="Client">
              <Input name="client_name" />
            </Field>
            <Field label="Cargo">
              <Input name="cargo" placeholder="Copper, fuel, containers…" />
            </Field>
            <Field label="Distance (km)">
              <Input name="distance_km" type="number" min={0} step="1" />
            </Field>
            <Field label={`Price charged (${company.currency})`}>
              <Input name="revenue" type="number" min={0} step="1000" />
            </Field>
            <Field label="Notes" wide>
              <Textarea name="notes" />
            </Field>
          </FormGrid>
          <SubmitButton>Add trip</SubmitButton>
        </form>
      </AddPanel>

      {list.length === 0 ? (
        <EmptyState title={status ? "No trips with this status" : "No trips yet"}>
          {status ? "Try another filter." : "Add a trip above. Link fuel and other costs to it on the Fuel & expenses page to see its profit."}
        </EmptyState>
      ) : (
        <Table head={["Route", "Truck / driver", "Client & cargo", "Start", "Price", "Costs", "Profit", "Status", ""]}>
          {list.map((t) => {
            const c = tripCost.get(t.id) ?? 0;
            const p = Number(t.revenue) - c;
            return (
              <tr key={t.id}>
                <Td>
                  <div className="font-semibold">{t.origin}</div>
                  <div className="text-muted">to {t.destination}</div>
                  {t.distance_km && <div className="text-xs text-muted">{number(t.distance_km)} km</div>}
                </Td>
                <Td>
                  <div>{(t.truck_id && plate.get(t.truck_id)) || "—"}</div>
                  <div className="text-muted">{(t.driver_id && driverName.get(t.driver_id)) || "—"}</div>
                </Td>
                <Td>
                  <div>{t.client_name ?? "—"}</div>
                  <div className="text-muted">{t.cargo ?? ""}</div>
                </Td>
                <Td className="whitespace-nowrap">{shortDate(t.start_date)}</Td>
                <Td className="whitespace-nowrap">{money(t.revenue, company.currency)}</Td>
                <Td className="whitespace-nowrap">{money(c, company.currency)}</Td>
                <Td className={`font-semibold whitespace-nowrap ${p < 0 ? "text-brake" : "text-moss"}`}>{money(p, company.currency)}</Td>
                <Td>
                  <StatusSelect action={setTripStatus} id={t.id} value={t.status} options={TRIP_STATUSES} />
                </Td>
                <Td>
                  <DeleteButton action={deleteTrip} id={t.id} what="trip" />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
