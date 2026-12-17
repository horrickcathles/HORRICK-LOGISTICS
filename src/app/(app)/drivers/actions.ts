"use server";

import { revalidatePath } from "next/cache";
import { done, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function addDriver(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("drivers").insert({
    full_name: text(fd, "full_name"),
    phone: text(fd, "phone"),
    license_number: text(fd, "license_number"),
    license_expiry: text(fd, "license_expiry"),
    status: text(fd, "status") ?? "active",
  });
  revalidatePath("/drivers");
  done("/drivers", error, "Driver added.");
}

export async function setDriverStatus(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("drivers").update({ status: text(fd, "status") }).eq("id", text(fd, "id"));
  revalidatePath("/drivers");
  done("/drivers", error);
}

export async function deleteDriver(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("drivers").delete().eq("id", text(fd, "id"));
  revalidatePath("/drivers");
  done("/drivers", error, "Driver deleted.");
}
