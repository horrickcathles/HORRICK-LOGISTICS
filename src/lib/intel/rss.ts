/**
 * A small, dependency-free RSS 2.0 / Atom reader. Feeds are untrusted input:
 * everything is turned into plain text, links must be http(s), and nothing
 * from a feed is ever rendered as HTML. Tested in __tests__/intel.test.ts.
 */

export type FeedItem = { title: string; url: string; published: string | null; summary: string; categories: string[]; author: string | null };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML or XML fragment → clean single-line text. */
export function toText(s: string): string {
  const noCdata = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const noTags = decodeEntities(noCdata)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(noTags).replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : null;
}
function tags(block: string, name: string): string[] {
  return [...block.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "gi"))].map((m) => m[1]);
}

function safeUrl(u: string | null): string | null {
  if (!u) return null;
  const s = toText(u);
  try {
    const url = new URL(s);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function isoDate(s: string | null): string | null {
  if (!s) return null;
  const t = Date.parse(toText(s));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function shorten(s: string, max = 280): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,;:.–—-]+$/, "") + "…";
}

export function parseFeed(xml: string): FeedItem[] {
  const out: FeedItem[] = [];
  const rss = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  for (const b of rss) {
    const url = safeUrl(tag(b, "link")) ?? safeUrl(tag(b, "guid"));
    const title = toText(tag(b, "title") ?? "");
    if (!url || !title) continue;
    out.push({
      title,
      url,
      published: isoDate(tag(b, "pubDate") ?? tag(b, "dc:date")),
      summary: shorten(toText(tag(b, "description") ?? tag(b, "content:encoded") ?? "")),
      categories: tags(b, "category").map(toText).filter(Boolean).slice(0, 8),
      author: toText(tag(b, "dc:creator") ?? tag(b, "author") ?? "") || null,
    });
  }
  if (out.length) return out;

  for (const m of xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)) {
    const b = m[1];
    const href = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? b.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ?? null;
    const url = safeUrl(href);
    const title = toText(tag(b, "title") ?? "");
    if (!url || !title) continue;
    out.push({
      title,
      url,
      published: isoDate(tag(b, "published") ?? tag(b, "updated")),
      summary: shorten(toText(tag(b, "summary") ?? tag(b, "content") ?? "")),
      categories: [...b.matchAll(/<category[^>]*term=["']([^"']+)["']/gi)].map((c) => toText(c[1])).slice(0, 8),
      author: toText(tag(tag(b, "author") ?? "", "name") ?? "") || null,
    });
  }
  return out;
}

/** GDELT DOC 2.0 "artlist" JSON → items. seendate looks like 20261218T104500Z. */
export function parseGdelt(json: unknown): FeedItem[] {
  const arts = (json as { articles?: unknown[] } | null)?.articles;
  if (!Array.isArray(arts)) return [];
  const out: FeedItem[] = [];
  for (const a of arts as Record<string, unknown>[]) {
    const url = safeUrl(typeof a.url === "string" ? a.url : null);
    const title = toText(typeof a.title === "string" ? a.title : "");
    if (!url || !title) continue;
    const d = typeof a.seendate === "string" ? a.seendate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/) : null;
    out.push({
      title,
      url,
      published: d ? `${d[1]}-${d[2]}-${d[3]}T${d[4]}:${d[5]}:${d[6]}.000Z` : null,
      summary: "",
      categories: [],
      author: typeof a.domain === "string" ? a.domain : null,
    });
  }
  return out;
}
