"use server";

import { revalidatePath } from "next/cache";
import { done, num, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function addExpense(fd: FormData) {
  const supabase = await createClient();
  const amount = num(fd, "amount");
  if (amount === null || amount < 0) done("/expenses", { message: "Enter the amount spent." });

  const { error } = await supabase.from("expenses").insert({
    category: text(fd, "category") ?? "other",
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
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", text(fd, "id"));
  revalidatePath("/expenses");
  done("/expenses", error, "Expense deleted.");
}
