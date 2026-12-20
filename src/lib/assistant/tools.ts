import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { fetchAll } from "@/lib/fetch-all";
import { FINANCE_DEFINITIONS, ageing, byCustomer, byTruck, cashFlow, comparable, statement, unbilled } from "@/lib/finance";
import { FUEL_DEFINITIONS, fuelReport } from "@/lib/fuel";
import { money } from "@/lib/format";
import { PERIOD_LABELS, resolvePeriod, todayIn } from "@/lib/period";
import { getNews, searchNews } from "@/lib/intel/news";
import { getRates } from "@/lib/intel/rates";
import { loadBriefing } from "@/lib/queries/briefing";
import { loadFinance } from "@/lib/queries/finance";
import { loadFuelRecords } from "@/lib/queries/fuel";
import { loadOverview } from "@/lib/queries/overview";
import type { getSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, TRIP_STATUSES, TRIP_STATUS_LABELS } from "@/lib/types";

/**
 * Horrick AI's tools.
 *
 * Every tool runs with the signed-in person's own Supabase client, so Row Level
 * Security keeps it inside their company and their role, exactly like the
 * pages. Tools that READ answer straight away. Tools that CHANGE data are only
 * PREPARED: they are checked, written to the ai_actions log as "proposed", and
 * shown to the person with a Confirm button. Nothing is saved until they confirm.
 */

export type Session = Awaited<ReturnType<typeof getSession>>;
type Input = Record<string, unknown>;

export type ReadTool = { kind: "read"; def: Anthropic.Tool; run: (input: Input, s: Session) => Promise<{ result: unknown; navigate?: string }> };
export type Prepared = { summary: string; payload: Input } | { error: string };
export type Executed = { ok: boolean; message: string; navigate?: string };
export type WriteTool = {
  kind: "write";
  def: Anthropic.Tool;
  allowed: (s: Session) => boolean;
  prepare: (input: Input, s: Session, lang?: string) => Promise<Prepared>;
  execute: (payload: Input, s: Session, lang?: string) => Promise<Executed>;
};
export type Tool = ReadTool | WriteTool;

/* ───────────────────────────── Helpers ───────────────────────────── */

const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v.replace(/[,\s]/g, ""))) ? Number(v.replace(/[,\s]/g, "")) : undefined);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const date = (v: unknown) => (typeof v === "string" && ISO.test(v) ? v : undefined);
const norm = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();
const today = (s: Session) => todayIn(s.company.time_zone ?? undefined);
const refresh = (...paths: string[]) => paths.forEach((p) => revalidatePath(p));

async function trucks(s: Session) {
  const { data } = await s.supabase.from("trucks").select("id, plate_number, make, model, status, capacity_tonnes").is("archived_at", null).order("plate_number");
  return data ?? [];
}

async function findTruck(s: Session, plate?: string): Promise<{ id: string | null; plate?: string; error?: string }> {
  if (!plate) return { id: null };
  const list = await trucks(s);
  const hit = list.find((t) => norm(t.plate_number) === norm(plate)) ?? list.filter((t) => norm(t.plate_number).includes(norm(plate)));
  const one = Array.isArray(hit) ? (hit.length === 1 ? hit[0] : null) : hit;
  if (!one) {
    const options = Array.isArray(hit) && hit.length > 1 ? hit : list;
    return { id: null, error: `No single truck matches "${plate}". Trucks: ${options.map((t) => t.plate_number).join(", ") || "none yet"}. Ask which one.` };
  }
  return { id: one.id, plate: one.plate_number };
}

async function findDriver(s: Session, name?: string): Promise<{ id: string | null; name?: string; error?: string }> {
  if (!name) return { id: null };
  const { data } = await s.supabase.from("drivers").select("id, full_name").is("archived_at", null).ilike("full_name", `%${name.replace(/[%_]/g, "")}%`);
  if (!data?.length) return { id: null, error: `No driver matches "${name}".` };
  if (data.length > 1) return { id: null, error: `Several drivers match "${name}": ${data.map((d) => d.full_name).join(", ")}. Ask which one.` };
  return { id: data[0].id, name: data[0].full_name };
}

async function findTrip(s: Session, reference?: string) {
  if (!reference) return null;
  const { data } = await s.supabase.from("trips").select("id, reference, origin, destination, status, truck_id, driver_id, actual_departure, end_date").ilike("reference", reference.trim()).maybeSingle();
  return data;
}


/** A truck or driver this person has asked Horrick AI to add but hasn't confirmed yet (so one message can add a truck AND its first trip). */
async function pendingNew(s: Session, tool: "create_truck" | "create_driver", value?: string): Promise<string | undefined> {
  if (!value) return undefined;
  const since = new Date(Date.now() - 30 * 60_000).toISOString();
  const { data } = await s.supabase.from("ai_actions").select("input").eq("user_id", s.user.id).eq("tool", tool).eq("status", "proposed").gte("created_at", since);
  const want = tool === "create_truck" ? norm(value) : value.trim().toLowerCase();
  for (const r of data ?? []) {
    const inp = (r.input ?? {}) as Record<string, unknown>;
    const v = String(tool === "create_truck" ? inp.plate_number ?? "" : inp.full_name ?? "");
    if (tool === "create_truck" ? norm(v) === want || norm(v).includes(want) : v.toLowerCase().includes(want)) return v;
  }
  return undefined;
}

/** Resolve a truck/driver that was still waiting for confirmation when the change was prepared. */
async function resolvePending(s: Session, p: Input): Promise<{ row: Input; error?: string }> {
  const { pending_plate, pending_driver, ...row } = p;
  if (typeof pending_plate === "string") {
    const { data } = await s.supabase.from("trucks").select("id").eq("plate_number", pending_plate).maybeSingle();
    if (!data) return { row, error: `Confirm truck ${pending_plate} first.` };
    row.truck_id = data.id;
  }
  if (typeof pending_driver === "string") {
    const { data } = await s.supabase.from("drivers").select("id").eq("full_name", pending_driver).maybeSingle();
    if (!data) return { row, error: `Confirm driver ${pending_driver} first.` };
    row.driver_id = data.id;
  }
  return { row };
}

/* ───────────────────────────── Read tools (managers) ───────────────────────────── */

