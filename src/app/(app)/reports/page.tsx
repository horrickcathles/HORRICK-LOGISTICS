import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Download, FileSpreadsheet } from "lucide-react";
import { Card, FilterTabs, PageHeader } from "@/components/ui";
import { PERIOD_LABELS, PERIODS, resolvePeriod, todayIn } from "@/lib/period";
import { REPORTS } from "@/lib/reports";

export const metadata: Metadata = { title: "Reports" };

const GROUPS = ["Money", "Operations", "People"] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const params = await searchParams;
  const period = resolvePeriod(params, todayIn());
  const q = `period=${period.key}${period.key === "custom" ? `&from=${period.from}&to=${period.to}` : ""}`;

  return (
    <>
      <PageHeader
        eyebrow="Reports centre"
        title="Download your numbers"
        description="Every report as a spreadsheet (CSV) that opens in Excel or Google Sheets, for any period. To print or save a report as PDF, open its page and press Print."
      />

      <div className="-mt-2 mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <FilterTabs label="Reporting period" items={PERIODS.filter((p) => p !== "custom").map((p) => ({ href: `/reports?period=${p}`, label: PERIOD_LABELS[p], active: period.key === p }))} />
        <form action="/reports" className="flex flex-wrap items-center gap-2 text-[13px]">
          <input type="hidden" name="period" value="custom" />
          <CalendarDays size={14} className="text-muted" aria-hidden />
          <input type="date" name="from" defaultValue={period.from} aria-label="From" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
          <span className="text-muted">to</span>
          <input type="date" name="to" defaultValue={period.to} aria-label="To" className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg" />
          <button className="brand-gradient rounded-md px-3.5 py-1 font-medium text-white shadow-glow hover:brightness-110">Apply</button>
        </form>
      </div>

      <p className="mb-5 text-sm text-fg-2">
        Period: <span className="font-medium text-fg">{period.label}</span> ({period.from} to {period.to})
      </p>

      <div className="space-y-8">
        {GROUPS.map((g) => (
          <section key={g}>
            <h2 className="mb-3 text-xs font-semibold tracking-[0.18em] text-muted uppercase">{g}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {REPORTS.filter((r) => r.group === g).map((r) => (
                <Card key={r.key} className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-fg">
                      <FileSpreadsheet size={17} />
                    </span>
                    <div>
                      <h3 className="font-semibold text-fg">{r.title}</h3>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{r.what}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-1">
                    <a href={`${"href" in r ? r.href : `/reports/${r.key}`}?${q}`} className="brand-gradient inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-white shadow-glow hover:brightness-110">
                      <Download size={14} /> CSV
                    </a>
                    <Link href={`${r.page}${r.page === "/documents" || r.page === "/trips" || r.page === "/invoices" || r.page === "/expenses" ? "" : `?${q}`}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm text-fg hover:bg-surface-2">
                      <ArrowUpRight size={14} /> Open page
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
