"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { todayIn } from "@/lib/period";
import { requireWrite } from "@/lib/session";
import { TRIP_STATUSES } from "@/lib/types";

const BACK = "/trips";

export async function addTrip(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const origin = text(fd, "origin");
  const destination = text(fd, "destination");
  if (!origin || !destination) done(BACK, { message: "Enter where the trip starts and ends." });
  const status = text(fd, "status") ?? "planned";
  if (!(TRIP_STATUSES as readonly string[]).includes(status)) done(BACK, { message: "Unknown status." });
  const start = text(fd, "start_date") ?? todayIn();
  const eta = text(fd, "expected_arrival");
  if (eta && eta < start) done(BACK, { message: "Expected arrival can't be before the departure date." });

  // A new customer name typed in creates the customer record.
  let customerId = text(fd, "customer_id");
  const newCustomer = text(fd, "new_customer");
  if (!customerId && newCustomer) {
    const { data: existing } = await supabase.from("customers").select("id").ilike("name", newCustomer).maybeSingle();
    if (existing) customerId = existing.id;
    else {
      const { data: created, error } = await supabase.from("customers").insert({ name: newCustomer }).select("id").single();
      if (error) done(BACK, error);
      customerId = created!.id;
    }
  }
  let clientName: string | null = newCustomer;
  if (customerId && !clientName) {
    const { data: c } = await supabase.from("customers").select("name").eq("id", customerId).single();
    clientName = c?.name ?? null;
  }

  const { error } = await supabase.from("trips").insert({
    origin,
    destination,
    truck_id: text(fd, "truck_id"),
    driver_id: text(fd, "driver_id"),
    customer_id: customerId,
    client_name: clientName,
    cargo: text(fd, "cargo"),
    cargo_weight_tonnes: num(fd, "cargo_weight_tonnes"),
    distance_km: num(fd, "distance_km"),
    start_date: start,
    expected_arrival: eta,
    actual_departure: status === "in_transit" || status === "delayed" || status === "delivered" ? start : null,
    end_date: status === "delivered" ? (eta ?? start) : null,
    status,
    revenue: num(fd, "revenue") ?? 0,
    notes: text(fd, "notes"),
    ...(text(fd, "driver_instructions") ? { driver_instructions: text(fd, "driver_instructions") } : {}),
  });
  revalidatePath(BACK);
  done(BACK, error, "Trip added.");
}

export async function setTripStatus(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const id = text(fd, "id");
  const status = text(fd, "status");
  if (!status || !(TRIP_STATUSES as readonly string[]).includes(status)) done(BACK, { message: "Unknown status." });
  const { data: trip } = await supabase.from("trips").select("actual_departure, end_date").eq("id", id).single();
  const today = todayIn();
  const patch: Record<string, unknown> = { status };
  if ((status === "in_transit" || status === "delayed" || status === "delivered") && !trip?.actual_departure) patch.actual_departure = today;
  if (status === "delivered" && !trip?.end_date) patch.end_date = today;
  if (status !== "delivered") patch.end_date = null;
  const { error } = await supabase.from("trips").update(patch).eq("id", id);
  revalidatePath(BACK);
  revalidatePath("/dashboard");
  done(BACK, error);
}

export async function deleteTrip(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const { error } = await supabase.from("trips").delete().eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Trip deleted.");
}