const PAGES = {
  overview: "/dashboard",
  dispatch: "/dispatch",
  trucks: "/trucks",
  trips: "/trips",
  drivers: "/drivers",
  customers: "/customers",
  expenses: "/expenses",
  fuel: "/fuel",
  money_reports: "/finance",
  driver_performance: "/drivers/performance",
  documents: "/documents",
  reports: "/reports",
  tanker_checks: "/cargo",
  invoices: "/invoices",
  maintenance: "/maintenance",
  notifications: "/notifications",
  settings: "/settings",
  intelligence: "/intelligence",
  exchange_rates: "/intelligence/markets",
  route_weather: "/intelligence/weather",
  learn: "/intelligence/learn",
} as const;

const PERIOD_KEYS = ["today", "week", "month", "last_month", "quarter", "year", "custom"] as const;

const businessSummary: ReadTool = {
  kind: "read",
  def: {
    name: "get_business_summary",
    description:
      "Revenue, expenses, operating profit, margin, fuel spend, trip counts, fleet status, utilisation, on-time %, profit per truck, most profitable routes, expense breakdown and unpaid invoices for a period. Use for any question about money, profit, performance, or which truck or route made or lost money.",
    input_schema: {
      type: "object",
      properties: {
        period: { type: "string", enum: [...PERIOD_KEYS], description: "Default: month (this month so far)." },
        from: { type: "string", description: "YYYY-MM-DD, only with period=custom" },
        to: { type: "string", description: "YYYY-MM-DD, only with period=custom" },
        plate: { type: "string", description: "Optional: one truck's plate number" },
      },
    },
  },
  async run(input, s) {
    const truck = await findTruck(s, str(input.plate));
    if (truck.error) return { result: { error: truck.error } };
    const t = today(s);
    const period = resolvePeriod({ period: str(input.period) ?? "month", from: str(input.from), to: str(input.to) }, t);
    const d = await loadOverview(s.supabase, period, t, truck.id, s.company.currency);
    const o = d.overview;
    return {
      result: {
        currency: s.company.currency,
        period: { label: PERIOD_LABELS[period.key], from: period.from, to: period.to, comparedWith: { from: period.prevFrom, to: period.prevTo } },
        truck: truck.plate ?? "all trucks",
        thisPeriod: o.current,
        previousPeriod: o.previous,
        fleet: o.fleet,
        trips: o.tripCounts,
        onTimePct: o.onTime.pct,
        utilisationPct: o.utilisation.pct,
        perKm: o.perKm,
        profitByTruck: o.truckProfit.slice(0, 15),
        routes: o.routes.slice(0, 8),
        expenseBreakdown: o.expenseBreakdown,
        unpaidInvoices: d.receivables,
        hasAnyData: d.hasAnyData,
        definitions: "Revenue = agreed price of trips that started in the period (booked, not cash). Expenses = expenses dated in the period. Profit = revenue − expenses.",
      },
    };
  },
};

const listTrucks: ReadTool = {
  kind: "read",
  def: { name: "list_trucks", description: "All trucks: plate, make/model, status, capacity. Use to find a truck or check a plate.", input_schema: { type: "object", properties: {} } },
  async run(_i, s) {
    return { result: await trucks(s) };
  },
};

const listDrivers: ReadTool = {
  kind: "read",
  def: { name: "list_drivers", description: "All drivers: name, phone, status, licence expiry, whether they use the driver app.", input_schema: { type: "object", properties: {} } },
  async run(_i, s) {
    const { data } = await s.supabase.from("drivers").select("full_name, phone, status, license_expiry, user_id").is("archived_at", null).order("full_name");
    return { result: (data ?? []).map(({ user_id, ...d }) => ({ ...d, uses_driver_app: !!user_id })) };
  },
};

const findTrips: ReadTool = {
  kind: "read",
  def: {
    name: "find_trips",
    description: "Trips, newest first, optionally filtered by status, truck plate or driver name. Includes revenue, dates and references.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: [...TRIP_STATUSES] },
        plate: { type: "string" },
        driver_name: { type: "string" },
        limit: { type: "number", description: "Default 10, max 50" },
      },
    },
  },
  async run(input, s) {
    const truck = await findTruck(s, str(input.plate));
    if (truck.error) return { result: { error: truck.error } };
    const driver = await findDriver(s, str(input.driver_name));
    if (driver.error) return { result: { error: driver.error } };
    let q = s.supabase
      .from("trips")
      .select("reference, origin, destination, status, start_date, expected_arrival, end_date, revenue, client_name, cargo, truck:trucks(plate_number), driver:drivers(full_name)")
      .order("start_date", { ascending: false })
      .limit(Math.min(Math.max(Number(input.limit) || 10, 1), 50));
    if (str(input.status)) q = q.eq("status", str(input.status)!);
    if (truck.id) q = q.eq("truck_id", truck.id);
    if (driver.id) q = q.eq("driver_id", driver.id);
    const { data, error } = await q;
    return { result: error ? { error: error.message } : data };
  },
};

const unpaidInvoices: ReadTool = {
  kind: "read",
  def: { name: "unpaid_invoices", description: "Open invoices (unpaid, partly paid, overdue) with customer, amount owed and due date, biggest overdue first.", input_schema: { type: "object", properties: {} } },
  async run(_i, s) {
    const { data, error } = await s.supabase
      .from("invoice_summary")
      .select("number, customer_id, issue_date, due_date, currency, total, paid, balance, state")
      .in("state", ["overdue", "unpaid", "partial"])
      .order("due_date")
      .limit(50);
    if (error) return { result: { error: error.message } };
    const ids = [...new Set((data ?? []).map((i) => i.customer_id))];
    const { data: customers } = ids.length ? await s.supabase.from("customers").select("id, name").in("id", ids) : { data: [] };
    const name = new Map((customers ?? []).map((c) => [c.id, c.name]));
    return { result: (data ?? []).map(({ customer_id, ...i }) => ({ ...i, customer: name.get(customer_id) ?? "Unknown" })) };
  },
};

