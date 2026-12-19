import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ExplainBox } from "@/components/intel/explain-box";
import { Badge } from "@/components/ui";
import { getLang } from "@/lib/i18n-server";
import { LESSONS } from "@/lib/intel/learn";

export const metadata: Metadata = { title: "Learn" };

const TONE = { Beginner: "pos", Intermediate: "accent", Advanced: "warn" } as const;

export default async function LearnPage() {
  const lang = await getLang();
  return (
    <div className="space-y-6">
      <ExplainBox lang={lang} suggestions={["Demurrage vs detention", "Bill of lading", "FOB vs CIF", "Axle-load limits", "Cost per km"]} />
      {(["Beginner", "Intermediate", "Advanced"] as const).map((level) => (
        <section key={level}>
          <h2 className="mb-3 text-sm font-semibold text-fg">{level}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {LESSONS.filter((l) => l.level === level).map((l) => (
              <Link key={l.slug} href={`/intelligence/learn/${l.slug}`} className="flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-accent/50">
                <p className="font-semibold text-fg">{l.title}</p>
                <p className="mt-1.5 flex-1 text-sm text-fg-2">{l.summary}</p>
                <p className="mt-3 flex items-center gap-2 text-xs text-muted">
                  <Badge tone={TONE[l.level]}>{l.level}</Badge>
                  <Clock size={12} /> {l.minutes} min
                </p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
