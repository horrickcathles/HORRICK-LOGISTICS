"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { requireWrite } from "@/lib/session";
import { EXPENSE_CATEGORIES } from "@/lib/types";

export async function addExpense(fd: FormData) {
  const { supabase } = await requireWrite("expenses", "/expenses");
  const amount = num(fd, "amount");
  if (amount === null || amount < 0) done("/expenses", { message: "Enter the amount spent." });
  const category = text(fd, "category") ?? "other";
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) done("/expenses", { message: "Unknown expense type." });

  const { error } = await supabase.from("expenses").insert({
    category,
    vendor: text(fd, "vendor"),
    odometer_km: num(fd, "odometer_km"),
    amount,
    litres: num(fd, "litres"),
    truck_id: text(fd, "truck_id"),
    trip_id: text(fd, "trip_id"),
    expense_date: text(fd, "expense_date") ?? undefined,
    notes: text(fd, "notes"),
  });
  revalidatePath("/expenses");
  done("/expenses", error, "Expense saved.");
}

export async function deleteExpense(fd: FormData) {
  const { supabase } = await requireWrite("expenses", "/expenses");
  const { error } = await supabase.from("expenses").delete().eq("id", text(fd, "id"));
  revalidatePath("/expenses");
  done("/expenses", error, "Expense deleted.");
}

/** Approve (it becomes a real expense, counted once) or reject a cost a driver sent from the road. */
export async function reviewSubmission(fd: FormData) {
  const { supabase } = await requireWrite("expenses", "/expenses");
  const approve = text(fd, "decision") === "approve";
  const { error } = await supabase.rpc("review_expense_submission", { p_id: text(fd, "id"), p_approve: approve, p_note: text(fd, "note") });
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  done("/expenses", error, approve ? "Approved: it now counts in your expenses." : "Rejected. The driver sees it in their app.");
}
