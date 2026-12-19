import { Building2, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { COMPANIES, mentions } from "@/lib/intel/companies";
import { getNews } from "@/lib/intel/news";

export const metadata: Metadata = { title: "Industry leaders" };

export default async function LeadersPage() {
  const feed = await getNews();
  const count = (c: (typeof COMPANIES)[number]) => feed.items.filter((i) => mentions(c, `${i.title} ${i.summary}`)).length;
  return (
    <div className="space-y-6">
      <p className="max-w-prose text-sm text-muted">
        Who the big players are, where they are based and what they do, with their latest public news. Profiles hold only stable facts and the official website; developments come from dated articles by named publishers.
      </p>
      {(["Global", "Africa"] as const).map((g) => (
        <section key={g}>
          <h2 className="mb-3 text-sm font-semibold text-fg">{g === "Global" ? "Global leaders" : "African ports, rail and corridors"}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {COMPANIES.filter((c) => c.group === g).map((c) => {
              const n = count(c);
              return (
                <Link key={c.slug} href={`/intelligence/leaders/${c.slug}`} className="group flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-accent/50">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-fg">
                      <Building2 size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-fg">{c.name}</p>
                      <p className="text-xs text-muted">{c.hq}</p>
                    </div>
                    <ChevronRight size={16} className="mt-1 text-muted group-hover:text-accent-fg" />
                  </div>
                  <p className="mt-3 flex-1 text-sm text-fg-2">{c.what}</p>
                  <p className="mt-3 text-xs text-muted">{n ? `${n} mention${n === 1 ? "" : "s"} in this month&apos;s news` : "No mentions in this month&apos;s news feed"}</p>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
