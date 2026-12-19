import { CheckCircle2, ExternalLink, Sparkles, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewsList } from "@/components/intel/news-list";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { newsBrief } from "@/lib/intel/ai";
import { REGIONS, TOPICS, type Region, type Topic } from "@/lib/intel/classify";
import { getNews, type NewsItem } from "@/lib/intel/news";

export const metadata: Metadata = { title: "Global Intelligence" };

const RANK = { high: 0, medium: 1, low: 2 } as const;

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ region?: string; topic?: string }> }) {
  const { region, topic } = await searchParams;
  const [feed, lang] = await Promise.all([getNews(), getLang()]);
  const r = (REGIONS as readonly string[]).includes(region ?? "") ? (region as Region) : null;
  const t = (TOPICS as readonly string[]).includes(topic ?? "") ? (topic as Topic) : null;
  const items = feed.items.filter((i) => (!r || i.region === r) && (!t || i.topics.includes(t)));
  const forBrief = [...items].sort((a, b) => RANK[a.relevance] - RANK[b.relevance] || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  const href = (p: { region?: string | null; topic?: string | null }) => {
    const q = new URLSearchParams();
    const nr = p.region === undefined ? r : p.region;
    const nt = p.topic === undefined ? t : p.topic;
    if (nr) q.set("region", nr);
    if (nt) q.set("topic", nt);
    return q.size ? `/intelligence?${q}` : "/intelligence";
  };
  const failed = feed.sources.filter((s) => !s.ok);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-4">
        <div className="space-y-2">
          <Chips label="Region" items={[{ label: "All regions", href: href({ region: null }), active: !r }, ...REGIONS.map((x) => ({ label: x, href: href({ region: x }), active: r === x }))]} />
          <Chips label="Topic" items={[{ label: "All topics", href: href({ topic: null }), active: !t }, ...TOPICS.map((x) => ({ label: x, href: href({ topic: x }), active: t === x }))]} />
        </div>

        <Suspense fallback={null}>
          <AiBrief items={forBrief} lang={lang} />
        </Suspense>

        {items.length === 0 ? (
          <EmptyState title={feed.items.length === 0 ? "News sources couldn't be reached just now" : "Nothing for this filter in the last 30 days"}>
            {feed.items.length === 0 ? "The app tries again automatically every hour. Nothing is shown rather than old or made-up news." : "Try another region or topic."}
          </EmptyState>
        ) : (
          <>
            <p className="text-xs text-muted">
              {items.length} item{items.length === 1 ? "" : "s"} from the last 30 days, newest first. Headlines and summaries are the publishers&apos; own; tags are added by keyword rules.
            </p>
            <NewsList items={items.slice(0, 80)} />
          </>
        )}
      </div>

      <aside className="space-y-5">
        <Card>
          <CardHeader title="Sources" description={`Checked ${relativeTime(feed.fetchedAt)}; refreshed hourly for everyone at once.`} />
          <ul className="space-y-3 text-sm">
            {feed.sources.map((s) => (
              <li key={s.id} className="flex items-start gap-2">
                {s.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-pos" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-neg" />}
                <div className="min-w-0">
                  <a href={s.home} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-fg hover:text-accent-fg">
                    {s.name} <ExternalLink size={11} />
                  </a>
                  <p className="text-xs text-muted">{s.ok ? `${s.count} recent item${s.count === 1 ? "" : "s"}` : `Not reachable just now (${s.error})`}</p>
                  {s.note && <p className="text-xs text-muted">{s.note}</p>}
                </div>
              </li>
            ))}
          </ul>
          {failed.length > 0 && <p className="mt-3 text-xs text-muted">Unreachable sources are retried on the next refresh. Their old items are not kept.</p>}
        </Card>
        <Card>
          <CardHeader title="How relevance is set" />
          <p className="text-xs leading-relaxed text-muted">
            <strong className="text-fg-2">High</strong>: about Tanzania or East Africa and about roads, rail, ports, rules, fuel, or a disruption. <strong className="text-fg-2">Some</strong>: East Africa generally, Africa with an operational topic, or a disruption elsewhere. These are simple keyword rules, shown so you can judge them.
          </p>
        </Card>
      </aside>
    </div>
  );
}

function Chips({ label, items }: { label: string; items: { label: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex max-w-full gap-1.5 overflow-x-auto pb-1 text-xs whitespace-nowrap">
      {items.map((i) => (
        <Link
          key={i.href + i.label}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`rounded-full border px-3 py-1.5 transition-colors ${i.active ? "border-accent bg-accent-soft font-medium text-accent-fg" : "border-line bg-surface text-fg-2 hover:bg-surface-2"}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

async function AiBrief({ items, lang }: { items: NewsItem[]; lang: string }) {
  const points = await newsBrief(items, lang);
  if (!points?.length) return null;
  return (
    <section className="rounded-xl border border-accent/25 bg-accent-soft/40 p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
        <Sparkles size={15} className="text-accent-fg" /> What could matter for your business
      </h2>
      <ol className="space-y-3">
        {points.map((p, n) => (
          <li key={p.item.id} className="flex gap-3 text-sm">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-semibold text-accent-fg">{n + 1}</span>
            <div>
              <p className="text-fg">{p.what}</p>
              <p className="text-fg-2">{p.why}</p>
              <a href={p.item.url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent-fg">
                {p.item.publisher}
                {p.item.publishedAt ? `, ${p.item.publishedAt.slice(0, 10)}` : ""} ↗
              </a>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-muted">Horrick AI&apos;s reading of the headlines below. The first line only restates the article; the second is an interpretation. Open the article for the facts.</p>
    </section>
  );
}
