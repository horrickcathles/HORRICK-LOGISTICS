import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { runTool, TOOLS } from "@/lib/assistant/tools";
import { LANGS } from "@/lib/i18n";
import { todayIn } from "@/lib/period";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

type Turn = { role: "user" | "assistant"; content: string };

/**
 * The AI assistant: the person types or speaks a request, Claude decides which
 * app actions to run (tools.ts), and we answer in their language. The API key
 * only lives on the server (Vercel env var ANTHROPIC_API_KEY).
 */
export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return NextResponse.json(
      { setup: true, reply: "The AI assistant isn't switched on yet: the owner needs to add an Anthropic API key (ANTHROPIC_API_KEY) in Vercel." },
      { status: 503 },
    );
  }

  const s = await getSession();
  const body = (await req.json().catch(() => null)) as { messages?: Turn[]; lang?: string } | null;
  const history = (body?.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!history.length || history[history.length - 1].role !== "user") return NextResponse.json({ reply: "Say or type what you need." }, { status: 400 });
  while (history[0]?.role === "assistant") history.shift();

  const langName = LANGS.find((l) => l.code === body?.lang)?.name ?? "English";
  const today = todayIn(s.company.time_zone ?? undefined);

  const system = `You are the assistant inside Horrick Logistics, a fleet and trucking management app. You work for ${s.fullName} at ${s.company.name} (role: ${s.role ?? "unknown"}). Today is ${today}. Money is in ${s.company.currency}.

Do things for the user by calling tools: log fuel and expenses, create trips, change trip status, look up trucks, drivers and trips, answer money and performance questions, and open pages.
Rules:
- Act straight away when the request is clear. Ask one short question only when something essential is missing (e.g. the amount) or a plate/driver doesn't match.
- Never invent numbers. Every figure comes from a tool; say which period it covers. If there's no data, say so.
- Plates are written like "T 123 ABC"; match loosely.
- Reply in the user's language (interface language: ${langName}; if they write or speak Swahili, answer in Swahili). Keep replies to one to three short sentences that sound natural read aloud. No markdown tables.
- After a change, confirm exactly what was saved (e.g. trip reference, amount, truck).`;

  const client = new Anthropic({ apiKey: key });
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const messages: Anthropic.MessageParam[] = history;
  let navigate: string | undefined;
  let changed = false;

  try {
    for (let step = 0; step < 8; step++) {
      const res = await client.messages.create({ model, max_tokens: 1024, system, tools: TOOLS, messages });
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      const text = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();

      if (res.stop_reason !== "tool_use" || !calls.length) {
        return NextResponse.json({ reply: text || "Done.", navigate, changed });
      }

      messages.push({ role: "assistant", content: res.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const c of calls) {
        let content: string;
        try {
          const out = await runTool(c.name, (c.input ?? {}) as Record<string, unknown>, s);
          if (out.navigate) navigate = out.navigate;
          if (out.changed) changed = true;
          content = JSON.stringify(out.result);
        } catch (e) {
          content = JSON.stringify({ error: e instanceof Error ? e.message : "Tool failed" });
        }
        results.push({ type: "tool_result", tool_use_id: c.id, content });
      }
      messages.push({ role: "user", content: results });
    }
    return NextResponse.json({ reply: "That took too many steps. Try asking in a simpler way.", navigate, changed });
  } catch (e) {
    console.error("assistant error", e);
    return NextResponse.json({ reply: "The assistant couldn't reach the AI service just now. Please try again.", navigate, changed }, { status: 502 });
  }
}
