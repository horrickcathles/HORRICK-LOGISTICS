import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { needsMigration } from "@/lib/db-errors";

/** Whether migration 003 has been run (checked once per request). Pages hide its features until it has. */
export const hasPhase3 = cache(async (supabase: SupabaseClient) => {
  const { error } = await supabase.from("trip_events").select("id", { head: true, count: "exact" }).limit(1);
  return !needsMigration(error);
});
