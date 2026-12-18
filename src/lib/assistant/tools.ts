import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { PERIOD_LABELS, resolvePeriod, todayIn } from "@/lib/period";
import { loadOverview } from "@/lib/queries/overview";
import type { getSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, TRIP_STATUSES, TRIP_STATUS_LABELS } from "@/lib/types";

/**
 * The assistant's tools. Each one runs with the signed-in user's own Supabase
 * client, so Row Level Security keeps it inside their company, and each write
 * checks the user's role first, exactly like the forms do. The AI can never do
 * anything the person couldn't do by hand.
 */

type Session = Awaited<ReturnType<typeof getSession>>;
export type ToolOutcome = { result: unknown; navigate?: string; changed?: boolean };

const PAGES = {
  overview: "/dashboard",
  trucks: "/trucks",
  trips: "/trips",
  drivers: "/drivers",
  customers: "/customers",
  expenses: "/expenses",
  invoices: "/invoices",
  maintenance: "/maintenance",
  settings: "/settings",
} as const;

const PERIOD_KEYS = ["today", "week", "month", "last_month", "quarter", "year"] as const;

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_business_summary",
    description:
      "Revenue, expenses, operating profit, margin, fuel spend, trip counts, fleet status, profit per truck, most profitable routes, expense breakdown and unpaid invoices for a period. Use for any question about money, profit, performance, which truck or route made or lost money.",
    input_schema: {
      type: "object",
      properties: {
        period: { type: "string", enum: [...PERIOD_KEYS, "custom"], description: "Reporting period. Default month (this month)." },
        from: { type: "string", description: "YYYY-MM-DD, only with period=custom" },
        to: { type: "string", description: "YYYY-MM-DD, only with period=custom" },
        plate: { type: "string", description: "Optional: limit to one truck by plate number" },
      },
    },
  },
  {
    name: "list_trucks",
    description: "All trucks with plate number, make/model and status. Use to find a truck or check plate spelling.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_drivers",
    description: "All drivers with name, phone, status and licence expiry.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "find_trips",
    description: "Recent trips (newest first), optionally filtered by status or truck plate.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: [...TRIP_STATUSES] },
        plate: { type: "string" },
        limit: { type: "number", description: "Max trips, default 10, max 50" },
      },
    },
  },
  {
    name: "log_expense",
    description:
      "Record fuel or any other expense. Amount is in the company currency. For fuel include litres if said. Link to a truck by plate and/or a trip by reference (HL-YYYY-NNNN) when mentioned.",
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
  {
    name: "create_trip",
    description: "Create a new trip. Only origin and destination are required.",
    input_schema: {
      type: "object",
      properties: {
        origin: { type: "string" },
        destination: { type: "string" },
        plate: { type: "string", description: "Truck plate number" },
        driver_name: { type: "string" },
        customer_name: { type: "string", description: "Existing customer is matched by name; a new one is created" },
        revenue: { type: "number", description: "Agreed price in company currency" },
        distance_km: { type: "number" },
        cargo: { type: "string" },
        cargo_weight_tonnes: { type: "number" },
        start_date: { type: "string", description: "YYYY-MM-DD; default today" },
        expected_arrival: { type: "string", description: "YYYY-MM-DD" },
        status: { type: "string", enum: [...TRIP_STATUSES], description: "Default planned (Scheduled)" },
      },
      required: ["origin", "destination"],
    },
  },
  {
    name: "update_trip_status",
    description: `Change a trip's status. Statuses: ${TRIP_STATUSES.map((s) => `${s} (${TRIP_STATUS_LABELS[s]})`).join(", ")}.`,
    input_schema: {
      type: "object",
      properties: { reference: { type: "string", description: "Trip reference, e.g. HL-2026-0012" }, status: { type: "string", enum: [...TRIP_STATUSES] } },
      required: ["reference", "status"],
    },
  },
  {
    name: "open_page",
    description: "Take the user to a section of the app. Use when they ask to go to, open or show a page.",
    input_schema: {
      type: "object",
      properties: {
        page: { type: "string", enum: Object.keys(PAGES) },
        filter: { type: "string", description: "Optional for trips: a status to filter by" },
        add: { type: "boolean", description: "Open the 'add new' form on that page" },
      },
      required: ["page"],
    },
  },
];

const norm = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();

async function trucks(s: Session) {
  const { data } = await s.supabase.from("trucks").select("id, plate_number, make, model, status").is("archived_at", null).order("plate_number");
  return data ?? [];
}

