import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/fetch-all";
import { earliestNeeded, type FInput, type FInvoice, type FPayment, type FTrip } from "@/lib/finance";
import type { ExpenseRow } from "@/lib/metrics";
import type { Period } from "@/lib/period";

/**
 * Everything the money reports need (RLS-scoped to the signed-in company):
 * trips and expenses from a year before the period (for last-year comparisons and
 * 12-month trends), every invoice and payment (for ageing and cash), and which trips
 * are already on an invoice.
 */
export async function loadFinance(supabase: SupabaseClient, period: Period, currency: string): Promise<FInput> {
  const from = earliestNeeded(period.from, period.to, period.prevFrom);
  const [trips, expenses, invoices, payments, items, trucks, customers] = await Promise.all([
    fetchAll<FTrip>((a, b) =>
      supabase
        .from("trips")
        .select("id, reference, truck_id, customer_id, client_name, origin, destination, distance_km, start_date, end_date, status, revenue")
        // Trips in the reporting windows, plus every delivered trip (to find ones never invoiced).
        .or(`and(start_date.gte.${from},start_date.lte.${period.to}),status.eq.delivered`)
        .order("id")
        .range(a, b),
    ),
    fetchAll<ExpenseRow>((a, b) => supabase.from("expenses").select("id, truck_id, trip_id, category, amount, expense_date").gte("expense_date", from).lte("expense_date", period.to).order("id").range(a, b)),
    fetchAll<FInvoice>((a, b) =>
      supabase.from("invoice_summary").select("id, number, customer_id, issue_date, due_date, currency, fx_rate, status, total, paid, balance").order("id").range(a, b),
    ),
    fetchAll<FPayment>((a, b) => supabase.from("payments").select("invoice_id, amount, paid_on").order("id").range(a, b)),
    fetchAll<{ trip_id: string | null; invoice: { status: string } | { status: string }[] | null }>((a, b) =>
      supabase.from("invoice_items").select("trip_id, invoice:invoices(status)").not("trip_id", "is", null).order("id").range(a, b),
    ),
    supabase.from("trucks").select("id, plate_number").order("plate_number"),
    supabase.from("customers").select("id, name").order("name"),
  ]);

  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
  const invoicedTripIds = new Set(items.filter((i) => i.trip_id && one(i.invoice)?.status !== "void").map((i) => i.trip_id as string));

  return {
    trips,
    expenses,
    invoices,
    payments,
    invoicedTripIds,
    trucks: trucks.data ?? [],
    customers: customers.data ?? [],
    currency,
  };
}
