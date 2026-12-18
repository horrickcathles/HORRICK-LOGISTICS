"use server";

import { revalidatePath } from "next/cache";
import { done, text } from "@/lib/form";
import { todayIn } from "@/lib/period";
import { requireWrite } from "@/lib/session";
import { TRIP_STATUSES } from "@/lib/types";

const BACK = "/dispatch";

export async function assignTrip(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const id = text(fd, "trip_id");
  const truck = text(fd, "truck_id");
  const driver = text(fd, "driver_id");
  const { data: trip } = await supabase.from("trips").select("reference, status").eq("id", id).single();
  if (!trip) done(BACK, { message: "That trip no longer exists." });
  const patch: Record<string, unknown> = { truck_id: truck, driver_id: driver };
  if (truck && driver && ["draft", "planned"].includes(trip.status)) patch.status = "assigned";
  if (fd.has("driver_instructions")) patch.driver_instructions = text(fd, "driver_instructions");
  const { error } = await supabase.from("trips").update(patch).eq("id", id);
  revalidatePath(BACK);
  revalidatePath("/trips");
  done(BACK, error, `${trip.reference} assigned.${driver ? " The driver sees it in the driver app." : ""}`);
}

export async function setDispatchStatus(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const id = text(fd, "id");
  const status = text(fd, "status");
  if (!status || !(TRIP_STATUSES as readonly string[]).includes(status)) done(BACK, { message: "Unknown status." });
  const { data: trip } = await supabase.from("trips").select("actual_departure, end_date").eq("id", id).single();
  const today = todayIn();
  const patch: Record<string, unknown> = { status };
  if (["in_transit", "delayed", "delivered"].includes(status) && !trip?.actual_departure) patch.actual_departure = today;
  if (status === "delivered" && !trip?.end_date) patch.end_date = today;
  if (status !== "delivered") patch.end_date = null;
  const { error } = await supabase.from("trips").update(patch).eq("id", id);
  revalidatePath(BACK);
  revalidatePath("/dashboard");
  done(BACK, error);
}

export async function resolveProblem(fd: FormData) {
  const { supabase } = await requireWrite("trips", BACK);
  const { error } = await supabase.rpc("resolve_trip_event", { p_id: text(fd, "id") });
  revalidatePath(BACK);
  revalidatePath("/dashboard");
  done(BACK, error, "Marked as dealt with.");
}
