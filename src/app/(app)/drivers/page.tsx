import { DeleteButton } from "@/components/delete-button";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { DRIVER_STATUSES, type Driver } from "@/lib/types";
import { addDriver, deleteDriver, setDriverStatus } from "./actions";

function licenceState(expiry: string | null) {
  if (!expiry) return null;
  const days = Math.ceil((new Date(expiry + "T00:00:00").getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { text: "Expired", className: "text-neg font-semibold" };
  if (days <= 30) return { text: `Expires in ${days} days`, className: "text-fg font-semibold" };
  return null;
}

export default async function DriversPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string }> }) {
  const { error, message, add } = await searchParams;
  const { supabase } = await getSession();

  const [{ data: drivers }, { data: trips }] = await Promise.all([
    supabase.from("drivers").select("*").order("full_name"),
    supabase.from("trips").select("driver_id, status"),
  ]);

  const tripCount = new Map<string, number>();
  const onTrip = new Set<string>();
  for (const t of trips ?? []) {
    if (!t.driver_id || t.status === "cancelled") continue;
    tripCount.set(t.driver_id, (tripCount.get(t.driver_id) ?? 0) + 1);
    if (t.status === "in_transit") onTrip.add(t.driver_id);
  }

  const list = (drivers ?? []) as Driver[];

  return (
    <>
      <PageHeader title="Drivers" description="Who drives for you, how to reach them, and when their licences run out." />
      <Notice error={error} message={message} />

      <AddPanel title="Add a driver" open={list.length === 0 || add === "1"}>
        <form action={addDriver}>
          <FormGrid>
            <Field label="Full name">
              <Input name="full_name" required />
            </Field>
            <Field label="Phone">
              <Input name="phone" type="tel" placeholder="+255 7xx xxx xxx" />
            </Field>
            <Field label="Licence number">
              <Input name="license_number" />
            </Field>
            <Field label="Licence expiry">
              <Input name="license_expiry" type="date" />
            </Field>
            <Field label="Status">
              <Select name="status" options={DRIVER_STATUSES} />
            </Field>
          </FormGrid>
          <SubmitButton>Add driver</SubmitButton>
        </form>
      </AddPanel>

      {list.length === 0 ? (
        <EmptyState title="No drivers yet">Add a driver above, then assign them to trips.</EmptyState>
      ) : (
        <Table head={["Name", "Phone", "Licence", "Licence expiry", "Trips", "Status", ""]}>
          {list.map((d) => {
            const lic = licenceState(d.license_expiry);
            return (
              <tr key={d.id}>
                <Td className="font-semibold">
                  {d.full_name}
                  {onTrip.has(d.id) && <span className="ml-2 rounded bg-warn-soft px-1.5 py-0.5 text-xs font-medium">On the road</span>}
                </Td>
                <Td>{d.phone ? <a href={`tel:${d.phone}`} className="underline-offset-4 hover:underline">{d.phone}</a> : "—"}</Td>
                <Td>{d.license_number ?? "—"}</Td>
                <Td>
                  {shortDate(d.license_expiry)}
                  {lic && <div className={`text-xs ${lic.className}`}>{lic.text}</div>}
                </Td>
                <Td>{tripCount.get(d.id) ?? 0}</Td>
                <Td>
                  <StatusSelect action={setDriverStatus} id={d.id} value={d.status} options={DRIVER_STATUSES} />
                </Td>
                <Td>
                  <DeleteButton action={deleteDriver} id={d.id} what="driver" />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
