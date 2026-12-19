import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { needsMigration } from "@/lib/db-errors";

export type AlertItem = {
  id: string;
  kind: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
  read: boolean;
};

export type Alerts = { items: AlertItem[]; unread: number; ready: boolean };

/** The latest alerts this person may see (Row Level Security picks them by role), with their own read state. */
export async function loadNotifications(supabase: SupabaseClient, userId: string, limit = 30): Promise<Alerts> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, severity, title, body, link, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { items: [], unread: 0, ready: !needsMigration(error) };
  const ids = (data ?? []).map((n) => n.id);
  const { data: reads } = ids.length
    ? await supabase.from("notification_reads").select("notification_id").eq("user_id", userId).in("notification_id", ids)
    : { data: [] as { notification_id: string }[] };
  const read = new Set((reads ?? []).map((r) => r.notification_id));
  const items = (data ?? []).map((n) => ({ ...n, read: read.has(n.id) })) as AlertItem[];
  return { items, unread: items.filter((i) => !i.read).length, ready: true };
}
