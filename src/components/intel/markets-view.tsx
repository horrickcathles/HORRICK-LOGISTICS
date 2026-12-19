import { ExternalLink, PlugZap } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { cross, RATES_SOURCE, type Rates } from "@/lib/intel/rates";

const CURRENCIES = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["CNY", "Chinese yuan"],
  ["AED", "UAE dirham"],
  ["INR", "Indian rupee"],
  ["ZAR", "South African rand"],
  ["TZS", "Tanzanian shilling"],
  ["KES", "Kenyan shilling"],
  ["UGX", "Ugandan shilling"],
  ["RWF", "Rwandan franc"],
  ["BIF", "Burundian franc"],
  ["ZMW", "Zambian kwacha"],
  ["MWK", "Malawian kwacha"],
  ["CDF", "Congolese franc"],
] as const;

const fmt = (n: number) => new Intl.NumberFormat("en-US", n >= 100 ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 4 }).format(n);

/** Exchange rates with source and time, and honest "not connected yet" cards. */
export function MarketsView({ rates, currency }: { rates: Rates; currency: string }) {
  const base = rates.ok && rates.rates[currency] ? currency : "TZS";

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_340px]">
      <Card padded={false}>
        <div className="px-5 pt-5">
          <CardHeader
            title={`Exchange rates in ${base}`}
            description={rates.ok ? `Reference rates published ${relativeTime(rates.updatedAt)} (${new Date(rates.updatedAt).toUTCString().slice(5, 22)} UTC). Updated once a day. Not bank or bureau rates.` : undefined}
          />
        </div>
        {!rates.ok ? (
          <div className="px-5 pb-5">
            <EmptyState title="Rates couldn't be reached just now">The source is retried every few hours. No rate is shown rather than an old one.</EmptyState>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="border-y border-line bg-surface-2/60 text-[11px] tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-5 py-2.5 text-left font-medium">Currency</th>
                    <th className="px-5 py-2.5 text-right font-medium">1 unit in {base}</th>
                    <th className="px-5 py-2.5 text-right font-medium">1 {base} buys</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {CURRENCIES.filter(([c]) => c !== base && rates.rates[c]).map(([c, name]) => {
                    const inBase = cross(rates.rates, c, base)!;
                    return (
                      <tr key={c}>
                        <td className="px-5 py-2.5">
                          <span className="font-semibold text-fg">{c}</span> <span className="text-muted">{name}</span>
                        </td>
                        <td className="num px-5 py-2.5 text-right text-fg">{fmt(inBase)}</td>
                        <td className="num px-5 py-2.5 text-right text-fg-2">
                          {fmt(1 / inBase)} {c}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-5 py-3 text-xs text-muted">
              <a href={RATES_SOURCE.url} target="_blank" rel="noopener noreferrer" className="text-accent-fg">
                {RATES_SOURCE.attribution}
              </a>
              . Cross rates are worked out from the published USD rates. For invoices in another currency, use the rate your bank actually gives you.
            </p>
          </>
        )}
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-fg">Not connected yet</h2>
        {[
          { title: "Fuel prices (Tanzania)", text: "EWURA publishes official monthly cap prices for petrol and diesel by region. There is no data feed to connect yet, so we link to the source rather than copy numbers that may be out of date.", link: "https://www.ewura.go.tz", linkText: "EWURA website" },
          { title: "Freight and shipping rate benchmarks", text: "Container and freight rate indices need a licensed data provider (for example Freightos, Drewry or Xeneta). Not shown until one is connected." },
          { title: "Port congestion", text: "Waiting times and berth data need a port or vessel-tracking data provider. Not shown until one is connected." },
          { title: "Commodity prices", text: "Copper, cement, fuel and other cargo prices need a market data subscription. Not shown until one is connected." },
        ].map((x) => (
          <div key={x.title} className="rounded-xl border border-dashed border-line-strong bg-surface p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-fg">
              <PlugZap size={15} className="text-muted" /> {x.title}
            </p>
            <p className="mt-1 text-xs text-muted">{x.text}</p>
            {x.link && (
              <a href={x.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent-fg">
                {x.linkText} <ExternalLink size={11} />
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
