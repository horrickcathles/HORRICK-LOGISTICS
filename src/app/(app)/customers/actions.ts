"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";

const BACK = "/customers";

export async function addCustomer(fd: FormData) {
  const { supabase } = await requireWrite("customers", BACK);
  const name = text(fd, "name");
  if (!name) done(BACK, { message: "Enter the customer's name." });
  const { error } = await supabase.from("customers").insert({
    name,
    contact_person: text(fd, "contact_person"),
    phone: text(fd, "phone"),
    email: text(fd, "email"),
    tin: text(fd, "tin"),
    address: text(fd, "address"),
    payment_terms_days: num(fd, "payment_terms_days") ?? 30,
    notes: text(fd, "notes"),
  });
  revalidatePath(BACK);
  done(BACK, error?.code === "23505" ? { message: "A customer with that name already exists." } : error, "Customer added.");
}

export async function setCustomerArchived(fd: FormData) {
  const { supabase } = await requireWrite("customers", BACK);
  const archive = text(fd, "archive") === "1";
  const { error } = await supabase
    .from("customers")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, archive ? "Customer archived. Their trips and invoices are kept." : "Customer restored.");
}
