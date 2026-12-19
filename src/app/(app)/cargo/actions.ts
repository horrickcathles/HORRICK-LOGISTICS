"use server";

import { revalidatePath } from "next/cache";
import { PRODUCTS } from "@/lib/cargo";
import { done, num, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";

const back = (trip?: string | null) => (trip ? `/cargo?trip=${trip}` : "/cargo");

/** The office records litres loaded or delivered (one row per compartment). */
export async function addMeasurement(fd: FormData) {
  const trip = text(fd, "trip_id");
  const { supabase } = await requireWrite("trips", back(trip));
  const stage = text(fd, "stage");
  if (!trip) done("/cargo", { message: "Choose the trip." });
  if (stage !== "loaded" && stage !== "delivered") done(back(trip), { message: "Choose loaded or delivered." });
  const litres = num(fd, "litres");
  if (!litres || litres <= 0) done(back(trip), { message: "Enter the litres." });
  const product = text(fd, "product");
  const seals = text(fd, "seals_intact");
  const { error } = await supabase.from("cargo_measurements").insert({
    trip_id: trip,
    stage,
    product: product && (PRODUCTS as readonly string[]).includes(product) ? product : null,
    compartment: text(fd, "compartment"),
    litres,
    temperature_c: num(fd, "temperature_c"),
    litres_15c: num(fd, "litres_15c"),
    seals: text(fd, "seals"),
    seals_intact: seals === "yes" ? true : seals === "no" ? false : null,
    document_no: text(fd, "document_no"),
    source: "office",
  });
  revalidatePath("/cargo");
  done(back(trip), error, "Reading saved.");
}

/** A wrong reading is voided, not deleted, so the record stays. */
export async function voidMeasurement(fd: FormData) {
  const trip = text(fd, "trip_id");
  const { supabase } = await requireWrite("trips", back(trip));
  const { error } = await supabase.from("cargo_measurements").update({ voided_at: new Date().toISOString() }).eq("id", text(fd, "id"));
  revalidatePath("/cargo");
  done(back(trip), error, "Reading voided.");
}

/** Owners and admins set the transit-loss allowance and the shortage price. */
export async function saveCargoSettings(fd: FormData) {
  const { supabase, company } = await requireWrite("company", "/cargo");
  const pct = num(fd, "allowance_pct");
  if (pct == null || pct < 0 || pct >= 10) done("/cargo", { message: "The allowance must be between 0% and 10%." });
  const rate = num(fd, "shortage_rate");
  const { error } = await supabase
    .from("companies")
    .update({ cargo_loss_allowance: Math.round(pct * 100) / 10000, cargo_shortage_rate: rate && rate > 0 ? rate : null })
    .eq("id", company.id);
  revalidatePath("/cargo");
  done("/cargo", error, "Settings saved.");
}
