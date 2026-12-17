"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function addTruck(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("trucks").insert({
    plate_number: text(fd, "plate_number")?.toUpperCase(),
    make: text(fd, "make"),
    model: text(fd, "model"),
    year: num(fd, "year"),
    capacity_tonnes: num(fd, "capacity_tonnes"),
    status: text(fd, "status") ?? "active",
    notes: text(fd, "notes"),
  });
  revalidatePath("/trucks");
  done("/trucks", error?.code === "23505" ? { message: "A truck with that plate number already exists." } : error, "Truck added.");
}

export async function setTruckStatus(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("trucks").update({ status: text(fd, "status") }).eq("id", text(fd, "id"));
  revalidatePath("/trucks");
  done("/trucks", error);
}

export async function deleteTruck(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("trucks").delete().eq("id", text(fd, "id"));
  revalidatePath("/trucks");
  done("/trucks", error, "Truck deleted.");
}
