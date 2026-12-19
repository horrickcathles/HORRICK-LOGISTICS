import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { anthropic, FAST_MODEL } from "@/lib/assistant/ai";
import { LANGS } from "@/lib/i18n";
import type { NewsItem } from "./news";

const langName = (lang: string) => LANGS.find((l) => l.code === lang)?.name ?? "English";
const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 16);

export type BriefPoint = { item: NewsItem; what: string; why: string };

/**
 * Horrick AI's reading of the current headlines for an East African trucking
 * business: what happened (only from the headline and the publisher's summary)
 * and why it might matter (clearly an interpretation). One cached call per set
 * of headlines and language; null without a key.
 */
export async function newsBrief(items: NewsItem[], lang: string): Promise<BriefPoint[] | null> {
  const client = anthropic();
  if (!client || items.length === 0) return null;
  const list = items.slice(0, 25);
  const input = list.map((i, n) => ({ n, title: i.title, summary: i.summary, publisher: i.publisher, date: i.publishedAt?.slice(0, 10), region: i.region }));
  try {
    const raw = await unstable_cache(
      async () => {
        const res = await client.messages.create({
          model: FAST_MODEL,
          max_tokens: 900,
          system: `You brief the owner of a trucking company in Tanzania. From the numbered headlines, choose up to 4 that matter most for road freight in Tanzania and East Africa (prefer local and regional items, operational disruptions, rules, fuel, ports, corridors and opportunities). For each give "what": one sentence saying what happened using ONLY the headline and summary (add no facts, names or numbers), and "why": one sentence on how it could affect a trucking business (an interpretation, worded with "could" or "may"). Write in ${langName(lang)}. Reply with JSON only: [{"n":number,"what":string,"why":string}]`,
          messages: [{ role: "user", content: JSON.stringify(input) }],
        });
        return res.content
          .filter((c) => c.type === "text")
          .map((c) => (c as { text: string }).text)
          .join("");
      },
      ["intel-brief-v1", lang, hash(JSON.stringify(input))],
      { revalidate: 6 * 3600 },
    )();
    const json = JSON.parse(raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1)) as { n: number; what: string; why: string }[];
    return json
      .filter((p) => Number.isInteger(p.n) && list[p.n] && typeof p.what === "string" && typeof p.why === "string")
      .slice(0, 4)
      .map((p) => ({ item: list[p.n], what: p.what.slice(0, 300), why: p.why.slice(0, 300) }));
  } catch (e) {
    console.error("news brief failed", e);
    return null;
  }
}

/** "Explain this to me": a plain-language explanation, cached and shared (no company data is sent). */
export async function explainTopic(topic: string, level: string, lang: string): Promise<string | null> {
  const client = anthropic();
  if (!client) return null;
  const clean = topic.replace(/\s+/g, " ").trim().slice(0, 200);
  const lvl = ["Beginner", "Intermediate", "Advanced"].includes(level) ? level : "Beginner";
  return unstable_cache(
    async () => {
      const res = await client.messages.create({
        model: FAST_MODEL,
        max_tokens: 600,
        system: `You teach logistics to people running trucking businesses in Tanzania and East Africa. Explain the topic for a ${lvl.toLowerCase()} in ${langName(lang)}: plain words, short paragraphs or "- " bullet lines, at most 180 words, one concrete example (say it is an example). If rules, prices or procedures differ by country or change over time, say so and name who to confirm with (for example a clearing agent or the revenue authority). Never invent statistics, laws or prices. No markdown headings or bold.`,
        messages: [{ role: "user", content: clean }],
      });
      return (
        res.content
          .filter((c) => c.type === "text")
          .map((c) => (c as { text: string }).text)
          .join("\n")
          .trim() || null
      );
    },
    ["intel-explain-v1", lvl, lang, hash(clean.toLowerCase())],
    { revalidate: 30 * 86400 },
  )();
}
