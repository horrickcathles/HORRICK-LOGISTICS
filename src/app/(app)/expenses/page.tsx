import { DeleteButton } from "@/components/delete-button";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { label, money, number, shortDate } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { moneyFor, type ExpenseRow } from "@/lib/metrics";
import { monthStart, todayIn } from "@/lib/period";
import { hasPhase3 } from "@/lib/phase";
import { getSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, type Expense } from "@/lib/types";
import { addExpense, deleteExpense, reviewSubmission } from "./actions";

type Submission = {
  id: string;
  category: string;
  amount: number;
  litres: number | null;
  odometer_km: number | null;
  vendor: string | null;
  note: string | null;
  spent_on: string;
  receipt_path: string | null;
  created_at: string;
  driver: { full_name: string } | null;
  trip: { reference: string | null; origin: string; destination: string } | null;
  truck: { plate_number: string } | null;
};
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string }> }) {
  const { error, message, add } = await searchParams;
  const { supabase, company, can } = await getSession();
  const editable = can("expenses");

  const today = todayIn();
  const monthStartIso = monthStart(today);

  const [{ data: expenses }, { data: trucks }, { data: trips }, monthRows] = await Promise.all([
    supabase.from("expenses").select("*").order("expense_date", { ascending: false }).limit(300),
    supabase.from("trucks").select("id, plate_number, archived_at").order("plate_number"),
    supabase
      .from("trips")
      .select("id, origin, destination, start_date")
      .neq("status", "cancelled")
      .order("start_date", { ascending: false })
      .limit(100),
    // The month summary must include every expense this month, not just the latest 300 shown below.
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("truck_id, trip_id, category, amount, expense_date").gte("expense_date", monthStartIso).lte("expense_date", today).order("id").range(a, b)),
  ]);

  const list = (expenses ?? []) as (Expense & { receipt_path?: string | null })[];

  // Costs drivers sent from the road, waiting for approval (needs migration 003).
  const phase3 = await hasPhase3(supabase);
  const { data: subRows } = phase3
    ? await supabase
        .from("expense_submissions")
        .select("id, category, amount, litres, odometer_km, vendor, note, spent_on, receipt_path, created_at, driver:drivers(full_name), trip:trips(reference, origin, destination), truck:trucks(plate_number)")
        .eq("status", "pending")
        .order("created_at")
    : { data: [] };
  const pending = (subRows ?? []).map((r) => ({ ...r, driver: one(r.driver), trip: one(r.trip), truck: one(r.truck) })) as Submission[];
  const photoPaths = [...pending.map((p) => p.receipt_path), ...list.map((e) => e.receipt_path)].filter((x): x is string => !!x);
  const { data: signed } = photoPaths.length ? await supabase.storage.from("field-photos").createSignedUrls(photoPaths, 3600) : { data: [] };
  const photoUrl = new Map((signed ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));
  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const tripName = new Map((trips ?? []).map((t) => [t.id, `${t.origin} to ${t.destination}`]));

  const summary = moneyFor([], monthRows, monthStartIso, today);
  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    category: c,
    total: moneyFor([], monthRows.filter((e) => e.category === c), monthStartIso, today).expenses,
  }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const monthTotal = summary.expenses;
  const maxCat = Math.max(1, ...byCategory.map((c) => c.total));

  return (
    <>
      <PageHeader title="Fuel & Expenses" description="Log fuel, tolls, repairs and other costs. Link them to a truck or trip to see real profit." />
      <Notice error={error} message={message} />

      {editable && pending.length > 0 && (
        <section id="approvals" className="mb-6 scroll-mt-6 rounded-xl border border-accent/30 bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold">Waiting for your approval ({pending.length})</h2>
            <p className="text-xs text-muted">Sent by drivers from the road. They count in your books only once approved.</p>
          </div>
          <ul className="divide-y divide-line">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-4 py-3 first:pt-0 last:pb-0">
                {p.receipt_path && photoUrl.get(p.receipt_path) ? (
                  <a href={photoUrl.get(p.receipt_path)} target="_blank" rel="noreferrer" title="Open receipt photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl.get(p.receipt_path)} alt="Receipt" className="size-14 rounded-lg border border-line object-cover" />
                  </a>
                ) : (
                  <span className="grid size-14 place-items-center rounded-lg border border-dashed border-line text-[10px] text-muted">No photo</span>
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">
                    {label(p.category)} · {money(p.amount, company.currency)}
                    {p.litres ? <span className="font-normal text-muted"> · {number(p.litres, 1)} L</span> : null}
                  </p>
                  <p className="text-muted">
                    {[p.driver?.full_name, p.truck?.plate_number, p.trip ? `${p.trip.reference ?? ""} ${p.trip.origin} → ${p.trip.destination}` : null, p.vendor, p.odometer_km ? `${number(p.odometer_km)} km` : null, shortDate(p.spent_on)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {p.note && <p className="text-xs text-fg-2">“{p.note}”</p>}
                </div>
                <div className="flex gap-2">
                  <form action={reviewSubmission}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <button className="brand-gradient rounded-lg px-3.5 py-2 text-sm font-medium text-white shadow-glow">Approve</button>
                  </form>
                  <form action={reviewSubmission}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <button className="rounded-lg border border-line-strong px-3.5 py-2 text-sm text-fg-2 hover:bg-surface-2">Reject</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {monthTotal > 0 && (
        <section className="mb-6 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-semibold">Spent this month</h2>
            <p className="display num text-xl font-semibold">{money(monthTotal, company.currency)}</p>
          </div>
          <ul className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {byCategory.map((c) => (
              <li key={c.category}>
                <div className="mb-1 flex justify-between gap-3">
                  <span className="text-fg-2">{label(c.category)}</span>
                  <span className="num">{money(c.total, company.currency)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-2">
                  <div className="h-1.5 rounded-full bg-series-1" style={{ width: `${(c.total / maxCat) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editable && (      <AddPanel title="Log an expense" open={list.length === 0 || add === "1"}>
        <form action={addExpense}>
          <FormGrid>
            <Field label="Type">
              <Select name="category" options={EXPENSE_CATEGORIES} />
            </Field>
            <Field label={`Amount (${company.currency})`}>
              <Input name="amount" type="number" min={0} step="any" required />
            </Field>
            <Field label="Station / vendor">
              <Input name="vendor" placeholder="e.g. Puma Energy, Morogoro" />
            </Field>
            <Field label="Odometer (km)" hint="Lets us work out km per litre later.">
              <Input name="odometer_km" type="number" min={0} />
            </Field>
            <Field label="Litres" hint="For fuel only.">
              <Input name="litres" type="number" min={0} step="0.1" />
            </Field>
            <Field label="Date">
              <Input name="expense_date" type="date" defaultValue={today} />
            </Field>
            <Field label="Truck">
              <Select name="truck_id" placeholder="No truck" options={(trucks ?? []).filter((t) => !t.archived_at).map((t) => ({ value: t.id, label: t.plate_number }))} />
            </Field>
            <Field label="Trip">
              <Select
                name="trip_id"
                placeholder="No trip"
                options={(trips ?? []).map((t) => ({ value: t.id, label: `${shortDate(t.start_date)}: ${t.origin} to ${t.destination}` }))}
              />
            </Field>
            <Field label="Notes" wide>
              <Textarea name="notes" placeholder="Station, receipt number…" />
            </Field>
          </FormGrid>
          <SubmitButton>Save expense</SubmitButton>
        </form>
      </AddPanel>)}

      {list.length === 0 ? (
        <EmptyState title="No expenses logged">Log fuel and other costs above to see where your money goes.</EmptyState>
      ) : (
        <Table head={["Date", "Type", "Amount", "Truck", "Trip", "Vendor & notes", ""]}>
          {list.map((e) => (
            <tr key={e.id}>
              <Td className="whitespace-nowrap">{shortDate(e.expense_date)}</Td>
              <Td>
                {label(e.category)}
                {e.litres ? <div className="text-xs text-muted">{number(e.litres, 1)} L</div> : null}
              </Td>
              <Td className="font-semibold whitespace-nowrap">{money(e.amount, company.currency)}</Td>
              <Td>{(e.truck_id && plate.get(e.truck_id)) || "—"}</Td>
              <Td>{(e.trip_id && tripName.get(e.trip_id)) || "—"}</Td>
              <Td className="max-w-56 text-muted">
                {[e.vendor, e.notes].filter(Boolean).join(" · ")}
                {e.receipt_path && photoUrl.get(e.receipt_path) && (
                  <a href={photoUrl.get(e.receipt_path)} target="_blank" rel="noreferrer" className="ml-1 text-xs font-medium text-accent-fg">
                    Receipt
                  </a>
                )}
              </Td>
              <Td>
                {editable && <DeleteButton action={deleteExpense} id={e.id} what="expense" />}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