const driverPerformance: ReadTool = {
  kind: "read",
  def: {
    name: "driver_performance",
    description: "Per driver for a period: trips started, trips completed, completed on time (vs expected arrival), km driven on trips with a distance, and revenue of their trips.",
    input_schema: { type: "object", properties: { period: { type: "string", enum: [...PERIOD_KEYS] }, from: { type: "string" }, to: { type: "string" } } },
  },
  async run(input, s) {
    const period = resolvePeriod({ period: str(input.period) ?? "month", from: str(input.from), to: str(input.to) }, today(s));
    const [{ data: drivers }, trips] = await Promise.all([
      s.supabase.from("drivers").select("id, full_name").is("archived_at", null),
      fetchAll<{ driver_id: string | null; status: string; start_date: string; end_date: string | null; expected_arrival: string | null; distance_km: number | null; revenue: number }>((a, b) =>
        s.supabase.from("trips").select("driver_id, status, start_date, end_date, expected_arrival, distance_km, revenue").not("driver_id", "is", null).neq("status", "cancelled").gte("start_date", period.prevFrom).order("id").range(a, b),
      ),
    ]);
    const rows = (drivers ?? []).map((d) => {
      const mine = trips.filter((t) => t.driver_id === d.id);
      const started = mine.filter((t) => t.start_date >= period.from && t.start_date <= period.to);
      const done = mine.filter((t) => t.status === "delivered" && (t.end_date ?? t.start_date) >= period.from && (t.end_date ?? t.start_date) <= period.to);
      const timed = done.filter((t) => t.expected_arrival && t.end_date);
      return {
        driver: d.full_name,
        tripsStarted: started.length,
        tripsCompleted: done.length,
        onTimePct: timed.length ? timed.filter((t) => t.end_date! <= t.expected_arrival!).length / timed.length : null,
        onTimeSample: timed.length,
        km: started.reduce((sum, t) => sum + Number(t.distance_km ?? 0), 0),
        revenue: started.reduce((sum, t) => sum + Number(t.revenue ?? 0), 0),
      };
    });
    return { result: { period: { label: PERIOD_LABELS[period.key], from: period.from, to: period.to }, currency: s.company.currency, drivers: rows.sort((a, b) => b.tripsCompleted - a.tripsCompleted) } };
  },
};

const fuelIntelligence: ReadTool = {
  kind: "read",
  def: {
    name: "fuel_intelligence",
    description:
      "Fuel efficiency for a period: fleet and per-truck km per litre against each truck's usual figure, fuel spend, cost per km, possible extra fuel (estimate), and warnings (low km/L, price above usual, unusually large fills, fills close together, odometer problems) with the fills behind each. Use for any question about fuel, diesel, fuel theft or waste, or which truck uses too much fuel.",
    input_schema: { type: "object", properties: { period: { type: "string", enum: [...PERIOD_KEYS] }, from: { type: "string" }, to: { type: "string" }, plate: { type: "string" } } },
  },
  async run(input, s) {
    const period = resolvePeriod({ period: str(input.period) ?? "month", from: str(input.from), to: str(input.to) }, today(s));
    const t = str(input.plate) ? await findTruck(s, str(input.plate)) : { id: null as string | null };
    if ("error" in t && t.error) return { result: { error: t.error } };
    const [records, { data: trucks }] = await Promise.all([loadFuelRecords(s.supabase, period.to), s.supabase.from("trucks").select("id, plate_number")]);
    const r = fuelReport(t.id ? records.filter((x) => x.truck_id === t.id) : records, trucks ?? [], { from: period.from, to: period.to, currency: s.company.currency });
    const plate = new Map((trucks ?? []).map((x) => [x.id, x.plate_number]));
    return {
      result: {
        period: { label: PERIOD_LABELS[period.key], from: period.from, to: period.to },
        currency: s.company.currency,
        method: FUEL_DEFINITIONS.kmPerLitre,
        fleet: { spend: r.spend, litres: r.litres, kmChecked: r.km, kmPerLitre: r.kmPerL, costPerKm: r.costPerKm, pricePerLitre: r.pricePerL, dataCoverage: r.coverage, possibleExtraLitres: r.extraLitres, possibleExtraCost: r.extraCost },
        trucks: r.trucks.map((x) => ({ plate: x.plate, kmPerLitre: x.kmPerL, usualKmPerLitre: x.usual, vsUsual: x.vsUsual, litres: x.litres, spend: x.spend, costPerKm: x.costPerKm, warnings: x.warnings })),
        warnings: r.warnings.slice(0, 15).map((w) => ({
          severity: w.severity,
          truck: w.truck_id ? plate.get(w.truck_id) : null,
          date: w.date,
          title: w.title,
          reason: w.reason,
          extraCost: w.extraCost,
          fills: w.records.map((f) => ({ date: f.date, litres: f.litres, odometerKm: f.odometer_km, amount: f.amount, station: f.vendor, trip: f.trip_ref, driver: f.driver })),
        })),
        note: "Warnings compare each truck with its own usual figure and assume full-tank fills. They are things to check, not proof of theft.",
      },
      navigate: undefined,
    };
  },
};

const moneyReport: ReadTool = {
  kind: "read",
  def: {
    name: "money_report",
    description:
      "Profit & loss by expense category against the previous period and the same dates last year; cash flow (invoiced, collected, spent, net cash, collection rate); who owes money by how late (ageing); delivered trips not invoiced yet; profit by truck (fuel split out) and by customer. Use for P&L, cash, receivables, 'who owes me', unbilled work, year-on-year and customer questions.",
    input_schema: { type: "object", properties: { period: { type: "string", enum: [...PERIOD_KEYS] }, from: { type: "string" }, to: { type: "string" } } },
  },
  async run(input, s) {
    const t = today(s);
    const period = resolvePeriod({ period: str(input.period) ?? "month", from: str(input.from), to: str(input.to) }, t);
    const f = await loadFinance(s.supabase, period, s.company.currency);
    const w = comparable(period, t);
    const st = statement(f, w.from, w.to, w.prevFrom, w.prevTo);
    const age = ageing(f, t);
    const unb = unbilled(f, t);
    return {
      result: {
        period: { label: PERIOD_LABELS[period.key], from: w.from, to: w.to, comparedWith: { from: w.prevFrom, to: w.prevTo }, cutAtToday: w.partial },
        currency: s.company.currency,
        profitAndLoss: { current: st.current, previous: st.previous, sameDatesLastYear: st.lastYear },
        cashFlow: cashFlow(f, w.from, w.to),
        owedToday: { total: age.total, byLateness: age.buckets, topCustomers: age.customers.slice(0, 5).map((c) => ({ name: c.name, total: c.total, oldestDue: c.oldest })) },
        notInvoicedYet: { total: unb.total, trips: unb.trips.slice(0, 10) },
        byTruck: byTruck(f, w.from, w.to),
        byCustomer: byCustomer(f, w.from, w.to).slice(0, 10),
        definitions: FINANCE_DEFINITIONS,
      },
    };
  },
};

