"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";

/** Mark alerts as read for the signed-in person only. */
export async function markAlertsRead(ids: string[]) {
  const { supabase, user } = await getSession();
  const clean = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200);
  if (!clean.length) return;
  await supabase.from("notification_reads").upsert(
    clean.map((notification_id) => ({ notification_id, user_id: user.id })),
    { onConflict: "notification_id,user_id", ignoreDuplicates: true },
  );
  revalidatePath("/", "layout");
}
