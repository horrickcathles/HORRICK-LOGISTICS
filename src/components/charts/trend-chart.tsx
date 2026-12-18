"use client";

import { useEffect, useRef, useState } from "react";
import { compact, money, monthLabel } from "@/lib/format";

type Point = { month: string; revenue: number; expenses: number; profit: number };

const H = 236;
const PAD = { top: 12, right: 8, bottom: 26, left: 44 };

/** Rounded-top bar path: 4px radius at the data end, square at the baseline. */
function bar(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function TrendChart({ data, currency }: { data: Point[]; currency: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = niceMax(Math.max(...data.flatMap((d) => [d.revenue, d.expenses])));
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / data.length;
  const bw = Math.min(24, (band - 16) / 2);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const empty = data.every((d) => d.revenue === 0 && d.expenses === 0);

  const h = hover !== null ? data[hover] : null;
  const tipLeft = hover !== null ? Math.min(Math.max(PAD.left + band * hover + band / 2, 90), width - 90) : 0;

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center gap-4 text-xs text-fg-2">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-series-1" /> Revenue
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-series-2" /> Expenses
        </span>
      </div>
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" onMouseLeave={() => setHover(null)}>
        <svg width={width} height={H} role="img" aria-label="Revenue and expenses by month, last six months" className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                {t === 0 ? "0" : compact(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            return (
              <g key={d.month}>
                {hover === i && <rect x={PAD.left + band * i + 2} y={PAD.top} width={band - 4} height={plotH} rx={6} fill="var(--surface-2)" />}
                <path d={bar(cx - bw - 1, y(d.revenue), bw, PAD.top + plotH - y(d.revenue))} fill="var(--series-1)" />
                <path d={bar(cx + 1, y(d.expenses), bw, PAD.top + plotH - y(d.expenses))} fill="var(--series-2)" />
                <text x={cx} y={H - 8} textAnchor="middle" className={`text-[11px] ${hover === i ? "fill-fg" : "fill-muted"}`}>
                  {monthLabel(d.month)}
                </text>
                <rect
                  x={PAD.left + band * i}
                  y={0}
                  width={band}
                  height={H}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${monthLabel(d.month, true)}: revenue ${money(d.revenue, currency)}, expenses ${money(d.expenses, currency)}, profit ${money(d.profit, currency)}`}
                />
              </g>
            );
          })}
          <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" strokeWidth={1} />
        </svg>
        {empty && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center pb-6 text-sm text-muted">No revenue or expenses recorded in these months yet.</p>
        )}
        {h && (
          <div
            className="pointer-events-none absolute top-1 z-10 w-44 -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs shadow-pop"
            style={{ left: tipLeft }}
          >
            <p className="mb-1.5 font-semibold text-fg">{monthLabel(h.month, true)}</p>
            {[
              ["Revenue", h.revenue, "bg-series-1"],
              ["Expenses", h.expenses, "bg-series-2"],
            ].map(([l, v, c]) => (
              <p key={l as string} className="flex items-center justify-between gap-3 py-0.5 text-fg-2">
                <span className="flex items-center gap-1.5">
                  <span className={`size-2 rounded-sm ${c}`} />
                  {l}
                </span>
                <span className="text-fg tabular-nums">{compact(v as number)}</span>
              </p>
            ))}
            <p className="mt-1 flex justify-between border-t border-line pt-1.5 font-medium text-fg">
              <span>Profit</span>
              <span className={`tabular-nums ${h.profit < 0 ? "text-neg" : ""}`}>{compact(h.profit)}</span>
            </p>
          </div>
        )}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted hover:text-fg-2">View as table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-muted">
            <tr>
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Revenue</th>
              <th className="py-1 text-right font-medium">Expenses</th>
              <th className="py-1 text-right font-medium">Profit</th>
            </tr>
          </thead>
          <tbody className="text-fg-2">
            {data.map((d) => (
              <tr key={d.month} className="border-t border-line">
                <td className="py-1">{monthLabel(d.month, true)}</td>
                <td className="py-1 text-right">{money(d.revenue, currency)}</td>
                <td className="py-1 text-right">{money(d.expenses, currency)}</td>
                <td className={`py-1 text-right ${d.profit < 0 ? "text-neg" : ""}`}>{money(d.profit, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