async function truckByPlate(s: Session, plate?: string) {
  if (!plate) return { id: null as string | null };
  const list = await trucks(s);
  const hit = list.find((t) => norm(t.plate_number) === norm(plate)) ?? list.find((t) => norm(t.plate_number).includes(norm(plate)));
  if (!hit) return { id: null, error: `No truck with plate "${plate}". Trucks: ${list.map((t) => t.plate_number).join(", ") || "none yet"}.` };
  return { id: hit.id as string, plate: hit.plate_number as string };
}

const noRole = { error: "The user's role doesn't allow this change. Tell them to ask an owner or admin." };
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const numOr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function runTool(name: string, input: Record<string, unknown>, s: Session): Promise<ToolOutcome> {
  const tz = s.company.time_zone ?? undefined;
  const today = todayIn(tz);

  switch (name) {
    case "get_business_summary": {
      const truck = await truckByPlate(s, str(input.plate));
      if ("error" in truck && truck.error) return { result: { error: truck.error } };
      const period = resolvePeriod({ period: str(input.period) ?? "month", from: str(input.from), to: str(input.to) }, today);
      const d = await loadOverview(s.supabase, period, today, truck.id, s.company.currency);
      const o = d.overview;
      return {
        result: {
          currency: s.company.currency,
          period: { label: PERIOD_LABELS[period.key], from: period.from, to: period.to, comparedWith: { from: period.prevFrom, to: period.prevTo } },
          truck: "plate" in truck ? truck.plate : "all trucks",
          thisPeriod: o.current,
          previousPeriod: o.previous,
          fleet: o.fleet,
          trips: o.tripCounts,
          onTimePct: o.onTime.pct,
          utilisationPct: o.utilisation.pct,
          profitByTruck: o.truckProfit.slice(0, 15),
          routes: o.routes.slice(0, 8),
          expenseBreakdown: o.expenseBreakdown,
          unpaidInvoices: d.receivables,
          complianceReminders: d.reminders,
          hasAnyData: d.hasAnyData,
          source: "Recorded trips, expenses and invoices in Horrick Logistics. Revenue = booked trip prices for trips started in the period.",
        },
      };
    }

    case "list_trucks":
      return { result: await trucks(s) };

    case "list_drivers": {
      const { data } = await s.supabase.from("drivers").select("full_name, phone, status, license_expiry").is("archived_at", null).order("full_name");
      return { result: data ?? [] };
    }

    case "find_trips": {
      const truck = await truckByPlate(s, str(input.plate));
      if ("error" in truck && truck.error) return { result: { error: truck.error } };
      let q = s.supabase
        .from("trips")
        .select("reference, origin, destination, status, start_date, expected_arrival, end_date, revenue, client_name, truck:trucks(plate_number), driver:drivers(full_name)")
        .order("start_date", { ascending: false })
        .limit(Math.min(Math.max(Number(input.limit) || 10, 1), 50));
      if (str(input.status)) q = q.eq("status", str(input.status)!);
      if (truck.id) q = q.eq("truck_id", truck.id);
      const { data, error } = await q;
      return { result: error ? { error: error.message } : data };
    }

    case "log_expense": {
      if (!s.can("expenses")) return { result: noRole };
      const category = str(input.category) ?? "other";
      if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return { result: { error: "Unknown category" } };
      const amount = numOr(input.amount);
      if (amount === undefined || amount < 0) return { result: { error: "Amount missing. Ask the user how much was spent." } };
      const truck = await truckByPlate(s, str(input.plate));
      if ("error" in truck && truck.error) return { result: { error: truck.error } };
      let tripId: string | null = null;
      if (str(input.trip_reference)) {
        const { data } = await s.supabase.from("trips").select("id").ilike("reference", str(input.trip_reference)!).maybeSingle();
        if (!data) return { result: { error: `No trip with reference ${input.trip_reference}` } };
        tripId = data.id;
      }
      const date = str(input.date);
      const { error } = await s.supabase.from("expenses").insert({
        category,
        amount,
        litres: numOr(input.litres) ?? null,
        truck_id: truck.id,
        trip_id: tripId,
        vendor: str(input.vendor) ?? null,
        expense_date: date && ISO.test(date) ? date : today,
        notes: str(input.notes) ?? "Added by AI assistant",
      });
      if (error) return { result: { error: error.message } };
      revalidatePath("/expenses");
      revalidatePath("/dashboard");
      return { result: { saved: true, category, amount, currency: s.company.currency, plate: "plate" in truck ? truck.plate : null }, changed: true };
    }

    case "create_trip": {
      if (!s.can("trips")) return { result: noRole };
      const origin = str(input.origin);
      const destination = str(input.destination);
      if (!origin || !destination) return { result: { error: "Ask where the trip starts and ends." } };
      const truck = await truckByPlate(s, str(input.plate));
      if ("error" in truck && truck.error) return { result: { error: truck.error } };

      let driverId: string | null = null;
      if (str(input.driver_name)) {
        const { data } = await s.supabase.from("drivers").select("id, full_name").is("archived_at", null).ilike("full_name", `%${str(input.driver_name)}%`);
        if (!data?.length) return { result: { error: `No driver matching "${input.driver_name}".` } };
        if (data.length > 1) return { result: { error: `Several drivers match: ${data.map((d) => d.full_name).join(", ")}. Ask which one.` } };
        driverId = data[0].id;
      }

      let customerId: string | null = null;
      const customer = str(input.customer_name) ?? null;
      if (customer) {
        const { data: existing } = await s.supabase.from("customers").select("id").ilike("name", customer).maybeSingle();
        if (existing) customerId = existing.id;
        else {
          const { data: created, error } = await s.supabase.from("customers").insert({ name: customer }).select("id").single();
          if (error) return { result: { error: error.message } };
          customerId = created.id;
        }
      }

      const status = str(input.status) ?? "planned";
      if (!(TRIP_STATUSES as readonly string[]).includes(status)) return { result: { error: "Unknown status" } };
      const sd = str(input.start_date);
      const start = sd && ISO.test(sd) ? sd : today;
      const eta = str(input.expected_arrival) && ISO.test(str(input.expected_arrival)!) ? str(input.expected_arrival)! : null;
      const moving = status === "in_transit" || status === "delayed" || status === "delivered";

      const { data, error } = await s.supabase
        .from("trips")
        .insert({
          origin,
          destination,
          truck_id: truck.id,
          driver_id: driverId,
          customer_id: customerId,
          client_name: customer,
          cargo: str(input.cargo) ?? null,
          cargo_weight_tonnes: numOr(input.cargo_weight_tonnes) ?? null,
          distance_km: numOr(input.distance_km) ?? null,
          start_date: start,
          expected_arrival: eta,
          actual_departure: moving ? start : null,
          end_date: status === "delivered" ? (eta ?? start) : null,
          status,
          revenue: numOr(input.revenue) ?? 0,
          notes: "Added by AI assistant",
        })
        .select("reference")
        .single();
      if (error) return { result: { error: error.message } };
      revalidatePath("/trips");
      revalidatePath("/dashboard");
      return { result: { saved: true, reference: data.reference, origin, destination, status: TRIP_STATUS_LABELS[status as keyof typeof TRIP_STATUS_LABELS] }, changed: true };
    }

    case "update_trip_status": {
      if (!s.can("trips")) return { result: noRole };
      const status = str(input.status);
      if (!status || !(TRIP_STATUSES as readonly string[]).includes(status)) return { result: { error: "Unknown status" } };
      const { data: trip } = await s.supabase.from("trips").select("id, actual_departure, end_date").ilike("reference", str(input.reference) ?? "").maybeSingle();
      if (!trip) return { result: { error: `No trip with reference ${input.reference}. Use find_trips to look it up.` } };
      const patch: Record<string, unknown> = { status };
      if ((status === "in_transit" || status === "delayed" || status === "delivered") && !trip.actual_departure) patch.actual_departure = today;
      if (status === "delivered" && !trip.end_date) patch.end_date = today;
      if (status !== "delivered") patch.end_date = null;
      const { error } = await s.supabase.from("trips").update(patch).eq("id", trip.id);
      if (error) return { result: { error: error.message } };
      revalidatePath("/trips");
      revalidatePath("/dashboard");
      return { result: { saved: true, reference: input.reference, status: TRIP_STATUS_LABELS[status as keyof typeof TRIP_STATUS_LABELS] }, changed: true };
    }

    case "open_page": {
      const href = PAGES[str(input.page) as keyof typeof PAGES];
      if (!href) return { result: { error: "Unknown page" } };
      const params = new URLSearchParams();
      if (input.add) params.set("add", "1");
      if (href === "/trips" && str(input.filter)) params.set("status", str(input.filter)!);
      const url = params.size ? `${href}?${params}` : href;
      return { result: { opened: url }, navigate: url };
    }
  }
  return { result: { error: `Unknown tool ${name}` } };
}
