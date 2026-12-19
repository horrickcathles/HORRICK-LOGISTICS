import { NextResponse } from "next/server";
import { BUCKETS, ageing, byCustomer, byTruck, cashFlow, comparable, months, statement, unbilled } from "@/lib/finance";
import { label } from "@/lib/format";
import { resolvePeriod, todayIn } from "@/lib/period";
import { loadFinance } from "@/lib/queries/finance";
import { getSession } from "@/lib/session";

/** The money reports as one CSV file (opens in Excel or Google Sheets). */
export async function GET(req: Request) {
  const { supabase, company, isDriver } = await getSession();
  if (isDriver) return new NextResponse("Not available for drivers.", { status: 403 });

  const q = new URL(req.url).searchParams;
  const today = todayIn();
  const period = resolvePeriod({ period: q.get("period") ?? undefined, from: q.get("from") ?? undefined, to: q.get("to") ?? undefined }, today);
  const input = await loadFinance(supabase, period, company.currency);
  const cur = company.currency;

  const rows: (string | number | null)[][] = [];
  const blank = () => rows.push([]);
  const r2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);
  const pct = (v: number | null) => (v == null ? null : `${(v * 100).toFixed(1)}%`);

  const w = comparable(period, today);
  rows.push([`${company.name}: money reports`], [`Period`, w.from, w.to], [`Compared with`, w.prevFrom, w.prevTo], [`Currency`, cur], [`Made`, today]);
  blank();

  const s = statement(input, w.from, w.to, w.prevFrom, w.prevTo);
  rows.push(["PROFIT & LOSS", "This period", "Previous period", "Same dates last year"]);
  rows.push(["Trip revenue", r2(s.current.revenue), r2(s.previous.revenue), r2(s.lastYear.revenue)]);
  for (const l of s.rows) rows.push([`Expense: ${label(l.category)}`, r2(l.current), r2(l.previous), r2(l.lastYear)]);
  rows.push(["Total expenses", r2(s.current.expenses), r2(s.previous.expenses), r2(s.lastYear.expenses)]);
  rows.push(["Operating profit", r2(s.current.profit), r2(s.previous.profit), r2(s.lastYear.profit)]);
  rows.push(["Operating margin", pct(s.current.margin), pct(s.previous.margin), pct(s.lastYear.margin)]);
  blank();

  const c = cashFlow(input, w.from, w.to);
  rows.push(["CASH FLOW", "Amount"], ["Invoiced", r2(c.invoiced)], ["Collected", r2(c.collected)], ["Spent", r2(c.spent)], ["Net cash", r2(c.netCash)], ["Collection rate", pct(c.collectionRate)]);
  blank();

  rows.push(["BY MONTH", "Revenue", "Expenses", "Profit", "Margin", "Fuel", "Invoiced", "Collected", "Net cash"]);
  for (const m of months(input, period.to)) rows.push([m.month, r2(m.revenue), r2(m.expenses), r2(m.profit), pct(m.margin), r2(m.fuel), r2(m.invoiced), r2(m.collected), r2(m.netCash)]);
  blank();

  rows.push(["BY TRUCK", "Trips", "Km", "Revenue", "Fuel", "Other costs", "Profit", "Margin", "Profit per km"]);
  for (const t of byTruck(input, w.from, w.to)) rows.push([t.plate, t.trips, t.km, r2(t.revenue), r2(t.fuel), r2(t.other), r2(t.profit), pct(t.margin), r2(t.profitPerKm)]);
  blank();

  rows.push(["BY CUSTOMER", "Trips", "Revenue", "Share", "Invoiced", "Collected", "Owes today"]);
  for (const x of byCustomer(input, w.from, w.to)) rows.push([x.name, x.trips, r2(x.revenue), pct(x.share), r2(x.invoiced), r2(x.collected), r2(x.owed)]);
  blank();

  const a = ageing(input, today);
  rows.push(["WHO OWES YOU (today)", "Total", ...BUCKETS, "Oldest due date"]);
  for (const x of a.customers) rows.push([x.name, r2(x.total), ...BUCKETS.map((b) => r2(x.byBucket[b])), x.oldest]);
  blank();

  const u = unbilled(input, today);
  rows.push(["DELIVERED, NOT INVOICED", "Trip", "Route", "Delivered", "Days waiting", "Revenue"]);
  for (const t of u.trips) rows.push([t.customer, t.reference, t.route, t.date, t.days, r2(t.revenue)]);

  const esc = (v: string | number | null | undefined) => {
    if (v == null) return "";
    const str = String(v);
    // Quote when needed, and stop spreadsheet formula injection from names like "=cmd".
    const safe = /^[=+\-@]/.test(str) && typeof v === "string" ? `'${str}` : str;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const file = `money-report-${period.from}-to-${period.to}.csv`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "no-store" },
  });
}
