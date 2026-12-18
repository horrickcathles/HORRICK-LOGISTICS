import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { AddPanel, Card, EmptyState, Field, FilterTabs, FormGrid, Input, Notice, PageHeader, SubmitButton, Table, Td, Textarea } from "@/components/ui";
import { fetchAll } from "@/lib/fetch-all";
import { money } from "@/lib/format";
import { cents, major, receivables } from "@/lib/metrics";
import { getSession } from "@/lib/session";
import { addCustomer, setCustomerArchived } from "./actions";

export const metadata: Metadata = { title: "Customers" };

type Customer = {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  tin: string | null;
  payment_terms_days: number;
  archived_at: string | null;
};

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string; archived?: string }> }) {
  const { error, message, add, archived } = await searchParams;
  const { supabase, company, can } = await getSession();
  const showArchived = archived === "1";

  const [customers, trips, invoices] = await Promise.all([
    fetchAll<Customer>((a, b) => {
      const q = supabase.from("customers").select("id, name, contact_person, phone, email, tin, payment_terms_days, archived_at").order("name").range(a, b);
      return showArchived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
    }),
    fetchAll<{ customer_id: string | null; revenue: number; status: string }>((a, b) =>
      supabase.from("trips").select("customer_id, revenue, status").not("customer_id", "is", null).order("id").range(a, b),
    ),
    fetchAll<{ customer_id: string; balance: number; state: string; currency: string; fx_rate: number | null; due_date: string }>((a, b) =>
      supabase.from("invoice_summary").select("id, customer_id, balance, state, currency, fx_rate, due_date").order("id").range(a, b),
    ),
  ]);

  const revenue = new Map<string, { c: number; n: number }>();
  for (const t of trips) {
    if (!t.customer_id || t.status === "cancelled") continue;
    const r = revenue.get(t.customer_id) ?? { c: 0, n: 0 };
    r.c += cents(t.revenue);
    r.n += 1;
    revenue.set(t.customer_id, r);
  }
  const owed = new Map<string, ReturnType<typeof receivables>>();
  const byCustomer = new Map<string, typeof invoices>();
  for (const i of invoices) byCustomer.set(i.customer_id, [...(byCustomer.get(i.customer_id) ?? []), i]);
  for (const [id, rows] of byCustomer) owed.set(id, receivables(rows, company.currency));

  const totalOwed = [...owed.values()].reduce((s, r) => s + r.outstanding, 0);
  const editable = can("customers");

  return (
    <>
      <PageHeader title="Customers" description="Who you haul for, what they've brought in, and what they still owe.">
        <FilterTabs
          label="Show"
          items={[
            { href: "/customers", label: "Active", active: !showArchived },
            { href: "/customers?archived=1", label: "Archived", active: showArchived },
          ]}
        />
      </PageHeader>
      <Notice error={error} message={message} />

      {!showArchived && (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card>
            <p className="text-xs text-muted">Customers</p>
            <p className="display num mt-1 text-2xl font-semibold">{customers.length}</p>
          </Card>
          <Card>
            <p className="text-xs text-muted">Owed to you</p>
            <p className="display num mt-1 text-2xl font-semibold">{money(totalOwed, company.currency)}</p>
          </Card>
          <Card>
            <p className="text-xs text-muted">Top customer by revenue</p>
            <p className="mt-1 truncate text-lg font-semibold">
              {(() => {
                const top = [...revenue.entries()].sort((a, b) => b[1].c - a[1].c)[0];
                return top ? (customers.find((c) => c.id === top[0])?.name ?? "—") : "—";
              })()}
            </p>
          </Card>
        </div>
      )}

      {editable && !showArchived && (
        <AddPanel title="Add a customer" open={customers.length === 0 || add === "1"}>
          <form action={addCustomer}>
            <FormGrid>
              <Field label="Company name">
                <Input name="name" required placeholder="e.g. Bakhresa Group" />
              </Field>
              <Field label="Contact person">
                <Input name="contact_person" />
              </Field>
              <Field label="Phone">
                <Input name="phone" type="tel" placeholder="+255 7xx xxx xxx" />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" />
              </Field>
              <Field label="TIN" hint="Tax identification number, shown on invoices.">
                <Input name="tin" />
              </Field>
              <Field label="Payment terms (days)">
                <Input name="payment_terms_days" type="number" min={0} max={365} defaultValue={30} />
              </Field>
              <Field label="Address" wide>
                <Input name="address" />
              </Field>
              <Field label="Notes">
                <Textarea name="notes" />
              </Field>
            </FormGrid>
            <SubmitButton>Add customer</SubmitButton>
          </form>
        </AddPanel>
      )}

      {customers.length === 0 ? (
        <EmptyState title={showArchived ? "No archived customers" : "No customers yet"}>
          {showArchived ? "Archived customers appear here." : "Add the companies you haul for. Trips and invoices can then be linked to them."}
        </EmptyState>
      ) : (
        <Table head={["Customer", "Contact", "Trips", "Revenue", "Owed", "Terms", ""]} align={["left", "left", "right", "right", "right", "left"]}>
          {customers.map((c) => {
            const r = revenue.get(c.id);
            const o = owed.get(c.id);
            return (
              <tr key={c.id}>
                <Td>
                  <div className="font-medium">{c.name}</div>
                  {c.tin && <div className="text-xs text-muted">TIN {c.tin}</div>}
                </Td>
                <Td>
                  <div>{c.contact_person ?? "—"}</div>
                  <div className="text-xs text-muted">{[c.phone, c.email].filter(Boolean).join(" · ")}</div>
                </Td>
                <Td className="text-right">{r?.n ?? 0}</Td>
                <Td className="text-right whitespace-nowrap">{money(major(r?.c ?? 0), company.currency)}</Td>
                <Td className="text-right whitespace-nowrap">
                  {o && o.outstanding > 0 ? (
                    <Link href={`/invoices?customer=${c.id}`} className={o.overdueCount ? "font-medium text-neg" : "font-medium"}>
                      {money(o.outstanding, company.currency)}
                    </Link>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td className="whitespace-nowrap text-fg-2">{c.payment_terms_days} days</Td>
                <Td>
                  {editable && (
                    <ConfirmButton
                      action={setCustomerArchived}
                      id={c.id}
                      icon={showArchived ? "restore" : "archive"}
                      label={showArchived ? "Restore customer" : "Archive customer"}
                      fields={{ archive: showArchived ? "0" : "1" }}
                      confirm={showArchived ? undefined : `Archive ${c.name}? Their trips and invoices are kept.`}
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