const briefing: ReadTool = {
  kind: "read",
  def: {
    name: "daily_briefing",
    description:
      "Today's briefing: this month so far, delayed trips, driver problem reports, trips leaving soon without a truck or driver, overdue invoices, expiring documents and services, expenses waiting for approval, and the top suggested actions. Use for 'what should I do today', 'what needs attention', 'how is the business'.",
    input_schema: { type: "object", properties: {} },
  },
  async run(_i, s) {
    return { result: await loadBriefing(s.supabase, s.company, today(s)) };
  },
};

const pendingApprovals: ReadTool = {
  kind: "read",
  def: { name: "pending_driver_expenses", description: "Fuel and other costs drivers submitted that wait for approval, with driver, amount, trip and date.", input_schema: { type: "object", properties: {} } },
  async run(_i, s) {
    const { data, error } = await s.supabase
      .from("expense_submissions")
      .select("id, category, amount, litres, vendor, note, spent_on, driver:drivers(full_name), trip:trips(reference), truck:trucks(plate_number)")
      .eq("status", "pending")
      .order("created_at");
    return { result: error ? { error: error.message } : data };
  },
};

const openPage: ReadTool = {
  kind: "read",
  def: {
    name: "open_page",
    description: "Take the person to a section of the app. Use when they ask to go to, open or show a page.",
    input_schema: {
      type: "object",
      properties: {
        page: { type: "string", enum: Object.keys(PAGES) },
        filter: { type: "string", description: "For trips: a status to filter by" },
        add: { type: "boolean", description: "Open the 'add new' form on that page" },
      },
      required: ["page"],
    },
  },
  async run(input) {
    const href = PAGES[str(input.page) as keyof typeof PAGES];
    if (!href) return { result: { error: "Unknown page" } };
    const params = new URLSearchParams();
    if (input.add) params.set("add", "1");
    if (href === "/trips" && str(input.filter)) params.set("status", str(input.filter)!);
    const url = params.size ? `${href}?${params}` : href;
    return { result: { opened: url }, navigate: url };
  },
};

const industryNews: ReadTool = {
  kind: "read",
  def: {
    name: "industry_news",
    description:
      "Recent logistics news (last 30 days) from named publishers and East African news sites: headline, publisher, date, region, topics and link. Use for questions about the industry, a company (e.g. DP World, Maersk), ports, corridors, fuel, rules or opportunities. Answer only from what it returns, name the publisher and date, and say so if nothing relevant is found.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords, e.g. 'DP World Dar es Salaam' or 'electric trucks'" },
        region: { type: "string", enum: ["Tanzania", "East Africa", "Africa", "Global"] },
      },
    },
  },
  async run(input) {
    const feed = await getNews();
    const pool = str(input.region) ? feed.items.filter((i) => i.region === str(input.region)) : feed.items;
    const hits = searchNews(pool, str(input.query) ?? "", 12);
    return {
      result: {
        checkedAt: feed.fetchedAt,
        items: hits.map((i) => ({ headline: i.title, publisher: i.publisher, date: i.publishedAt?.slice(0, 10) ?? "unknown", region: i.region, topics: i.topics, summary: i.summary || undefined, link: i.url })),
        note: hits.length ? "Headlines and summaries are the publishers' own." : "Nothing matching in the last 30 days of our sources.",
      },
    };
  },
};

const exchangeRates: ReadTool = {
  kind: "read",
  def: {
    name: "exchange_rates",
    description: "Today's reference exchange rates (published once a day by ExchangeRate-API; not bank rates) for converting between currencies such as TZS, USD, EUR, KES, UGX, RWF, ZMW.",
    input_schema: { type: "object", properties: { currencies: { type: "array", items: { type: "string" }, description: "ISO codes, e.g. ['USD','KES']" } } },
  },
  async run(input) {
    const r = await getRates();
    if (!r.ok) return { result: { error: "Rates are not available just now." } };
    const want = Array.isArray(input.currencies) ? (input.currencies as unknown[]).filter((c): c is string => typeof c === "string").map((c) => c.toUpperCase()).slice(0, 12) : ["TZS", "USD", "EUR", "GBP", "KES", "UGX", "RWF", "ZMW"];
    return { result: { base: r.base, publishedAt: r.updatedAt, source: "ExchangeRate-API (reference rates, not bank rates)", unitsPerUSD: Object.fromEntries(want.filter((c) => r.rates[c]).map((c) => [c, r.rates[c]])) } };
  },
};

/* ───────────────────────────── Write tools (managers) ───────────────────────────── */

const logExpense: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("expenses"),
  def: {
    name: "log_expense",
    description: "Prepare a fuel or other expense for the person to confirm. Amount is in the company currency. Include litres for fuel if said. Link a truck by plate and/or a trip by reference (HL-YYYY-NNNN) when mentioned.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: [...EXPENSE_CATEGORIES] },
        amount: { type: "number" },
        litres: { type: "number" },
        plate: { type: "string" },
        trip_reference: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD; default today" },
        vendor: { type: "string", description: "Fuel station or supplier" },
        notes: { type: "string" },
      },
      required: ["category", "amount"],
    },
  },
  async prepare(input, s) {
    const category = str(input.category) ?? "other";
    if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return { error: "Unknown category." };
    const amount = num(input.amount);
    if (amount === undefined || amount <= 0) return { error: "The amount is missing. Ask how much was spent." };
    const truck = await findTruck(s, str(input.plate));
    const pendingPlate = truck.error ? await pendingNew(s, "create_truck", str(input.plate)) : undefined;
    if (truck.error && !pendingPlate) return { error: truck.error };
    let trip = null;
    if (str(input.trip_reference)) {
      trip = await findTrip(s, str(input.trip_reference));
      if (!trip) return { error: `No trip with reference ${input.trip_reference}.` };
    }
    const litres = num(input.litres);
    const d = date(input.date) ?? today(s);
    return {
      summary: [`Log ${category} ${money(amount, s.company.currency)}`, litres ? `${litres} L` : null, truck.plate ?? pendingPlate, trip?.reference, str(input.vendor), d === today(s) ? "today" : d].filter(Boolean).join(" · "),
      payload: {
        category, amount, litres: litres ?? null, truck_id: truck.id ?? (trip?.truck_id ?? null), trip_id: trip?.id ?? null, vendor: str(input.vendor, 200) ?? null, expense_date: d, notes: str(input.notes) ?? "Added with Horrick AI",
        ...(pendingPlate ? { pending_plate: pendingPlate } : {}),
      },
    };
  },
  async execute(raw, s) {
    const resolved = await resolvePending(s, raw);
    if (resolved.error) return { ok: false, message: resolved.error };
    const p = resolved.row;
    const { error } = await s.supabase.from("expenses").insert(p);
    if (error) return { ok: false, message: error.message };
    refresh("/expenses", "/dashboard");
    return { ok: true, message: `Saved: ${p.category} ${money(Number(p.amount), s.company.currency)}.` };
  },
};

