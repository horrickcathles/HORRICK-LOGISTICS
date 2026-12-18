import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { AddPanel, Card, EmptyState, Field, FilterTabs, FormGrid, Input, Notice, PageHeader, Select, StatusPill, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { fetchAll } from "@/lib/fetch-all";
import { label, money, shortDate } from "@/lib/format";
import { major, receivables } from "@/lib/metrics";
import { monthStart, todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";
import { CURRENCIES } from "@/lib/types";
import { createInvoice, voidInvoice } from "./actions";

export const metadata: Metadata = { title: "Invoices & Payments" };

type Row = {
  id: string;
  number: string;
  customer_id: string;
  issue_date: string;
  due_date: string;
  currency: string;
  fx_rate: number | null;
  status: string;
  total: number;
  paid: number;
  balance: number;
  state: string;
};

const STATES = ["unpaid", "partial", "overdue", "paid", "void"] as const;

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; add?: string; state?: string; customer?: string }>;
}) {
  const { error, message, add, state, customer } = await searchParams;
  const { supabase, company, can } = await getSession();
  const today = todayIn();

  const [invoices, { data: customers }, trips, billedItems, monthPayments] = await Promise.all([
    fetchAll<Row>((a, b) =>
      supabase
        .from("invoice_summary")
        .select("id, number, customer_id, issue_date, due_date, currency, fx_rate, status, total, paid, balance, state")
        .order("issue_date", { ascending: false })
        .order("number", { ascending: false })
        .range(a, b),
    ),
    supabase.from("customers").select("id, name, payment_terms_days").is("archived_at", null).order("name"),
    fetchAll<{ id: string; reference: string; origin: string; destination: string; start_date: string; revenue: number; customer_id: string | null; status: string }>((a, b) =>
      supabase
        .from("trips")
        .select("id, reference, origin, destination, start_date, revenue, customer_id, status")
        .neq("status", "cancelled")
        .order("start_date", { ascending: false })
        .range(a, b),
    ),
    fetchAll<{ trip_id: string | null; invoice_id: string }>((a, b) =>
      supabase.from("invoice_items").select("trip_id, invoice_id").not("trip_id", "is", null).order("id").range(a, b),
    ),
    supabase.from("payments").select("amount, invoice_id").gte("paid_on", monthStart(today)).lte("paid_on", today),
  ]);

  const customerName = new Map((customers ?? []).map((c) => [c.id, c.name]));
  // Archived customers still need names on old invoices
  const missing = [...new Set(invoices.map((i) => i.customer_id))].filter((id) => !customerName.has(id));
  if (missing.length) {
    const { data } = await supabase.from("customers").select("id, name").in("id", missing);
    for (const c of data ?? []) customerName.set(c.id, c.name);
  }

  const voidIds = new Set(invoices.filter((i) => i.status === "void").map((i) => i.id));
  const billed = new Set(billedItems.filter((x) => !voidIds.has(x.invoice_id)).map((x) => x.trip_id));
  const unbilled = trips.filter((t) => !billed.has(t.id) && Number(t.revenue) > 0).slice(0, 60);

  const rec = receivables(invoices, company.currency);
  const invById = new Map(invoices.map((i) => [i.id, i]));
  const collected = major(
    (monthPayments.data ?? []).reduce((s, p) => {
      const inv = invById.get(p.invoice_id);
      const rate = !inv || inv.currency === company.currency ? 1 : Number(inv.fx_rate);
      return s + Math.round(Number(p.amount) * rate * 100);
    }, 0),
  );

  let list = invoices;
  if (state && (STATES as readonly string[]).includes(state)) list = list.filter((i) => i.state === state);
  if (customer) list = list.filter((i) => i.customer_id === customer);
  const editable = can("invoices");

  return (
    <>
      <PageHeader title="Invoices & Payments" description="Bill your trips, record what comes in, and see who owes you.">
        <FilterTabs
          label="Filter invoices"
          items={[
            { href: "/invoices", label: "All", active: !state },
            ...STATES.map((s) => ({ href: `/invoices?state=${s}`, label: label(s), active: state === s })),
          ]}
        />
      </PageHeader>
      <Notice error={error} message={message} />

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-muted">Outstanding</p>
          <p className="display num mt-1 text-2xl font-semibold">{money(rec.outstanding, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">{rec.openCount} open invoices</p>
        </Card>
        <Card className={rec.overdueCount ? "border-neg/30" : ""}>
          <p className="text-xs text-muted">Overdue</p>
          <p className={`display num mt-1 text-2xl font-semibold ${rec.overdueCount ? "text-neg" : ""}`}>{money(rec.overdue, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">{rec.overdueCount} past their due date</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Collected this month</p>
          <p className="display num mt-1 text-2xl font-semibold text-pos">{money(collected, company.currency)}</p>
          <p className="mt-1 text-xs text-muted">Payments dated this month</p>
        </Card>
      </div>

      {editable && (
        <AddPanel title="Create an invoice" open={add === "1"}>
          {(customers ?? []).length === 0 ? (
            <p className="text-sm text-muted">
              Add a customer first on the{" "}
              <Link href="/customers?add=1" className="text-accent-fg underline-offset-2 hover:underline">
                Customers
              </Link>{" "}
              page.
            </p>
          ) : (
            <form action={createInvoice}>
              <FormGrid>
                <Field label="Customer">
                  <Select name="customer_id" required placeholder="Choose a customer" options={(customers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
                </Field>
                <Field label="Issue date">
                  <Input name="issue_date" type="date" defaultValue={today} required />
                </Field>
                <Field label="Due date" hint="Leave empty to use the customer's payment terms.">
                  <Input name="due_date" type="date" />
                </Field>
                <Field label="Currency">
                  <Select name="currency" defaultValue={company.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
                </Field>
                <Field label={`Exchange rate (${company.currency} per 1 unit)`} hint={`Only for invoices not in ${company.currency}. Use the rate on the issue date.`}>
                  <Input name="fx_rate" type="number" min={0} step="any" placeholder="e.g. 2650" />
                </Field>
              </FormGrid>

              <fieldset className="mt-5">
                <legend className="mb-2 text-[13px] font-medium text-fg-2">Trips to bill ({unbilled.length} not yet invoiced)</legend>
                {unbilled.length === 0 ? (
                  <p className="text-sm text-muted">Every trip with a price is already on an invoice.</p>
                ) : (
                  <div className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                    {unbilled.map((t) => (
                      <label key={t.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2/60">
                        <input type="checkbox" name="trip_ids" value={t.id} className="size-4 accent-[var(--accent)]" />
                        <span className="w-28 shrink-0 font-mono text-xs text-muted">{t.reference}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {t.origin} → {t.destination}
                          <span className="text-muted"> · {(t.customer_id && customerName.get(t.customer_id)) || "No customer"}</span>
                        </span>
                        <span className="num shrink-0">{money(t.revenue, company.currency)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>

              <div className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr]">
                <Field label="Extra line (optional)">
                  <Input name="extra_description" placeholder="e.g. Offloading charges, demurrage" />
                </Field>
                <Field label="Amount">
                  <Input name="extra_amount" type="number" min={0} step="any" />
                </Field>
              </div>
              <div className="mt-4">
                <Field label="Notes on the invoice">
                  <Textarea name="notes" placeholder="Bank details, PO number…" />
                </Field>
              </div>
              <SubmitButton>Create invoice</SubmitButton>
            </form>
          )}
        </AddPanel>
      )}

      {list.length === 0 ? (
        <EmptyState title={invoices.length ? "No invoices match this filter" : "No invoices yet"}>
          {invoices.length ? "Try another filter." : "Create an invoice from your trips above."}
        </EmptyState>
      ) : (
        <Table head={["Invoice", "Customer", "Issued", "Due", "Total", "Paid", "Balance", "Status", ""]} align={["left", "left", "left", "left", "right", "right", "right"]}>
          {list.map((i) => (
            <tr key={i.id}>
              <Td className="whitespace-nowrap">
                <Link href={`/invoices/${i.id}`} className="font-medium text-accent-fg hover:underline">
                  {i.number}
                </Link>
              </Td>
              <Td>{customerName.get(i.customer_id) ?? "—"}</Td>
              <Td className="whitespace-nowrap">{shortDate(i.issue_date)}</Td>
              <Td className={`whitespace-nowrap ${i.state === "overdue" ? "text-neg" : ""}`}>{shortDate(i.due_date)}</Td>
              <Td className="text-right whitespace-nowrap">{money(i.total, i.currency)}</Td>
              <Td className="text-right whitespace-nowrap text-fg-2">{money(i.paid, i.currency)}</Td>
              <Td className="text-right font-medium whitespace-nowrap">{money(i.balance, i.currency)}</Td>
              <Td>
                <StatusPill status={i.state} />
              </Td>
              <Td>
                {editable && i.state !== "void" && i.state !== "paid" && (
                  <div className="flex items-center gap-1">
                    <Link href={`/invoices/${i.id}#pay`} className="rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap text-accent-fg hover:bg-accent-soft">
                      Record payment
                    </Link>
                    {Number(i.paid) === 0 && (
                      <ConfirmButton action={voidInvoice} id={i.id} icon="void" label="Void invoice" confirm={`Void ${i.number}? It stays on record as void.`} />
                    )}
                  </div>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
