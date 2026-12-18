"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";

const BACK = "/maintenance";

export async function addMaintenance(fd: FormData) {
  const { supabase } = await requireWrite("maintenance", BACK);
  const truckId = text(fd, "truck_id");
  const description = text(fd, "description");
  if (!truckId || !description) done(BACK, { message: "Choose a truck and describe the work." });
  const odometer = num(fd, "odometer_km");

  const { error } = await supabase.from("maintenance_records").insert({
    truck_id: truckId,
    kind: text(fd, "kind") ?? "service",
    description,
    service_date: text(fd, "service_date") ?? undefined,
    odometer_km: odometer,
    workshop: text(fd, "workshop"),
    parts_cost: num(fd, "parts_cost") ?? 0,
    labour_cost: num(fd, "labour_cost") ?? 0,
    next_service_date: text(fd, "next_service_date"),
    next_service_km: num(fd, "next_service_km"),
  });
  if (!error && odometer) {
    // Keep the truck's odometer current (never move it backwards).
    const { data: t } = await supabase.from("trucks").select("odometer_km").eq("id", truckId).single();
    if (!t?.odometer_km || Number(t.odometer_km) < odometer) await supabase.from("trucks").update({ odometer_km: odometer }).eq("id", truckId);
  }
  revalidatePath(BACK);
  done(BACK, error, "Saved. Its cost was added to Fuel & Expenses automatically.");
}

export async function deleteMaintenance(fd: FormData) {
  const { supabase } = await requireWrite("maintenance", BACK);
  const { error } = await supabase.from("maintenance_records").delete().eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Record deleted, together with its expense.");
}
