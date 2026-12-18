"use server";

import { revalidatePath } from "next/cache";
import { done, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";

const BACK = "/drivers";

export async function addDriver(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const name = text(fd, "full_name");
  if (!name) done(BACK, { message: "Enter the driver's name." });
  const { error } = await supabase.from("drivers").insert({
    full_name: name,
    phone: text(fd, "phone"),
    email: text(fd, "email"),
    license_number: text(fd, "license_number"),
    license_expiry: text(fd, "license_expiry"),
    status: text(fd, "status") ?? "active",
  });
  revalidatePath(BACK);
  done(BACK, error, "Driver added.");
}

export async function setDriverStatus(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const { error } = await supabase.from("drivers").update({ status: text(fd, "status") }).eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error);
}

export async function setDriverArchived(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const archive = text(fd, "archive") === "1";
  const { error } = await supabase
    .from("drivers")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, archive ? "Driver archived. Their trip history is kept." : "Driver restored.");
}
