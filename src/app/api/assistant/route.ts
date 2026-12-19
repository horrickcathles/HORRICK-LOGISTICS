import type Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, MODEL, NO_KEY_MESSAGE } from "@/lib/assistant/ai";
import { findTool, toolsFor, type Session } from "@/lib/assistant/tools";
import { needsMigration } from "@/lib/db-errors";
import { LANGS } from "@/lib/i18n";
import { todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

type Turn = { role: "user" | "assistant"; content: string };
type Proposal = { id: string; summary: string };

/**
 * Horrick AI. The person types or speaks; Claude picks app tools to read data
 * or to PREPARE changes. Prepared changes are logged in ai_actions and returned
 * as proposals; /api/assistant/confirm carries them out after the person taps
 * Confirm (or says "yes").
 */
export async function POST(req: Request) {
  const client = anthropic();
  if (!client) return NextResponse.json({ setup: true, reply: NO_KEY_MESSAGE }, { status: 503 });

  const s = await getSession();
  const body = (await req.json().catch(() => null)) as { messages?: Turn[]; lang?: string } | null;
  const history = (body?.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (history[0]?.role === "assistant") history.shift();
  if (!history.length || history[history.length - 1].role !== "user") return NextResponse.json({ reply: "Say or type what you need." }, { status: 400 });

  const lastUser = history[history.length - 1].content;
  const langName = LANGS.find((l) => l.code === body?.lang)?.name ?? "English";
  const tools = toolsFor(s);
  const system = systemPrompt(s, langName);

  const messages: Anthropic.MessageParam[] = history;
  const proposals: Proposal[] = [];
  let navigate: string | undefined;

  try {
    for (let step = 0; step < 8; step++) {
      const res = await client.messages.create({ model: MODEL, max_tokens: 1024, system, tools: tools.map((t) => t.def), messages });
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      const text = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();

      if (res.stop_reason !== "tool_use" || !calls.length) {
        return NextResponse.json({ reply: text || (proposals.length ? "Please confirm." : "Done."), navigate, proposals });
      }

      messages.push({ role: "assistant", content: res.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const c of calls) {
        results.push({ type: "tool_result", tool_use_id: c.id, content: JSON.stringify(await runCall(c, s, tools, lastUser, body?.lang, proposals, (u) => (navigate = u))) });
      }
      messages.push({ role: "user", content: results });
    }
    return NextResponse.json({ reply: "That took too many steps. Try asking in a simpler way.", navigate, proposals });
  } catch (e) {
    console.error("Horrick AI error", e);
    return NextResponse.json({ reply: "Horrick AI couldn't reach the AI service just now. Please try again.", navigate, proposals }, { status: 502 });
  }
}

async function runCall(c: Anthropic.ToolUseBlock, s: Session, allowed: ReturnType<typeof toolsFor>, request: string, lang: string | undefined, proposals: Proposal[], go: (u: string) => void) {
  const tool = findTool(c.name);
  if (!tool || !allowed.includes(tool)) return { error: "This person can't use that." };
  const input = (c.input ?? {}) as Record<string, unknown>;
  try {
    if (tool.kind === "read") {
      const out = await tool.run(input, s);
      if (out.navigate) go(out.navigate);
      return out.result;
    }
    const prepared = await tool.prepare(input, s, lang);
    if ("error" in prepared) return { error: prepared.error };
    const { data, error } = await s.supabase
      .from("ai_actions")
      .insert({ request: request.slice(0, 1000), tool: tool.def.name, input: prepared.payload, summary: prepared.summary })
      .select("id")
      .single();
    if (error) {
      return { error: needsMigration(error) ? "Saving changes with Horrick AI needs the latest database update. Tell the person an owner must run it; you can still answer questions." : error.message };
    }
    proposals.push({ id: data.id, summary: prepared.summary });
    return { status: "waiting_for_confirmation", summary: prepared.summary, note: "NOT saved yet. The person sees a Confirm button." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Tool failed" };
  }
}

function systemPrompt(s: Session, langName: string) {
  const today = todayIn(s.company.time_zone ?? undefined);
  const common = `Today is ${today}. Money is in ${s.company.currency}.
Rules:
- Reply in the person's language (interface: ${langName}). If they speak or write Kiswahili, reply in Kiswahili. Keep replies to one to three short sentences that sound natural read aloud. No markdown tables or headings.
- Tools that change data only PREPARE the change. After preparing, say in one short sentence what you prepared and ask them to confirm. Never say it is saved.
- If they ask for several changes, prepare each one.
- Ask one short question only when something essential is missing or a name doesn't match.
- Never invent numbers, names or records. Every figure comes from a tool; say which period it covers. If there's no data, say so.`;

  if (s.isDriver) {
    return `You are Horrick AI inside the Horrick Logistics driver app, helping ${s.fullName}, a truck driver for ${s.company.name}. Drivers often speak while on the road, in Kiswahili or English.
Turn what they say into updates for the office: trip_update (start, arrived at destination, delivered, delayed, moving again, location on the way, message), report_problem (breakdown, tyre, accident, police, border, weather, fuel, medical, other) and submit_expense (fuel and other costs they paid). One sentence can need two tools, e.g. "I've reached Morogoro, the truck needs a tyre" = trip_update location Morogoro + report_problem tyre.
For an accident or medical emergency, tell them to call emergency services first.
You cannot see prices, revenue or company finances. ${common}`;
  }
  return `You are Horrick AI inside Horrick Logistics, a fleet and trucking management app. You work for ${s.fullName} at ${s.company.name} (role: ${s.role ?? "unknown"}).
Help them run the business by reading their real data and preparing changes: log fuel and expenses, create trips, assign trucks and drivers, change trip status, approve driver costs, answer questions about money, trucks, drivers, routes and invoices, give today's briefing, and open pages.
For questions about the logistics industry, companies, ports, corridors or markets, use industry_news and exchange_rates, and say which publisher and date each point comes from; if the sources have nothing, say so instead of answering from memory. When you connect industry news to their business, say clearly that it is your interpretation.
Plates look like "T 123 ABC"; match loosely. Revenue is booked trip prices, not cash received. ${common}`;
}