const createTrip: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("trips"),
  def: {
    name: "create_trip",
    description: "Prepare a new trip for the person to confirm. Only origin and destination are required.",
    input_schema: {
      type: "object",
      properties: {
        origin: { type: "string" },
        destination: { type: "string" },
        plate: { type: "string", description: "Truck plate number" },
        driver_name: { type: "string" },
        customer_name: { type: "string", description: "Matched to an existing customer by name; a new one is created if none" },
        revenue: { type: "number", description: "Agreed price in company currency" },
        distance_km: { type: "number" },
        cargo: { type: "string" },
        cargo_weight_tonnes: { type: "number" },
        start_date: { type: "string", description: "YYYY-MM-DD; default today" },
        expected_arrival: { type: "string", description: "YYYY-MM-DD" },
        driver_instructions: { type: "string", description: "Instructions shown to the driver in the driver app" },
      },
      required: ["origin", "destination"],
    },
  },
  async prepare(input, s) {
    const origin = str(input.origin, 120);
    const destination = str(input.destination, 120);
    if (!origin || !destination) return { error: "Ask where the trip starts and ends." };
    const truck = await findTruck(s, str(input.plate));
    const pendingPlate = truck.error ? await pendingNew(s, "create_truck", str(input.plate)) : undefined;
    if (truck.error && !pendingPlate) return { error: truck.error };
    const driver = await findDriver(s, str(input.driver_name));
    const pendingDriver = driver.error ? await pendingNew(s, "create_driver", str(input.driver_name)) : undefined;
    if (driver.error && !pendingDriver) return { error: driver.error };
    const start = date(input.start_date) ?? today(s);
    const eta = date(input.expected_arrival) ?? null;
    if (eta && eta < start) return { error: "Expected arrival is before departure. Ask for the right dates." };
    const revenue = num(input.revenue);
    const status = (truck.id || pendingPlate) && (driver.id || pendingDriver) ? "assigned" : "planned";
    return {
      summary: [`New trip ${origin} → ${destination}`, start === today(s) ? "leaving today" : `leaving ${start}`, truck.plate ?? pendingPlate, driver.name ?? pendingDriver, str(input.customer_name), revenue ? money(revenue, s.company.currency) : null].filter(Boolean).join(" · "),
      payload: {
        origin,
        destination,
        truck_id: truck.id,
        driver_id: driver.id,
        customer_name: str(input.customer_name, 120) ?? null,
        cargo: str(input.cargo, 200) ?? null,
        cargo_weight_tonnes: num(input.cargo_weight_tonnes) ?? null,
        distance_km: num(input.distance_km) ?? null,
        start_date: start,
        expected_arrival: eta,
        status,
        revenue: revenue ?? 0,
        driver_instructions: str(input.driver_instructions) ?? null,
        ...(pendingPlate ? { pending_plate: pendingPlate } : {}),
        ...(pendingDriver ? { pending_driver: pendingDriver } : {}),
      },
    };
  },
  async execute(raw, s) {
    const resolved = await resolvePending(s, raw);
    if (resolved.error) return { ok: false, message: resolved.error };
    const p = resolved.row;
    let customerId: string | null = null;
    const customer = typeof p.customer_name === "string" ? p.customer_name : null;
    if (customer) {
      const { data: existing } = await s.supabase.from("customers").select("id").ilike("name", customer).maybeSingle();
      if (existing) customerId = existing.id;
      else {
        const { data: created, error } = await s.supabase.from("customers").insert({ name: customer }).select("id").single();
        if (error) return { ok: false, message: error.message };
        customerId = created.id;
      }
    }
    const { customer_name: _c, ...row } = p;
    void _c;
    const { data, error } = await s.supabase
      .from("trips")
      .insert({ ...row, customer_id: customerId, client_name: customer, notes: "Added with Horrick AI" })
      .select("reference")
      .single();
    if (error) return { ok: false, message: error.message };
    refresh("/trips", "/dispatch", "/dashboard");
    return { ok: true, message: `Saved trip ${data.reference}: ${p.origin} → ${p.destination}.` };
  },
};

const updateTripStatus: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("trips"),
  def: {
    name: "update_trip_status",
    description: `Prepare a trip status change for the person to confirm. Statuses: ${TRIP_STATUSES.map((x) => `${x} (${TRIP_STATUS_LABELS[x]})`).join(", ")}.`,
    input_schema: {
      type: "object",
      properties: { reference: { type: "string", description: "Trip reference, e.g. HL-2026-0012" }, status: { type: "string", enum: [...TRIP_STATUSES] } },
      required: ["reference", "status"],
    },
  },
  async prepare(input, s) {
    const status = str(input.status);
    if (!status || !(TRIP_STATUSES as readonly string[]).includes(status)) return { error: "Unknown status." };
    const trip = await findTrip(s, str(input.reference));
    if (!trip) return { error: `No trip with reference ${input.reference}. Use find_trips to look it up.` };
    if (trip.status === status) return { error: `${trip.reference} is already ${TRIP_STATUS_LABELS[status as keyof typeof TRIP_STATUS_LABELS]}.` };
    return {
      summary: `${trip.reference} (${trip.origin} → ${trip.destination}): ${TRIP_STATUS_LABELS[trip.status as keyof typeof TRIP_STATUS_LABELS] ?? trip.status} → ${TRIP_STATUS_LABELS[status as keyof typeof TRIP_STATUS_LABELS]}`,
      payload: { trip_id: trip.id, status },
    };
  },
  async execute(p, s) {
    const { data: trip } = await s.supabase.from("trips").select("reference, actual_departure, end_date").eq("id", p.trip_id).single();
    if (!trip) return { ok: false, message: "That trip no longer exists." };
    const t = today(s);
    const status = String(p.status);
    const patch: Record<string, unknown> = { status };
    if (["in_transit", "delayed", "delivered"].includes(status) && !trip.actual_departure) patch.actual_departure = t;
    if (status === "delivered" && !trip.end_date) patch.end_date = t;
    if (status !== "delivered") patch.end_date = null;
    const { error } = await s.supabase.from("trips").update(patch).eq("id", p.trip_id);
    if (error) return { ok: false, message: error.message };
    refresh("/trips", "/dispatch", "/dashboard");
    return { ok: true, message: `Saved: ${trip.reference} is now ${TRIP_STATUS_LABELS[status as keyof typeof TRIP_STATUS_LABELS]}.` };
  },
};

