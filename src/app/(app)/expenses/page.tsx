import { DeleteButton } from "@/components/delete-button";
import { AddPanel, EmptyState, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { label, money, number, shortDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, type Expense } from "@/lib/types";
import { addExpense, deleteExpense } from "./actions";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { error, message } = await searchParams;
  const { supabase, company } = await getSession();

  const monthStart = new Date();
  monthStart.setDate(1);
  const monthStartIso = monthStart.toISOString().slice(0, 10);

  const [{ data: expenses }, { data: trucks }, { data: trips }] = await Promise.all([
    supabase.from("expenses").select("*").order("expense_date", { ascending: false }).limit(300),
    supabase.from("trucks").select("id, plate_number").order("plate_number"),
    supabase
      .from("trips")
      .select("id, origin, destination, start_date")
      .neq("status", "cancelled")
      .order("start_date", { ascending: false })
      .limit(100),
  ]);

  const list = (expenses ?? []) as Expense[];
  const plate = new Map((trucks ?? []).map((t) => [t.id, t.plate_number]));
  const tripName = new Map((trips ?? []).map((t) => [t.id, `${t.origin} to ${t.destination}`]));

  const thisMonth = list.filter((e) => e.expense_date >= monthStartIso);
  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    category: c,
    total: thisMonth.filter((e) => e.category === c).reduce((s, e) => s + Number(e.amount), 0),
  })).filter((c) => c.total > 0);
  const monthTotal = byCategory.reduce((s, c) => s + c.total, 0);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Fuel & expenses" description="Log fuel, tolls, repairs and other costs. Link them to a truck or trip to see real profit." />
      <Notice error={error} message={message} />

      {monthTotal > 0 && (
        <section className="mb-6 rounded-lg border border-line bg-white p-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-semibold">Spent this month</h2>
            <p className="display text-xl font-bold">{money(monthTotal, company.currency)}</p>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-paper" aria-hidden>
            {byCategory.map((c, i) => (
              <div
                key={c.category}
                style={{ width: `${(c.total / monthTotal) * 100}%` }}
                className={["bg-ink", "bg-signal", "bg-moss", "bg-ink-3", "bg-brake", "bg-muted"][i % 6]}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {byCategory.map((c, i) => (
              <li key={c.category} className="flex items-center gap-2">
                <span className={`size-2.5 rounded-sm ${["bg-ink", "bg-signal", "bg-moss", "bg-ink-3", "bg-brake", "bg-muted"][i % 6]}`} />
                {label(c.category)} <span className="text-muted">{money(c.total, company.currency)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AddPanel title="Log an expense" open={list.length === 0}>
        <form action={addExpense}>
          <FormGrid>
            <Field label="Type">
              <Select name="category" options={EXPENSE_CATEGORIES} />
            </Field>
            <Field label={`Amount (${company.currency})`}>
              <Input name="amount" type="number" min={0} step="any" required />
            </Field>
            <Field label="Litres" hint="For fuel only.">
              <Input name="litres" type="number" min={0} step="0.1" />
            </Field>
            <Field label="Date">
              <Input name="expense_date" type="date" defaultValue={today} />
            </Field>
            <Field label="Truck">
              <Select name="truck_id" placeholder="No truck" options={(trucks ?? []).map((t) => ({ value: t.id, label: t.plate_number }))} />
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
      </AddPanel>

      {list.length === 0 ? (
        <EmptyState title="No expenses logged">Log fuel and other costs above to see where your money goes.</EmptyState>
      ) : (
        <Table head={["Date", "Type", "Amount", "Truck", "Trip", "Notes", ""]}>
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
              <Td className="max-w-56 text-muted">{e.notes ?? ""}</Td>
              <Td>
                <DeleteButton action={deleteExpense} id={e.id} what="expense" />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
