import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { anthropic, FAST_MODEL } from "@/lib/assistant/ai";
import type { Briefing } from "@/lib/briefing";
import { LANGS } from "@/lib/i18n";

/**
 * A short spoken-style summary of today's briefing, written by Horrick AI from
 * the briefing's facts only. Cached per company, day, language and facts for
 * six hours, so a page refresh never costs another AI call. Null without a key.
 */
export async function briefingSummary(companyId: string, lang: string, b: Briefing): Promise<string | null> {
  const client = anthropic();
  if (!client) return null;
  const facts = {
    date: b.today,
    currency: b.currency,
    thisMonthSoFar: { revenue: b.month.revenue, expenses: b.month.expenses, profit: b.month.profit, tripsStarted: b.month.tripsStarted },
    lastMonthInTotal: { revenue: b.lastMonth.revenue, profit: b.lastMonth.profit },
    fleet: b.fleet,
    today: b.trips,
    doFirst: b.actions.map((a) => `${a.text} (${a.why})`),
    alsoNoted: b.alerts.map((a) => `${a.text} (${a.why})`),
  };
  const json = JSON.stringify(facts);
  const key = createHash("sha1").update(json).digest("hex").slice(0, 16);
  const language = LANGS.find((l) => l.code === lang)?.name ?? "English";

  try {
    return await unstable_cache(
      async () => {
        const res = await client.messages.create({
          model: FAST_MODEL,
          max_tokens: 300,
          system: `You write the morning briefing for the owner of a trucking company. Use ONLY the facts given. Two or three short sentences in ${language}, plain words, sounding natural when read aloud. Lead with what most needs doing today, then one line on how the month is going (numbers exactly as given, with the currency). No greeting, no advice beyond the listed actions, no markdown. If nothing needs doing, say so.`,
          messages: [{ role: "user", content: json }],
        });
        return res.content
          .filter((c) => c.type === "text")
          .map((c) => (c as { text: string }).text)
          .join(" ")
          .trim() || null;
      },
      ["briefing-summary", companyId, b.today, lang, key],
      { revalidate: 6 * 3600 },
    )();
  } catch (e) {
    console.error("briefing summary failed", e);
    return null;
  }
}