const assignTrip: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("trips"),
  def: {
    name: "assign_trip",
    description: "Prepare assigning a truck and/or driver to a trip, for the person to confirm. If they ask who is best, call daily_briefing or find_trips first, or suggest opening the dispatch board which shows suggestions.",
    input_schema: {
      type: "object",
      properties: { reference: { type: "string" }, plate: { type: "string" }, driver_name: { type: "string" } },
      required: ["reference"],
    },
  },
  async prepare(input, s) {
    const trip = await findTrip(s, str(input.reference));
    if (!trip) return { error: `No trip with reference ${input.reference}.` };
    if (["delivered", "cancelled"].includes(trip.status)) return { error: `${trip.reference} is already ${trip.status}.` };
    const truck = await findTruck(s, str(input.plate));
    if (truck.error) return { error: truck.error };
    const driver = await findDriver(s, str(input.driver_name));
    if (driver.error) return { error: driver.error };
    if (!truck.id && !driver.id) return { error: "Ask which truck and/or driver to assign." };
    return {
      summary: `Assign ${[truck.plate, driver.name].filter(Boolean).join(" and ")} to ${trip.reference} (${trip.origin} → ${trip.destination})`,
      payload: { trip_id: trip.id, truck_id: truck.id ?? trip.truck_id, driver_id: driver.id ?? trip.driver_id },
    };
  },
  async execute(p, s) {
    const { data: trip } = await s.supabase.from("trips").select("reference, status").eq("id", p.trip_id).single();
    if (!trip) return { ok: false, message: "That trip no longer exists." };
    const patch: Record<string, unknown> = { truck_id: p.truck_id, driver_id: p.driver_id };
    if (p.truck_id && p.driver_id && ["draft", "planned"].includes(trip.status)) patch.status = "assigned";
    const { error } = await s.supabase.from("trips").update(patch).eq("id", p.trip_id);
    if (error) return { ok: false, message: error.message };
    refresh("/trips", "/dispatch");
    return { ok: true, message: `Saved: ${trip.reference} assigned.` };
  },
};

const reviewDriverExpense: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("expenses"),
  def: {
    name: "review_driver_expense",
    description: "Prepare approving or rejecting a cost a driver submitted (ids from pending_driver_expenses), for the person to confirm. Approved costs become real expenses.",
    input_schema: { type: "object", properties: { id: { type: "string" }, approve: { type: "boolean" }, note: { type: "string" } }, required: ["id", "approve"] },
  },
  async prepare(input, s) {
    const { data } = await s.supabase.from("expense_submissions").select("id, category, amount, status, driver:drivers(full_name)").eq("id", str(input.id) ?? "").maybeSingle();
    if (!data) return { error: "Submission not found. Call pending_driver_expenses for the ids." };
    if (data.status !== "pending") return { error: `That one was already ${data.status}.` };
    const who = (Array.isArray(data.driver) ? data.driver[0] : data.driver) as { full_name?: string } | null;
    return {
      summary: `${input.approve ? "Approve" : "Reject"} ${data.category} ${money(Number(data.amount), s.company.currency)} from ${who?.full_name ?? "a driver"}`,
      payload: { id: data.id, approve: !!input.approve, note: str(input.note) ?? null },
    };
  },
  async execute(p, s) {
    const { error } = await s.supabase.rpc("review_expense_submission", { p_id: p.id, p_approve: p.approve, p_note: p.note });
    if (error) return { ok: false, message: error.message };
    refresh("/expenses", "/dashboard");
    return { ok: true, message: p.approve ? "Approved. It now counts in expenses." : "Rejected." };
  },
};

/* ───────────────────────────── Driver tools ───────────────────────────── */

type DriverTrip = { id: string; reference: string | null; origin: string; destination: string; status: string; plate_number: string | null };

async function myTrips(s: Session): Promise<DriverTrip[]> {
  const { data } = await s.supabase.rpc("driver_trips");
  return (data ?? []) as DriverTrip[];
}

async function myTrip(s: Session, reference?: string): Promise<DriverTrip | { error: string }> {
  const trips = await myTrips(s);
  if (reference) {
    const hit = trips.find((t) => (t.reference ?? "").toLowerCase() === reference.toLowerCase());
    return hit ?? { error: `You have no trip ${reference}.` };
  }
  const current = trips.find((t) => ["in_transit", "delayed"].includes(t.status)) ?? trips.find((t) => ["planned", "assigned", "ready"].includes(t.status));
  return current ?? { error: "You have no active trip right now." };
}

const driverTrips: ReadTool = {
  kind: "read",
  def: { name: "my_trips", description: "The driver's own trips: reference, route, status, truck, cargo, expected arrival and instructions from the office.", input_schema: { type: "object", properties: {} } },
  async run(_i, s) {
    const { data } = await s.supabase.rpc("driver_trips");
    return { result: data ?? [] };
  },
};

const ACTIONS = { start: "Start trip", arrive: "Arrived at destination", deliver: "Delivered", delay: "Delayed", resume: "Moving again", location: "Location update", note: "Message to the office" } as const;
const ACTIONS_SW: Record<keyof typeof ACTIONS, string> = { start: "Anza safari", arrive: "Nimefika mwisho wa safari", deliver: "Nimekabidhi mzigo", delay: "Nimechelewa", resume: "Naendelea na safari", location: "Mahali nilipo", note: "Ujumbe kwa ofisi" };
const PROBLEM_SW: Record<string, string> = { breakdown: "gari limeharibika", tyre: "tairi", accident: "ajali", police: "polisi", border: "kuchelewa mpakani", weather: "hali ya hewa au barabara", fuel: "mafuta yameisha", medical: "afya", other: "mengine" };
const CATEGORY_SW: Record<string, string> = { fuel: "Mafuta", tolls: "Ushuru wa barabara", parking: "Maegesho", allowances: "Posho", loading: "Kupakia / kushusha", repairs: "Matengenezo", tyres: "Matairi", permits: "Kibali", other: "Mengine" };

