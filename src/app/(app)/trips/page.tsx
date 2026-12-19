import { DeleteButton } from "@/components/delete-button";
import { ShareLink } from "@/components/share-link";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, FilterTabs, StatusPill, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { money, number, shortDate } from "@/lib/format";
import { PLACES } from "@/lib/places";
import { fetchAll } from "@/lib/fetch-all";
import { costByTrip, type ExpenseRow } from "@/lib/metrics";
import { todayIn } from "@/lib/period";
import { hasPhase3 } from "@/lib/phase";
import { getSession } from "@/lib/session";
import { appOrigin } from "@/lib/url";
import { TRIP_STATUS_LABELS, TRIP_STATUSES, type Trip } from "@/lib/types";
import { addTrip, deleteTrip, setTripStatus } from "./actions";

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; status?: string; add?: string }>;
}) {
  const { error, message, status, add } = await searchParams;
  const { supabase, company, can } = await getSession();
  const editable = can("trips");

  let tripQuery = supabase.from("trips").select("*").order("start_date", { ascending: false }).limit(200);
  if (status && (TRIP_STATUSES as readonly string[]).includes(status)) tripQuery = tripQuery.eq("status", status);

  const [{ data: trips }, { data: trucks }, { data: drivers }, expenses] = await Promise.all([
    tripQuery,
    supabase.from("trucks").select("id, plate_number, archived_at").order("plate_number"),
    supabase.from("drivers").select("id, full_name, archived_at").order("full_name"),
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, amount, category, expense_date").not("trip_id", "is", null).order("id").range(a, b)),
  ]);

  const [{ data: customers }, phase3, origin] = await Promise.all([
    supabase.from("customers").select("id, name, phone, archived_at").order("name"),
    hasPhase3(supabase),
    appOrigin(),
  ]);
  const customerName = new Map((customers ?? []).map((c) => [c.id, c.name]));
  const customerPhone = new Map((customers ?? []).map((c) => [c.id, c.phone as string | null]));
  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const driverName = new Map((drivers ?? []).map((d) => [d.id, d.full_name]));
  const tripCost = costByTrip(expenses);

  const list = (trips ?? []) as Trip[];
  const today = todayIn();

  return (
    <>
      <PageHeader title="Trips" description="Every load, from pickup to delivery, with what it earned and what it cost.">
        <FilterTabs
          label="Filter trips"
          items={[undefined, ...TRIP_STATUSES].map((s) => ({
            href: s ? `/trips?status=${s}` : "/trips",
            label: s ? TRIP_STATUS_LABELS[s] : "All",
            active: status === s,
          }))}
        />
      </PageHeader>
      <Notice error={error} message={message} />

      {editable && <AddPanel title="Add a trip" open={(list.length === 0 && !status) || add === "1"}>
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
            <Field label="Departure date">
              <Input name="start_date" type="date" defaultValue={today} />
            </Field>
            <Field label="Expected arrival" hint="Used for on-time and delay tracking.">
              <Input name="expected_arrival" type="date" />
            </Field>
            <Field label="Truck">
              <Select name="truck_id" placeholder="Choose a truck" options={(trucks ?? []).filter((t) => !t.archived_at).map((t) => ({ value: t.id, label: t.plate_number }))} />
            </Field>
            <Field label="Driver">
              <Select name="driver_id" placeholder="Choose a driver" options={(drivers ?? []).filter((d) => !d.archived_at).map((d) => ({ value: d.id, label: d.full_name }))} />
            </Field>
            <Field label="Status">
              <Select name="status" defaultValue="planned" options={TRIP_STATUSES.map((s) => ({ value: s, label: TRIP_STATUS_LABELS[s] }))} />
            </Field>
            <Field label="Customer">
              <Select
                name="customer_id"
                placeholder="Choose a customer"
                options={(customers ?? []).filter((c) => !c.archived_at).map((c) => ({ value: c.id, label: c.name }))}
              />
            </Field>
            <Field label="…or a new customer" hint="Typing a name here adds them to Customers.">
              <Input name="new_customer" placeholder="New customer name" />
            </Field>
            <Field label="Cargo">
              <Input name="cargo" placeholder="Copper, fuel, containers…" />
            </Field>
            <Field label="Cargo weight (tonnes)">
              <Input name="cargo_weight_tonnes" type="number" min={0} step="0.1" />
            </Field>
            <Field label="Distance (km)">
              <Input name="distance_km" type="number" min={0} step="1" />
            </Field>
            <Field label={`Price charged (${company.currency})`}>
              <Input name="revenue" type="number" min={0} step="1000" />
            </Field>
            {phase3 && (
              <Field label="Instructions for the driver" hint="The driver sees this in the driver app. Keep prices and private notes out." wide>
                <Textarea name="driver_instructions" placeholder="e.g. Load at gate 3, call Mr Said on arrival" />
              </Field>
            )}
            <Field label="Notes (office only)" wide>
              <Textarea name="notes" />
            </Field>
          </FormGrid>
          <SubmitButton>Add trip</SubmitButton>
        </form>
      </AddPanel>}

      {list.length === 0 ? (
        <EmptyState title={status ? "No trips with this status" : "No trips yet"}>
          {status ? "Try another filter." : "Add a trip above. Link fuel and other costs to it on the Fuel & expenses page to see its profit."}
        </EmptyState>
      ) : (
        <Table head={["Trip", "Truck / driver", "Customer & cargo", "Schedule", "Price", "Costs", "Profit", "Status", ""]}>
          {list.map((t) => {
            const c = tripCost.get(t.id) ?? 0;
            const p = Number(t.revenue) - c;
            const late = t.expected_arrival ? (t.end_date ? t.end_date > t.expected_arrival : t.status !== "cancelled" && t.expected_arrival < today) : false;
            return (
              <tr key={t.id}>
                <Td>
                  {t.reference && <div className="font-mono text-[11px] text-muted">{t.reference}</div>}
                  <div className="font-semibold">{t.origin}</div>
                  <div className="text-muted">to {t.destination}</div>
                  {t.distance_km && <div className="text-xs text-muted">{number(t.distance_km)} km</div>}
                </Td>
                <Td className="whitespace-nowrap">
                  <div>{(t.truck_id && plate.get(t.truck_id)) || "—"}</div>
                  <div className="text-muted">{(t.driver_id && driverName.get(t.driver_id)) || "—"}</div>
                </Td>
                <Td>
                  <div>{(t.customer_id && customerName.get(t.customer_id)) || t.client_name || "—"}</div>
                  <div className="text-muted">
                    {t.cargo ?? ""}
                    {t.cargo_weight_tonnes ? ` · ${number(t.cargo_weight_tonnes, 1)} t` : ""}
                  </div>
                </Td>
                <Td className="whitespace-nowrap">
                  <div>{shortDate(t.start_date)}</div>
                  {t.expected_arrival && (
                    <div className={`text-xs ${late ? "font-medium text-neg" : "text-muted"}`}>
                      ETA {shortDate(t.expected_arrival)}
                      {late ? " · late" : ""}
                    </div>
                  )}
                  {t.end_date && <div className="text-xs text-pos">Arrived {shortDate(t.end_date)}</div>}
                </Td>
                <Td className="whitespace-nowrap">{money(t.revenue, company.currency)}</Td>
                <Td className="whitespace-nowrap">{money(c, company.currency)}</Td>
                <Td className={`font-semibold whitespace-nowrap ${p < 0 ? "text-neg" : "text-pos"}`}>{money(p, company.currency)}</Td>
                <Td>
                  {editable ? (
                    <StatusSelect action={setTripStatus} id={t.id} value={t.status} options={TRIP_STATUSES} labels={TRIP_STATUS_LABELS} />
                  ) : (
                    <StatusPill status={t.status} />
                  )}
                </Td>
                <Td>
                  <div className="flex items-center gap-0.5">
                    {t.tracking_token && !["draft", "cancelled"].includes(t.status) && (
                      <ShareLink
                        compact
                        url={`${origin}/track/${t.tracking_token}`}
                        phone={t.customer_id ? customerPhone.get(t.customer_id) : null}
                        message={`${company.name}: follow your shipment ${t.reference ?? ""} (${t.origin} → ${t.destination}) here:`}
                      />
                    )}
                    {editable && <DeleteButton action={deleteTrip} id={t.id} what="trip" />}
                  </div>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
