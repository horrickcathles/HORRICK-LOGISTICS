import { AlertTriangle, ArrowRight, CheckCircle2, Globe2, Info, Sparkles } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ListenButton } from "@/components/overview/listen-button";
import { briefingSummary } from "@/lib/assistant/briefing-ai";
import type { Briefing, BriefingItem } from "@/lib/briefing";
import { relativeTime, shortDate } from "@/lib/format";
import { getNews } from "@/lib/intel/news";

const ICON = { neg: AlertTriangle, warn: AlertTriangle, info: Info } as const;
const TONE = { neg: "text-neg", warn: "text-warn", info: "text-accent-fg" } as const;

function spoken(b: Briefing) {
  if (!b.actions.length) return "Nothing urgent today.";
  return `Today: ${b.actions.map((a, i) => `${i + 1}. ${a.text}.`).join(" ")}`;
}

/** "Your daily logistics briefing": ranked actions from real records, plus an optional AI summary of them. */
export function BriefingCard({ b, companyId, lang }: { b: Briefing; companyId: string; lang: string }) {
  const stats = [
    { label: "On the road", value: b.trips.inTransit },
    { label: "Leaving today", value: b.trips.departuresToday },
    { label: "Due today", value: b.trips.arrivalsDueToday },
    { label: "Late or delayed", value: b.trips.delayed, bad: b.trips.delayed > 0 },
    { label: "Costs to approve", value: b.pendingApprovals.count },
  ];
  return (
    <section className="mb-5 overflow-hidden rounded-xl border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-fg">Your daily briefing</h2>
          <p className="text-xs text-muted">{shortDate(b.today)} · built from your trips, drivers, documents and invoices</p>
        </div>
        <ListenButton text={spoken(b)} lang={lang} />
      </div>

      <Suspense fallback={null}>
        <AiSummary b={b} companyId={companyId} lang={lang} />
      </Suspense>

      <dl className="grid grid-cols-2 divide-line border-b border-line sm:grid-cols-5 sm:divide-x">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-3">
            <dt className="text-[11px] text-muted">{s.label}</dt>
            <dd className={`display num text-xl font-semibold ${s.bad ? "text-neg" : "text-fg"}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="px-5 py-4">
        {b.actions.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-fg-2">
            <CheckCircle2 size={16} className="text-pos" /> Nothing urgent today. Problems from drivers, unassigned trips, expiring papers and overdue invoices show up here.
          </p>
        ) : (
          <>
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Do these first</p>
            <ol className="space-y-1.5">
              {b.actions.map((a, i) => (
                <Item key={i} a={a} n={i + 1} />
              ))}
            </ol>
          </>
        )}
        {b.alerts.length > 0 && (
          <details className="group mt-3 mb-1">
            <summary className="cursor-pointer text-xs font-medium text-accent-fg select-none">Also worth a look ({b.alerts.length})</summary>
            <ul className="mt-2 space-y-1.5">
              {b.alerts.map((a, i) => (
                <Item key={i} a={a} />
              ))}
            </ul>
          </details>
        )}
      </div>

      <Suspense fallback={null}>
        <IndustryStrip />
      </Suspense>
    </section>
  );
}

/** Three recent, relevant headlines from Global Intelligence, with publisher and date. */
async function IndustryStrip() {
  let items;
  try {
    const feed = await getNews();
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const rank = { high: 0, medium: 1, low: 2 } as const;
    items = feed.items
      .filter((i) => i.publishedAt && i.publishedAt >= weekAgo && i.relevance !== "low")
      .sort((a, b) => rank[a.relevance] - rank[b.relevance] || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .slice(0, 3);
  } catch {
    return null;
  }
  if (!items.length) return null;
  return (
    <div className="border-t border-line px-5 py-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
          <Globe2 size={13} /> From the industry
        </p>
        <Link href="/intelligence" className="text-xs font-medium text-accent-fg">
          Global Intelligence →
        </Link>
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.id} className="text-sm">
            <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium text-fg hover:text-accent-fg">
              {i.title}
            </a>
            <span className="block text-xs text-muted">
              {i.publisher} · {i.publishedAt ? relativeTime(i.publishedAt) : ""} · {i.region}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Item({ a, n }: { a: BriefingItem; n?: number }) {
  const Icon = ICON[a.tone];
  return (
    <li>
      <Link href={a.href} className="group/i flex items-start gap-3 rounded-lg px-2 py-2 -mx-2 hover:bg-surface-2">
        {n ? (
          <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-fg">{n}</span>
        ) : (
          <Icon size={15} className={`mt-0.5 shrink-0 ${TONE[a.tone]}`} />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{a.text}</span>
          <span className="block text-xs text-muted">{a.why}</span>
        </span>
        <ArrowRight size={15} className="mt-0.5 shrink-0 text-muted opacity-0 transition-opacity group-hover/i:opacity-100" />
      </Link>
    </li>
  );
}

async function AiSummary({ b, companyId, lang }: { b: Briefing; companyId: string; lang: string }) {
  const text = await briefingSummary(companyId, lang, b);
  if (!text) return null;
  return (
    <div className="flex gap-3 border-b border-line bg-accent-soft/40 px-5 py-3.5">
      <Sparkles size={16} className="mt-0.5 shrink-0 text-accent-fg" />
      <div>
        <p className="text-sm leading-relaxed text-fg">{text}</p>
        <p className="mt-1 text-[11px] text-muted">Summary by Horrick AI, written only from the figures below.</p>
      </div>
    </div>
  );
}
