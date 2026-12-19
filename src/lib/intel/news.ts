import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { classify, type Region, type Relevance, type Topic } from "./classify";
import { parseFeed, parseGdelt, type FeedItem } from "./rss";

/**
 * Horrick Global Intelligence: news.
 *
 * Fetched centrally (one fetch for all users, cached for an hour and refreshed
 * in the background), deduplicated, and kept with its publisher, link and
 * publication date. Nothing is written by us: headlines and summaries are the
 * publishers' own. Items older than 30 days are dropped, so old news is never
 * shown as new.
 */

export type NewsSource = { id: string; name: string; home: string; kind: "rss" | "gdelt"; url: string; region?: Region; note?: string };

export const SOURCES: NewsSource[] = [
  { id: "loadstar", name: "The Loadstar", home: "https://theloadstar.com", kind: "rss", url: "https://theloadstar.com/feed/" },
  { id: "splash", name: "Splash247", home: "https://splash247.com", kind: "rss", url: "https://splash247.com/feed/" },
  { id: "gcaptain", name: "gCaptain", home: "https://gcaptain.com", kind: "rss", url: "https://gcaptain.com/category/shipping/feed/" },
  { id: "scdive", name: "Supply Chain Dive", home: "https://www.supplychaindive.com", kind: "rss", url: "https://www.supplychaindive.com/feeds/news/" },
  {
    id: "gdelt-ea",
    name: "Tanzanian and East African news sites",
    home: "https://www.gdeltproject.org",
    kind: "gdelt",
    note: "Found through the GDELT Project's open news index; each item links to its original publisher.",
    url:
      "https://api.gdeltproject.org/api/v2/doc/doc?format=json&mode=artlist&sort=datedesc&maxrecords=75&timespan=7d&query=" +
      encodeURIComponent('(logistics OR freight OR trucking OR trucks OR cargo OR port OR railway OR corridor) (tanzania OR "dar es salaam" OR kenya OR uganda OR rwanda OR burundi OR mombasa OR "east africa") sourcelang:english'),
  },
];

export type NewsItem = {
  id: string;
  title: string;
  url: string;
  publisher: string;
  sourceId: string;
  publishedAt: string | null;
  summary: string;
  region: Region;
  topics: Topic[];
  relevance: Relevance;
};
export type SourceStatus = { id: string; name: string; home: string; ok: boolean; count: number; error: string | null; note?: string };
export type NewsFeed = { items: NewsItem[]; sources: SourceStatus[]; fetchedAt: string };

const UA = "HorrickLogistics/1.0 (logistics news reader)";
const MAX_AGE_DAYS = 30;

function publisherOf(item: FeedItem, src: NewsSource) {
  if (src.kind === "rss") return src.name;
  return (item.author ?? new URL(item.url).hostname).replace(/^www\./, "");
}

async function fetchSource(src: NewsSource): Promise<{ items: NewsItem[]; status: SourceStatus }> {
  try {
    const res = await fetch(src.url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, application/json;q=0.9, */*;q=0.5" }, signal: AbortSignal.timeout(9000), cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    let raw: FeedItem[];
    if (src.kind === "gdelt") {
      try {
        raw = parseGdelt(JSON.parse(body));
      } catch {
        throw new Error(body.slice(0, 120) || "Unreadable response");
      }
    } else raw = parseFeed(body);
    const cutoff = Date.now() - MAX_AGE_DAYS * 86_400_000;
    const items = raw
      .filter((i) => !i.published || Date.parse(i.published) >= cutoff)
      .map((i) => {
        const c = classify([i.title, i.summary, i.categories.join(" ")].join(" "), src.region);
        return {
          id: createHash("sha1").update(i.url).digest("hex").slice(0, 16),
          title: i.title,
          url: i.url,
          publisher: publisherOf(i, src),
          sourceId: src.id,
          publishedAt: i.published,
          summary: i.summary,
          ...c,
        };
      });
    return { items, status: { id: src.id, name: src.name, home: src.home, ok: true, count: items.length, error: null, note: src.note } };
  } catch (e) {
    return { items: [], status: { id: src.id, name: src.name, home: src.home, ok: false, count: 0, error: e instanceof Error ? e.message : "Failed", note: src.note } };
  }
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function fetchAllNews(): Promise<NewsFeed> {
  const results = await Promise.all(SOURCES.map(fetchSource));
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const it of results.flatMap((r) => r.items)) {
    const key = norm(it.title);
    if (seen.has(it.url) || seen.has(key)) continue;
    seen.add(it.url);
    seen.add(key);
    items.push(it);
  }
  items.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return { items: items.slice(0, 250), sources: results.map((r) => r.status), fetchedAt: new Date().toISOString() };
}

/** One shared copy for every user and company, refreshed at most hourly. */
export const getNews = unstable_cache(fetchAllNews, ["intel-news-v1"], { revalidate: 3600, tags: ["intel-news"] });

/** News that mentions any of the words (for company pages and Horrick AI). */
export function searchNews(items: NewsItem[], query: string, limit = 10): NewsItem[] {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((w) => w.length > 2);
  if (!terms.length) return items.slice(0, limit);
  return items
    .map((i) => {
      const text = `${i.title} ${i.summary}`.toLowerCase();
      return { i, score: terms.filter((t) => text.includes(t)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.i.publishedAt ?? "").localeCompare(a.i.publishedAt ?? ""))
    .slice(0, limit)
    .map((x) => x.i);
}

/** Companies' own GDELT lookups (only when someone opens a company page; cached 6 hours). */
export const companyNews = (slug: string, phrase: string) =>
  unstable_cache(
    async (): Promise<{ items: NewsItem[]; ok: boolean; fetchedAt: string }> => {
      const src: NewsSource = {
        id: `gdelt-${slug}`,
        name: "GDELT",
        home: "https://www.gdeltproject.org",
        kind: "gdelt",
        url:
          "https://api.gdeltproject.org/api/v2/doc/doc?format=json&mode=artlist&sort=datedesc&maxrecords=25&timespan=30d&query=" +
          encodeURIComponent(`${phrase} (logistics OR shipping OR port OR freight OR cargo OR terminal OR investment) sourcelang:english`),
      };
      const r = await fetchSource(src);
      return { items: r.items, ok: r.status.ok, fetchedAt: new Date().toISOString() };
    },
    ["intel-company-v1", slug],
    { revalidate: 6 * 3600 },
  )();