const driverTripUpdate: WriteTool = {
  kind: "write",
  allowed: (s) => s.isDriver,
  def: {
    name: "trip_update",
    description:
      "Prepare an update on the driver's trip for them to confirm. action: start (leaving now), arrive (at the destination), deliver (cargo handed over), delay (held up), resume (moving again after a delay), location (passing or stopped at a place on the way, e.g. 'I've reached Morogoro'), note (any message for the office). Uses their current trip unless a reference is given.",
    input_schema: {
      type: "object",
      properties: {
        action: { type: "string", enum: Object.keys(ACTIONS) },
        location: { type: "string" },
        detail: { type: "string", description: "Short note in the driver's words" },
        odometer_km: { type: "number" },
        reference: { type: "string" },
      },
      required: ["action"],
    },
  },
  async prepare(input, s, lang) {
    const action = str(input.action) as keyof typeof ACTIONS | undefined;
    if (!action || !(action in ACTIONS)) return { error: "Unknown update." };
    const trip = await myTrip(s, str(input.reference));
    if ("error" in trip) return trip;
    return {
      summary: [`${(lang === "sw" ? ACTIONS_SW : ACTIONS)[action]}: ${trip.reference} ${trip.origin} → ${trip.destination}`, str(input.location), str(input.detail)].filter(Boolean).join(" · "),
      payload: { p_trip: trip.id, p_action: action, p_location: str(input.location, 200) ?? null, p_detail: str(input.detail) ?? null, p_odometer: num(input.odometer_km) ?? null },
    };
  },
  async execute(p, s, lang) {
    const { error } = await s.supabase.rpc("driver_trip_action", { ...p, p_photo: null, p_client_id: null });
    if (error) return { ok: false, message: error.message };
    refresh("/driver");
    return { ok: true, message: lang === "sw" ? "Imetumwa ofisini." : "Sent to the office." };
  },
};

const PROBLEMS = ["breakdown", "tyre", "accident", "police", "border", "weather", "fuel", "medical", "other"] as const;

const driverProblem: WriteTool = {
  kind: "write",
  allowed: (s) => s.isDriver,
  def: {
    name: "report_problem",
    description: "Prepare a problem report for the driver to confirm; the office is alerted. E.g. 'the truck needs a tyre replacement' → problem tyre. Accidents and medical problems are marked urgent.",
    input_schema: {
      type: "object",
      properties: { problem: { type: "string", enum: [...PROBLEMS] }, detail: { type: "string" }, location: { type: "string" } },
      required: ["problem"],
    },
  },
  async prepare(input, s, lang) {
    const problem = str(input.problem);
    if (!problem || !(PROBLEMS as readonly string[]).includes(problem)) return { error: "Unknown problem type." };
    const trip = await myTrip(s);
    const ref = "error" in trip ? null : trip;
    return {
      summary: [lang === "sw" ? `Ripoti tatizo: ${PROBLEM_SW[problem]}` : `Report problem: ${problem}`, str(input.location), str(input.detail), ref?.reference].filter(Boolean).join(" · "),
      payload: { p_trip: ref?.id ?? null, p_problem: problem, p_detail: str(input.detail) ?? null, p_location: str(input.location, 200) ?? null },
    };
  },
  async execute(p, s, lang) {
    const { error } = await s.supabase.rpc("driver_report_problem", { ...p, p_photo: null, p_client_id: null });
    if (error) return { ok: false, message: error.message };
    refresh("/driver");
    return { ok: true, message: lang === "sw" ? "Imeripotiwa. Ofisi imearifiwa." : "Reported. The office has been alerted." };
  },
};

const driverExpense: WriteTool = {
  kind: "write",
  allowed: (s) => s.isDriver,
  def: {
    name: "submit_expense",
    description: "Prepare a cost the driver paid (fuel, toll, parking…) for them to confirm. It goes to the office for approval. Amount is in the company currency.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: ["fuel", "tolls", "parking", "allowances", "loading", "repairs", "tyres", "permits", "other"] },
        amount: { type: "number" },
        litres: { type: "number" },
        odometer_km: { type: "number" },
        vendor: { type: "string", description: "Station or shop" },
        note: { type: "string" },
      },
      required: ["category", "amount"],
    },
  },
  async prepare(input, s, lang) {
    const amount = num(input.amount);
    if (!amount || amount <= 0) return { error: "Ask how much was paid." };
    const category = str(input.category) ?? "other";
    const trip = await myTrip(s);
    const ref = "error" in trip ? null : trip;
    return {
      summary: [`${lang === "sw" ? (CATEGORY_SW[category] ?? category) : category} ${money(amount, s.company.currency)}`, num(input.litres) ? `${num(input.litres)} L` : null, str(input.vendor), ref?.reference].filter(Boolean).join(" · "),
      payload: { p_trip: ref?.id ?? null, p_category: category, p_amount: amount, p_litres: num(input.litres) ?? null, p_odometer: num(input.odometer_km) ?? null, p_vendor: str(input.vendor, 200) ?? null, p_note: str(input.note) ?? null },
    };
  },
  async execute(p, s, lang) {
    const { error } = await s.supabase.rpc("driver_submit_expense", { ...p, p_receipt: null, p_client_id: null });
    if (error) return { ok: false, message: error.message };
    refresh("/driver");
    return { ok: true, message: lang === "sw" ? "Imetumwa kwa idhini." : "Sent for approval." };
  },
};


/* ───────────────────────────── Setup by chat (managers) ───────────────────────────── */

const plateOf = (v: unknown) => str(v, 20)?.toUpperCase().replace(/\s+/g, " ");

