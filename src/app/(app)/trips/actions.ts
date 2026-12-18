"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { todayIn } from "@/lib/period";
import { createClient } from "@/lib/supabase/server";

export async function addTrip(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("trips").insert({
    origin: text(fd, "origin"),
    destination: text(fd, "destination"),
    truck_id: text(fd, "truck_id"),
    driver_id: text(fd, "driver_id"),
    client_name: text(fd, "client_name"),
    cargo: text(fd, "cargo"),
    distance_km: num(fd, "distance_km"),
    start_date: text(fd, "start_date") ?? undefined,
    status: text(fd, "status") ?? "planned",
    revenue: num(fd, "revenue") ?? 0,
    notes: text(fd, "notes"),
  });
  revalidatePath("/trips");
  done("/trips", error, "Trip added.");
}

export async function setTripStatus(fd: FormData) {
  const supabase = await createClient();
  const status = text(fd, "status");
  const patch: Record<string, unknown> = { status };
  if (status === "delivered") patch.end_date = todayIn();
  const { error } = await supabase.from("trips").update(patch).eq("id", text(fd, "id"));
  revalidatePath("/trips");
  revalidatePath("/dashboard");
  done("/trips", error);
}

export async function deleteTrip(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("trips").delete().eq("id", text(fd, "id"));
  revalidatePath("/trips");
  done("/trips", error, "Trip deleted.");
}
