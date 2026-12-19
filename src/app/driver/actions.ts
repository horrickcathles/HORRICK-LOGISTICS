"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";

/**
 * The driver app's three ways to write. Each calls a database function that
 * checks the trip really belongs to this driver, so a driver can only ever
 * touch their own trips. `clientId` makes offline retries safe: the same
 * update sent twice is saved once.
 */

export type DriverResult = { ok: true; value: string | null } | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;
const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const id = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);

async function driver() {
  const s = await getSession();
  if (!s.isDriver) throw new Error("Only drivers can use this.");
  return s;
}

export type TripArgs = { tripId: string; action: string; detail?: string; location?: string; odometer?: number; photo?: string; clientId: string };
export async function sendTripAction(a: TripArgs): Promise<DriverResult> {
  const { supabase } = await driver();
  const { data, error } = await supabase.rpc("driver_trip_action", {
    p_trip: id(a.tripId),
    p_action: str(a.action, 20),
    p_detail: str(a.detail),
    p_location: str(a.location, 200),
    p_odometer: num(a.odometer),
    p_photo: str(a.photo, 300),
    p_client_id: id(a.clientId),
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/driver");
  return { ok: true, value: (data as string) ?? null };
}

export type ProblemArgs = { tripId?: string | null; problem: string; detail?: string; location?: string; photo?: string; clientId: string };
export async function sendProblem(a: ProblemArgs): Promise<DriverResult> {
  const { supabase } = await driver();
  const { data, error } = await supabase.rpc("driver_report_problem", {
    p_trip: id(a.tripId),
    p_problem: str(a.problem, 20),
    p_detail: str(a.detail),
    p_location: str(a.location, 200),
    p_photo: str(a.photo, 300),
    p_client_id: id(a.clientId),
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/driver");
  return { ok: true, value: (data as string) ?? null };
}

export type ExpenseArgs = {
  tripId?: string | null;
  category: string;
  amount: number;
  litres?: number;
  odometer?: number;
  vendor?: string;
  note?: string;
  receipt?: string;
  clientId: string;
};
export async function sendExpense(a: ExpenseArgs): Promise<DriverResult> {
  const { supabase } = await driver();
  const { data, error } = await supabase.rpc("driver_submit_expense", {
    p_trip: id(a.tripId),
    p_category: str(a.category, 20),
    p_amount: num(a.amount),
    p_litres: num(a.litres),
    p_odometer: num(a.odometer),
    p_vendor: str(a.vendor, 200),
    p_note: str(a.note),
    p_receipt: str(a.receipt, 300),
    p_client_id: id(a.clientId),
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/driver");
  return { ok: true, value: (data as string) ?? null };
}

export type CargoArgs = {
  tripId: string;
  stage: "loaded" | "delivered";
  litres: number;
  temperature?: number;
  litres15?: number;
  compartment?: string;
  seals?: string;
  sealsIntact?: boolean | null;
  document?: string;
  photo?: string;
  product?: string;
  clientId: string;
};
export async function sendCargo(a: CargoArgs): Promise<DriverResult> {
  const { supabase } = await driver();
  const temp = typeof a.temperature === "number" && Number.isFinite(a.temperature) ? a.temperature : null;
  const { data, error } = await supabase.rpc("driver_cargo_record", {
    p_trip: id(a.tripId),
    p_stage: a.stage === "delivered" ? "delivered" : "loaded",
    p_litres: num(a.litres),
    p_temperature: temp,
    p_litres_15c: num(a.litres15),
    p_compartment: str(a.compartment, 40),
    p_seals: str(a.seals, 200),
    p_seals_intact: typeof a.sealsIntact === "boolean" ? a.sealsIntact : null,
    p_document: str(a.document, 80),
    p_photo: str(a.photo, 300),
    p_product: str(a.product, 20),
    p_client_id: id(a.clientId),
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/driver");
  return { ok: true, value: (data as string) ?? null };
}
