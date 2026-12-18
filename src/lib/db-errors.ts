/**
 * True when a query failed because the database hasn't been updated yet
 * (a new table, column or function from a migration that hasn't been run).
 * Pages use it to show "database update needed" instead of crashing.
 */
export function needsMigration(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code ?? "")) return true;
  return /does not exist|could not find the (table|function)|schema cache/i.test(error.message ?? "");
}

export const MIGRATION_NOTE =
  "This part needs the latest database update. An owner can run supabase/migrations/003_phase3_drivers_dispatch_alerts.sql in Supabase → SQL Editor (it is safe to run while the app is live).";
