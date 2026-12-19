import { ArrowLeft, ExternalLink, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewsList } from "@/components/intel/news-list";
import { Card, EmptyState } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { companyBySlug, mentions } from "@/lib/intel/companies";
import { companyNews, getNews } from "@/lib/intel/news";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = companyBySlug((await params).slug);
  return { title: c?.name ?? "Company" };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = companyBySlug((await params).slug);
  if (!c) notFound();
  const [feed, own] = await Promise.all([getNews(), companyNews(c.slug, c.query)]);
  const seen = new Set<string>();
  const items = [...feed.items.filter((i) => mentions(c, `${i.title} ${i.summary}`)), ...own.items.filter((i) => mentions(c, i.title))]
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, 30);

  return (
    <div className="space-y-5">
      <Link href="/intelligence/leaders" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
        <ArrowLeft size={15} /> All companies
      </Link>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display text-xl font-semibold text-fg">{c.name}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <MapPin size={14} /> Headquarters: {c.hq}
            </p>
          </div>
          {c.website && (
            <a href={c.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-2 text-sm text-fg hover:bg-surface-2">
              Official website <ExternalLink size={13} />
            </a>
          )}
        </div>
        <p className="mt-4 text-sm text-fg-2">{c.what}</p>
        <ul className="mt-3 grid gap-1.5 text-sm text-fg-2 sm:grid-cols-2">
          {c.activities.map((a) => (
            <li key={a} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              {a}
            </li>
          ))}
        </ul>
      </Card>

      <section>
        <h2 className="mb-1 text-sm font-semibold text-fg">Latest developments</h2>
        <p className="mb-3 text-xs text-muted">
          Articles from the last 30 days that name {c.name}, from our news sources and GDELT&apos;s open news index (checked {relativeTime(own.fetchedAt)}). Read the article for the details; Horrick Logistics does not edit or verify them.
        </p>
        {items.length ? <NewsList items={items} /> : <EmptyState title="No recent articles found">{own.ok ? "Nothing in the last 30 days mentions this company in our sources." : "The news index couldn't be reached just now; it is retried every few hours."}</EmptyState>}
      </section>
    </div>
  );
}
