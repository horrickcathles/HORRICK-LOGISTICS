import { DeleteButton } from "@/components/delete-button";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { label, money, number, shortDate } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { moneyFor, type ExpenseRow } from "@/lib/metrics";
import { monthStart, todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, type Expense } from "@/lib/types";
import { addExpense, deleteExpense } from "./actions";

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

  const list = (expenses ?? []) as Expense[];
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
              <Td className="max-w-56 text-muted">{[e.vendor, e.notes].filter(Boolean).join(" · ")}</Td>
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
