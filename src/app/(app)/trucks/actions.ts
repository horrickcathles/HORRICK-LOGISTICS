"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";
import { OWNERSHIP, TRUCK_STATUSES } from "@/lib/types";

const BACK = "/trucks";

function profileFields(fd: FormData) {
  const ownership = text(fd, "ownership");
  return {
    make: text(fd, "make"),
    model: text(fd, "model"),
    year: num(fd, "year"),
    vehicle_type: text(fd, "vehicle_type"),
    capacity_tonnes: num(fd, "capacity_tonnes"),
    vin: text(fd, "vin")?.toUpperCase() ?? null,
    engine: text(fd, "engine"),
    ownership: ownership && (OWNERSHIP as readonly string[]).includes(ownership) ? ownership : null,
    acquisition_date: text(fd, "acquisition_date"),
    acquisition_cost: num(fd, "acquisition_cost"),
    odometer_km: num(fd, "odometer_km"),
    service_interval_km: num(fd, "service_interval_km"),
    insurance_expiry: text(fd, "insurance_expiry"),
    road_licence_expiry: text(fd, "road_licence_expiry"),
    inspection_expiry: text(fd, "inspection_expiry"),
    notes: text(fd, "notes"),
  };
}

export async function addTruck(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const plate = text(fd, "plate_number")?.toUpperCase();
  if (!plate) done(BACK, { message: "Enter the plate number." });
  const status = text(fd, "status") ?? "active";
  const { error } = await supabase.from("trucks").insert({
    plate_number: plate,
    status: (TRUCK_STATUSES as readonly string[]).includes(status) ? status : "active",
    ...profileFields(fd),
  });
  revalidatePath(BACK);
  done(BACK, error?.code === "23505" ? { message: "A truck with that plate number already exists." } : error, "Truck added.");
}

export async function updateTruck(fd: FormData) {
  const id = text(fd, "id");
  const back = `/trucks/${id}`;
  const { supabase } = await requireWrite("fleet", back);
  const plate = text(fd, "plate_number")?.toUpperCase();
  if (!plate) done(back, { message: "Enter the plate number." });
  const { error } = await supabase
    .from("trucks")
    .update({ plate_number: plate, ...profileFields(fd) })
    .eq("id", id);
  revalidatePath(back);
  revalidatePath(BACK);
  done(back, error?.code === "23505" ? { message: "Another truck already has that plate number." } : error, "Vehicle profile saved.");
}

export async function setTruckStatus(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const { error } = await supabase.from("trucks").update({ status: text(fd, "status") }).eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error);
}

export async function setTruckArchived(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const archive = text(fd, "archive") === "1";
  const { error } = await supabase
    .from("trucks")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, archive ? "Truck archived. Its trips, costs and history are kept." : "Truck restored to the fleet.");
}
