"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { done, num, text } from "@/lib/form";
import { addDays } from "@/lib/period";
import { requireWrite } from "@/lib/session";

const BACK = "/invoices";

export async function createInvoice(fd: FormData) {
  const { supabase, company } = await requireWrite("invoices", BACK);
  const customer = text(fd, "customer_id");
  const issue = text(fd, "issue_date");
  if (!customer || !issue) done(BACK, { message: "Choose a customer and an issue date." });

  const currency = text(fd, "currency") ?? company.currency;
  const fx = num(fd, "fx_rate");
  if (currency !== company.currency && !(fx && fx > 0)) {
    done(BACK, { message: `Enter the exchange rate: how many ${company.currency} is 1 ${currency} on the issue date.` });
  }

  const tripIds = fd.getAll("trip_ids").map(String).filter(Boolean);
  const items: { trip_id: string | null; description: string; amount: number }[] = [];

  if (tripIds.length) {
    const [{ data: trips, error }, { data: billed }] = await Promise.all([
      supabase.from("trips").select("id, reference, origin, destination, start_date, revenue, cargo").in("id", tripIds),
      supabase.from("invoice_items").select("trip_id, invoices!inner(status, number)").in("trip_id", tripIds).neq("invoices.status", "void"),
    ]);
    if (error) done(BACK, error);
    if (billed && billed.length) {
      const inv = billed[0].invoices as unknown as { number: string } | { number: string }[];
      const num = Array.isArray(inv) ? inv[0]?.number : inv?.number;
      done(BACK, { message: `One of those trips is already on invoice ${num}. Void that invoice first if it was a mistake.` });
    }
    for (const t of trips ?? []) {
      items.push({
        trip_id: t.id,
        description: `${t.reference ?? "Trip"} · ${t.origin} → ${t.destination}${t.cargo ? ` · ${t.cargo}` : ""} (${t.start_date})`,
        amount: currency === company.currency ? Number(t.revenue) : Math.round((Number(t.revenue) / fx!) * 100) / 100,
      });
    }
  }

  const extraDesc = text(fd, "extra_description");
  const extraAmount = num(fd, "extra_amount");
  if (extraDesc || extraAmount) {
    if (!extraDesc || extraAmount === null || extraAmount < 0) done(BACK, { message: "Give the extra line both a description and an amount." });
    items.push({ trip_id: null, description: extraDesc!, amount: extraAmount! });
  }

  let due = text(fd, "due_date");
  if (!due) {
    const { data: c } = await supabase.from("customers").select("payment_terms_days").eq("id", customer).single();
    due = addDays(issue!, c?.payment_terms_days ?? 30);
  }

  const { data: id, error } = await supabase.rpc("create_invoice", {
    p_customer: customer,
    p_issue: issue,
    p_due: due,
    p_currency: currency,
    p_fx: currency === company.currency ? null : fx,
    p_notes: text(fd, "notes"),
    p_items: items,
  });
  if (error) done(BACK, error);
  revalidatePath(BACK);
  redirect(`/invoices/${id}?message=${encodeURIComponent("Invoice created.")}`);
}

export async function recordPayment(fd: FormData) {
  const { supabase } = await requireWrite("invoices", BACK);
  const invoiceId = text(fd, "id");
  const back = text(fd, "back") ?? BACK;
  const amount = num(fd, "amount");
  if (!invoiceId || !amount || amount <= 0) done(back, { message: "Enter the amount received." });

  const { data: inv } = await supabase.from("invoice_summary").select("balance, state, number").eq("id", invoiceId).single();
  if (!inv) done(back, { message: "Invoice not found." });
  if (inv!.state === "void") done(back, { message: "This invoice is void." });
  if (amount! > Number(inv!.balance) + 0.005) done(back, { message: `That is more than the ${Number(inv!.balance).toLocaleString("en-US")} still owed on ${inv!.number}.` });

  const { error } = await supabase.from("payments").insert({
    invoice_id: invoiceId,
    amount,
    paid_on: text(fd, "paid_on") ?? undefined,
    method: text(fd, "method") ?? "bank",
    reference: text(fd, "reference"),
  });
  revalidatePath(BACK);
  revalidatePath(`/invoices/${invoiceId}`);
  done(back, error, "Payment recorded.");
}

export async function voidInvoice(fd: FormData) {
  const { supabase } = await requireWrite("invoices", BACK);
  const id = text(fd, "id");
  const { data: inv } = await supabase.from("invoice_summary").select("paid").eq("id", id).single();
  if (inv && Number(inv.paid) > 0) done(BACK, { message: "This invoice has payments recorded against it, so it can't be voided." });
  const { error } = await supabase.from("invoices").update({ status: "void" }).eq("id", id);
  revalidatePath(BACK);
  done(BACK, error, "Invoice voided. Its trips can be invoiced again.");
}
