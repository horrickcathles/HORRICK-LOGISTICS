"use server";

import { revalidatePath } from "next/cache";
import { done, text } from "@/lib/form";
import { redirect } from "next/navigation";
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

export async function setDriverEmail(fd: FormData) {
  const { supabase } = await requireWrite("fleet", BACK);
  const email = text(fd, "email")?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) done(BACK, { message: "Enter a valid email address." });
  const { error } = await supabase.from("drivers").update({ email }).eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Email saved.");
}

/** Creates (or keeps) an open invitation with the driver role, then shows the message to send them. */
export async function inviteDriver(fd: FormData) {
  const { supabase, user } = await requireWrite("team", BACK);
  const id = text(fd, "id");
  const { data: d } = await supabase.from("drivers").select("id, email").eq("id", id).single();
  if (!d?.email) done(BACK, { message: "Add the driver's email first: it is how their login finds their trips." });
  const { error } = await supabase.from("invitations").insert({ email: d.email.toLowerCase(), role: "driver", invited_by: user.id });
  if (error && error.code !== "23505") done(BACK, error);
  revalidatePath(BACK);
  redirect(`${BACK}?invited=${d.id}`);
}