const createTruck: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("fleet"),
  def: {
    name: "create_truck",
    description:
      "Prepare a new truck for the person to confirm. Use when they tell you about a truck they own or are setting up their fleet. Only the plate is required; add make, model, year, capacity, odometer and paper expiry dates if they say them. One call per truck.",
    input_schema: {
      type: "object",
      properties: {
        plate: { type: "string", description: "Number plate, e.g. T 123 ABC" },
        make: { type: "string" },
        model: { type: "string" },
        year: { type: "number" },
        capacity_tonnes: { type: "number" },
        odometer_km: { type: "number" },
        insurance_expiry: { type: "string", description: "YYYY-MM-DD" },
        road_licence_expiry: { type: "string", description: "YYYY-MM-DD" },
        inspection_expiry: { type: "string", description: "YYYY-MM-DD" },
      },
      required: ["plate"],
    },
  },
  async prepare(input, s) {
    const plate = plateOf(input.plate);
    if (!plate) return { error: "The number plate is missing. Ask for it." };
    const existing = await trucks(s);
    if (existing.some((t) => norm(t.plate_number) === norm(plate))) return { error: `${plate} is already in the fleet.` };
    const year = num(input.year);
    const payload = {
      plate_number: plate,
      make: str(input.make, 60) ?? null,
      model: str(input.model, 60) ?? null,
      year: year && year > 1950 && year < 2100 ? Math.round(year) : null,
      capacity_tonnes: num(input.capacity_tonnes) ?? null,
      odometer_km: num(input.odometer_km) ?? null,
      insurance_expiry: date(input.insurance_expiry) ?? null,
      road_licence_expiry: date(input.road_licence_expiry) ?? null,
      inspection_expiry: date(input.inspection_expiry) ?? null,
      status: "active",
    };
    const what = [payload.make, payload.model, payload.year].filter(Boolean).join(" ");
    return { summary: [`Add truck ${plate}`, what || null, payload.capacity_tonnes ? `${payload.capacity_tonnes} t` : null].filter(Boolean).join(" · "), payload };
  },
  async execute(p, s) {
    const { error } = await s.supabase.from("trucks").insert(p);
    if (error) return { ok: false, message: error.code === "23505" ? `${p.plate_number} is already in the fleet.` : error.message };
    refresh("/trucks", "/dashboard", "/dispatch");
    return { ok: true, message: `Added truck ${p.plate_number}.` };
  },
};

const createDriver: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("fleet"),
  def: {
    name: "create_driver",
    description:
      "Prepare a new driver for the person to confirm. Only the full name is required; add phone, licence number, licence expiry and email if given (with an email the driver can later sign in to the driver app). One call per driver.",
    input_schema: {
      type: "object",
      properties: {
        full_name: { type: "string" },
        phone: { type: "string" },
        license_number: { type: "string" },
        license_expiry: { type: "string", description: "YYYY-MM-DD" },
        email: { type: "string" },
      },
      required: ["full_name"],
    },
  },
  async prepare(input, s) {
    const name = str(input.full_name, 120);
    if (!name) return { error: "The driver's name is missing. Ask for it." };
    const { data } = await s.supabase.from("drivers").select("full_name").is("archived_at", null).ilike("full_name", name.replace(/[%_]/g, ""));
    if (data?.length) return { error: `A driver called ${data[0].full_name} already exists.` };
    const email = str(input.email, 200);
    const payload = {
      full_name: name,
      phone: str(input.phone, 40) ?? null,
      license_number: str(input.license_number, 60) ?? null,
      license_expiry: date(input.license_expiry) ?? null,
      email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email.toLowerCase() : null,
      status: "active",
    };
    return { summary: [`Add driver ${name}`, payload.phone, payload.license_number ? `licence ${payload.license_number}` : null].filter(Boolean).join(" · "), payload };
  },
  async execute(p, s) {
    const { error } = await s.supabase.from("drivers").insert(p);
    if (error) return { ok: false, message: error.message };
    refresh("/drivers", "/dashboard", "/dispatch");
    return { ok: true, message: `Added driver ${p.full_name}.` };
  },
};

const createCustomer: WriteTool = {
  kind: "write",
  allowed: (s) => s.can("customers"),
  def: {
    name: "create_customer",
    description: "Prepare a new customer (a company they carry cargo for) for the person to confirm. Only the name is required.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        contact_person: { type: "string" },
        phone: { type: "string" },
        email: { type: "string" },
        tin: { type: "string", description: "Tax number" },
        payment_terms_days: { type: "number", description: "Days to pay an invoice; default 30" },
      },
      required: ["name"],
    },
  },
  async prepare(input, s) {
    const name = str(input.name, 160);
    if (!name) return { error: "The customer's name is missing. Ask for it." };
    const { data } = await s.supabase.from("customers").select("name").is("archived_at", null).ilike("name", name.replace(/[%_]/g, ""));
    if (data?.length) return { error: `${data[0].name} is already a customer.` };
    const terms = num(input.payment_terms_days);
    const payload = {
      name,
      contact_person: str(input.contact_person, 120) ?? null,
      phone: str(input.phone, 40) ?? null,
      email: str(input.email, 200) ?? null,
      tin: str(input.tin, 40) ?? null,
      payment_terms_days: terms !== undefined && terms >= 0 && terms <= 365 ? Math.round(terms) : 30,
    };
    return { summary: [`Add customer ${name}`, payload.contact_person, `pays in ${payload.payment_terms_days} days`].filter(Boolean).join(" · "), payload };
  },
  async execute(p, s) {
    const { error } = await s.supabase.from("customers").insert(p);
    if (error) return { ok: false, message: error.message };
    refresh("/customers", "/dashboard");
    return { ok: true, message: `Added customer ${p.name}.` };
  },
};

const setupStatus: ReadTool = {
  kind: "read",
  def: {
    name: "setup_status",
    description: "How far the company is set up: number of trucks, drivers, customers and trips, plus the company name and currency. Use at the start of a setup conversation or when someone new asks how to begin.",
    input_schema: { type: "object", properties: {} },
  },
  async run(_input, s) {
    const count = async (table: string) => (await s.supabase.from(table).select("id", { count: "exact", head: true })).count ?? 0;
    const [t, d, c, tr] = await Promise.all([count("trucks"), count("drivers"), count("customers"), count("trips")]);
    return { result: { company: s.company.name, currency: s.company.currency, trucks: t, drivers: d, customers: c, trips: tr } };
  },
};

/* ───────────────────────────── Who gets which tools ───────────────────────────── */

const MANAGER_TOOLS: Tool[] = [businessSummary, briefing, listTrucks, listDrivers, findTrips, unpaidInvoices, driverPerformance, fuelIntelligence, moneyReport, pendingApprovals, industryNews, exchangeRates, openPage, setupStatus, logExpense, createTrip, createTruck, createDriver, createCustomer, updateTripStatus, assignTrip, reviewDriverExpense];
const DRIVER_TOOLS: Tool[] = [driverTrips, driverTripUpdate, driverProblem, driverExpense];

export function toolsFor(s: Session): Tool[] {
  if (s.isDriver) return DRIVER_TOOLS;
  // Hide changes the role can't make, so the AI never offers them.
  return MANAGER_TOOLS.filter((t) => t.kind === "read" || t.allowed(s));
}

export function findTool(name: string): Tool | undefined {
  return [...MANAGER_TOOLS, ...DRIVER_TOOLS].find((t) => t.def.name === name);
}
