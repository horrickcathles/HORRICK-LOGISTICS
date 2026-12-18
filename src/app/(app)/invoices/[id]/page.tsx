import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandGlyph } from "@/components/road-mark";
import { Card, CardHeader, Input, Notice, Select, StatusPill } from "@/components/ui";
import { todayIn } from "@/lib/period";
import { PAYMENT_METHODS } from "@/lib/types";
import { recordPayment } from "../actions";
import { label, money, shortDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; message?: string }> }) {
  const { id } = await params;
  const { error, message } = await searchParams;
  const { supabase, company, can } = await getSession();

  const { data: inv } = await supabase.from("invoice_summary").select("*").eq("id", id).maybeSingle();
  if (!inv) notFound();

  const [{ data: items }, { data: payments }, { data: customer }, { data: co }] = await Promise.all([
    supabase.from("invoice_items").select("id, description, amount").eq("invoice_id", id).order("description"),
    supabase.from("payments").select("id, amount, paid_on, method, reference").eq("invoice_id", id).order("paid_on"),
    supabase.from("customers").select("name, contact_person, address, phone, email, tin").eq("id", inv.customer_id).single(),
    supabase.from("companies").select("name, address, phone, email, tin").eq("id", company.id).single(),
  ]);

  const cur = inv.currency as string;

  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-3 print:hidden">
        <Link href="/invoices" className="text-sm text-muted hover:text-fg">
          ← All invoices
        </Link>
        <PrintButton />
      </div>
      <Notice error={error} message={message} />

      <article className="mx-auto max-w-3xl rounded-xl border border-line bg-surface p-8 shadow-card sm:p-12 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-col justify-between gap-6 sm:flex-row">
          <div className="flex items-start gap-3">
            <BrandGlyph className="size-10" />
            <div className="text-sm">
              <p className="text-base font-semibold">{co?.name ?? company.name}</p>
              {co?.address && <p className="text-muted">{co.address}</p>}
              <p className="text-muted">{[co?.phone, co?.email].filter(Boolean).join(" · ")}</p>
              {co?.tin && <p className="text-muted">TIN {co.tin}</p>}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="display text-3xl font-semibold tracking-tight">Invoice</p>
            <p className="mt-1 font-mono text-sm">{inv.number}</p>
            <div className="mt-2">
              <StatusPill status={inv.state} />
            </div>
          </div>
        </header>

        <section className="mt-10 grid gap-6 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Bill to</p>
            <p className="mt-1 font-medium">{customer?.name}</p>
            {customer?.contact_person && <p className="text-fg-2">{customer.contact_person}</p>}
            {customer?.address && <p className="text-fg-2">{customer.address}</p>}
            {customer?.tin && <p className="text-fg-2">TIN {customer.tin}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-y-1 sm:text-right">
            <dt className="text-muted">Issued</dt>
            <dd>{shortDate(inv.issue_date)}</dd>
            <dt className="text-muted">Due</dt>
            <dd className={inv.state === "overdue" ? "font-medium text-neg" : ""}>{shortDate(inv.due_date)}</dd>
            <dt className="text-muted">Currency</dt>
            <dd>{cur}</dd>
            {inv.fx_rate && (
              <>
                <dt className="text-muted">Rate</dt>
                <dd>
                  1 {cur} = {Number(inv.fx_rate).toLocaleString("en-US")} {company.currency}
                </dd>
              </>
            )}
          </dl>
        </section>

        <table className="mt-10 w-full text-sm">
          <thead className="border-b border-line text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(items ?? []).map((it) => (
              <tr key={it.id}>
                <td className="py-3 pr-4">{it.description}</td>
                <td className="py-3 text-right whitespace-nowrap">{money(it.amount, cur)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-sm">
            <tr className="border-t border-line-strong">
              <td className="pt-4 pr-6 text-right text-muted">Total</td>
              <td className="pt-4 text-right font-semibold whitespace-nowrap">{money(inv.total, cur)}</td>
            </tr>
            <tr>
              <td className="pt-1 pr-6 text-right text-muted">Paid</td>
              <td className="pt-1 text-right whitespace-nowrap">{money(inv.paid, cur)}</td>
            </tr>
            <tr>
              <td className="pt-1 pr-6 text-right font-medium">Balance due</td>
              <td className="pt-1 text-right text-lg font-semibold whitespace-nowrap">{money(inv.balance, cur)}</td>
            </tr>
          </tfoot>
        </table>

        {(payments ?? []).length > 0 && (
          <section className="mt-10 text-sm">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Payments received</p>
            <ul className="mt-2 divide-y divide-line">
              {(payments ?? []).map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {shortDate(p.paid_on)} · {label(p.method)}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </span>
                  <span className="whitespace-nowrap">{money(p.amount, cur)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {inv.notes && <p className="mt-10 border-t border-line pt-4 text-sm whitespace-pre-line text-fg-2">{inv.notes}</p>}
      </article>

      {can("invoices") && inv.state !== "paid" && inv.state !== "void" && (
        <Card className="mx-auto mt-4 max-w-3xl print:hidden">
          <div id="pay" className="scroll-mt-6" />
          <CardHeader title="Record a payment" description={`${money(inv.balance, cur)} still owed`} />
          <form action={recordPayment} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
            <input type="hidden" name="id" value={inv.id} />
            <input type="hidden" name="back" value={`/invoices/${inv.id}`} />
            <Input name="amount" type="number" step="any" min={0} max={inv.balance} defaultValue={inv.balance} aria-label={`Amount (${cur})`} required />
            <Input name="paid_on" type="date" defaultValue={todayIn()} aria-label="Date received" />
            <Select name="method" options={PAYMENT_METHODS} aria-label="Method" />
            <Input name="reference" placeholder="Bank / M-Pesa reference" aria-label="Reference" />
            <button className="brand-gradient rounded-lg px-4 py-2 text-sm font-medium text-white shadow-glow hover:brightness-110">Save</button>
          </form>
        </Card>
      )}
    </>
  );
}
