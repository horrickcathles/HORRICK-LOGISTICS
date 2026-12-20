import { NextResponse } from "next/server";
import { findTool, toolsFor } from "@/lib/assistant/tools";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

/**
 * Carries out (or cancels) changes Horrick AI prepared. Only the person who
 * asked can confirm, only within 30 minutes, and each change is re-checked
 * against their role at this moment. What runs is exactly what was logged.
 */
export async function POST(req: Request) {
  const s = await getSession();
  const body = (await req.json().catch(() => null)) as { ids?: string[]; decision?: "confirm" | "cancel"; lang?: string } | null;
  const ids = (body?.ids ?? []).filter((x) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 25);
  if (!ids.length) return NextResponse.json({ results: [] }, { status: 400 });

  const { data: rows } = await s.supabase.from("ai_actions").select("id, tool, input, summary, status, created_at, user_id").in("id", ids).eq("user_id", s.user.id);
  const allowed = toolsFor(s);
  const results: { id: string; ok: boolean; message: string }[] = [];
  let navigate: string | undefined;
  let changed = false;

  // New trucks, drivers and customers go first, so trips and costs in the same batch can use them.
  const FIRST = ["create_customer", "create_truck", "create_driver"];
  const rank = (id: string) => {
    const i = FIRST.indexOf(rows?.find((r) => r.id === id)?.tool ?? "");
    return i === -1 ? FIRST.length : i;
  };
  ids.sort((a, b) => rank(a) - rank(b));

  for (const id of ids) {
    const row = rows?.find((r) => r.id === id);
    if (!row) {
      results.push({ id, ok: false, message: "Not found." });
      continue;
    }
    if (row.status !== "proposed") {
      results.push({ id, ok: false, message: `Already ${row.status}.` });
      continue;
    }
    if (body?.decision === "cancel") {
      await s.supabase.from("ai_actions").update({ status: "cancelled", decided_at: new Date().toISOString() }).eq("id", id);
      results.push({ id, ok: true, message: body?.lang === "sw" ? "Imeghairiwa." : "Cancelled." });
      continue;
    }
    if (Date.now() - Date.parse(row.created_at) > 30 * 60_000) {
      await s.supabase.from("ai_actions").update({ status: "cancelled", decided_at: new Date().toISOString(), result: { reason: "expired" } }).eq("id", id);
      results.push({ id, ok: false, message: "This expired. Ask again." });
      continue;
    }
    const tool = findTool(row.tool);
    if (!tool || tool.kind !== "write" || !allowed.includes(tool) || !tool.allowed(s)) {
      await s.supabase.from("ai_actions").update({ status: "failed", decided_at: new Date().toISOString(), result: { error: "not allowed" } }).eq("id", id);
      results.push({ id, ok: false, message: "Your role can't make this change." });
      continue;
    }
    let out;
    try {
      out = await tool.execute(row.input as Record<string, unknown>, s, body?.lang);
    } catch (e) {
      out = { ok: false, message: e instanceof Error ? e.message : "Failed" };
    }
    await s.supabase
      .from("ai_actions")
      .update({ status: out.ok ? "done" : "failed", decided_at: new Date().toISOString(), result: { message: out.message } })
      .eq("id", id);
    if (out.ok) changed = true;
    if (out.navigate) navigate = out.navigate;
    results.push({ id, ok: out.ok, message: out.message });
  }

  return NextResponse.json({ results, changed, navigate });
}
