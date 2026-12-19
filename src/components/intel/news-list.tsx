import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui";
import { relativeTime, shortDate } from "@/lib/format";
import type { NewsItem } from "@/lib/intel/news";

const REL = { high: { tone: "accent", text: "High relevance" }, medium: { tone: "neutral", text: "Some relevance" }, low: null } as const;

/** Headlines and summaries are the publishers' own; we only add tags. Links open the original article. */
export function NewsList({ items }: { items: NewsItem[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">
      {items.map((i) => {
        const rel = REL[i.relevance];
        return (
          <li key={i.id} className="px-5 py-4">
            <a href={i.url} target="_blank" rel="noopener noreferrer" className="group inline-flex items-start gap-1.5 text-[15px] leading-snug font-semibold text-fg hover:text-accent-fg">
              <span>{i.title}</span>
              <ExternalLink size={13} className="mt-1 shrink-0 text-muted group-hover:text-accent-fg" />
            </a>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span className="font-medium text-fg-2">{i.publisher}</span>
              <span aria-hidden>·</span>
              {i.publishedAt ? (
                <time dateTime={i.publishedAt} title={new Date(i.publishedAt).toUTCString()}>
                  {shortDate(i.publishedAt.slice(0, 10))} ({relativeTime(i.publishedAt)})
                </time>
              ) : (
                <span>Date not given</span>
              )}
              <span aria-hidden>·</span>
              <span>{i.region}</span>
              {rel && <Badge tone={rel.tone}>{rel.text}</Badge>}
            </p>
            {i.summary && <p className="mt-2 line-clamp-3 text-sm text-fg-2">{i.summary}</p>}
            {i.topics.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1.5">
                {i.topics.map((t) => (
                  <span key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-fg-2">
                    {t}
                  </span>
                ))}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
