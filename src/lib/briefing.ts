/**
 * The daily logistics briefing: what needs doing today, ranked.
 *
 * Pure function: facts in, ranked items out. Every item is built from a real
 * record and says why it is there, so the owner can check it. No guesses,
 * no forecasts. Tested in __tests__/briefing.test.ts.
 */

import { money } from "./format";
import type { MoneySummary } from "./metrics";
import { daysBetween } from "./period";

export type BriefingFacts = {
  today: string;
  currency: string;
  month: MoneySummary;
  lastMonth: MoneySummary;
  fleet: { total: number; onTrip: number; available: number; maintenance: number };
  trips: { inTransit: number; delayed: number; departuresToday: number; arrivalsDueToday: number };
  delayed: { reference: string | null; route: string; plate: string | null; expected: string | null; markedDelayed: boolean }[];
  problems: { id: string; driver: string | null; problem: string; severity: string; location: string | null; detail: string | null; at: string; reference: string | null }[];
  unassigned: { reference: string | null; route: string; start_date: string; missing: ("truck" | "driver")[] }[];
  overdueInvoices: { number: string | null; customer: string; balance: number; due_date: string }[];
  receivables: { outstanding: number; overdue: number; overdueCount: number; openCount: number };
  reminders: { label: string; detail: string; date: string | null; overdue: boolean }[];
  licences: { full_name: string; license_expiry: string }[];
  pendingApprovals: { count: number; total: number };
  /** Fuel warnings from the last 7 days (Fuel Intelligence). */
  fuel?: { count: number; high: number; extraCost: number; top: string | null };
  /** Permits, contracts and other dated documents (not the truck papers already in reminders). */
  documents?: { label: string; owner: string; date: string }[];
};

export type BriefingItem = { tone: "neg" | "warn" | "info"; text: string; why: string; href: string; priority: number };
export type Briefing = BriefingFacts & { actions: BriefingItem[]; alerts: BriefingItem[] };

const PROBLEM_WORDS: Record<string, string> = {
  breakdown: "a breakdown",
  tyre: "a tyre problem",
  accident: "an accident",
  police: "a police stop",
  border: "a border delay",
  weather: "weather or road trouble",
  fuel: "running out of fuel",
  medical: "a medical problem",
  other: "a problem",
};

function when(today: string, d: string) {
  const n = daysBetween(today, d) - 1; // daysBetween counts both days
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function buildBriefing(f: BriefingFacts): Briefing {
  const items: BriefingItem[] = [];
  const cur = f.currency;

  for (const p of f.problems) {
    const critical = p.severity === "critical";
    items.push({
      tone: critical ? "neg" : "warn",
      priority: critical ? 100 : 90,
      text: `${critical ? "Call" : "Check on"} ${p.driver ?? "the driver"}: ${PROBLEM_WORDS[p.problem] ?? "a problem"}${p.location ? ` at ${p.location}` : ""}`,
      why: [p.reference, p.detail, "reported by the driver, still open"].filter(Boolean).join(" · "),
      href: "/dispatch",
    });
  }

  for (const u of f.unassigned) {
    const w = when(f.today, u.start_date);
    const missing = u.missing.length === 2 ? "a truck and driver" : `a ${u.missing[0]}`;
    items.push({
      tone: w === "today" || u.start_date < f.today ? "neg" : "warn",
      priority: u.start_date <= f.today ? 88 : w === "tomorrow" ? 80 : 70,
      text: `Assign ${missing} to ${u.reference ?? "a trip"} (${u.route})`,
      why: u.start_date < f.today ? `It was due to leave ${shortish(u.start_date)}` : `Leaves ${w}`,
      href: "/dispatch",
    });
  }

  for (const d of f.delayed) {
    const late = d.expected && d.expected < f.today ? daysBetween(d.expected, f.today) - 1 : 0;
    items.push({
      tone: "warn",
      priority: 75,
      text: `Update the customer on ${d.reference ?? "a delayed trip"} (${d.route})`,
      why: late > 0 ? `${late} day${late === 1 ? "" : "s"} past expected arrival${d.plate ? ` · ${d.plate}` : ""}` : `Marked delayed${d.plate ? ` · ${d.plate}` : ""}`,
      href: "/dispatch",
    });
  }

  for (const r of f.reminders) {
    items.push({
      tone: r.overdue ? "neg" : "warn",
      priority: r.overdue ? 78 : 60,
      text: r.overdue ? `Renew or book: ${r.label}` : `${r.label} ${r.detail}${r.date ? ` ${when(f.today, r.date)}` : ""}`,
      why: r.date ? `${r.overdue ? "Since" : "Date"} ${shortish(r.date)}` : r.detail,
      href: "/trucks",
    });
  }

  for (const d of (f.documents ?? []).slice(0, 3)) {
    const expired = d.date < f.today;
    items.push({
      tone: expired ? "neg" : "warn",
      priority: expired ? 74 : 57,
      text: `${d.owner}: ${d.label} ${expired ? "has expired" : `expires ${when(f.today, d.date)}`}`,
      why: `${expired ? "Since" : "Date"} ${shortish(d.date)}`,
      href: "/documents",
    });
  }

  f.overdueInvoices.slice(0, 2).forEach((i, n) => {
    const days = daysBetween(i.due_date, f.today) - 1;
    items.push({
      tone: "warn",
      priority: 72 - n,
      text: `Chase ${i.number ?? "an invoice"} from ${i.customer}`,
      why: `${money(i.balance, cur)} overdue ${days} day${days === 1 ? "" : "s"}`,
      href: "/invoices?state=overdue",
    });
  });
  if (f.receivables.overdueCount > 2) {
    items.push({
      tone: "info",
      priority: 52,
      text: `${f.receivables.overdueCount} invoices are overdue in total`,
      why: `${money(f.receivables.overdue, cur)} overdue of ${money(f.receivables.outstanding, cur)} owed`,
      href: "/invoices?state=overdue",
    });
  }

  if (f.month.revenue > 0 && f.month.profit < 0) {
    items.push({
      tone: "neg",
      priority: 65,
      text: "Costs are above revenue this month",
      why: `Revenue ${money(f.month.revenue, cur)} · expenses ${money(f.month.expenses, cur)} so far`,
      href: "/dashboard",
    });
  }

  for (const d of f.licences) {
    const expired = d.license_expiry < f.today;
    items.push({
      tone: expired ? "neg" : "warn",
      priority: expired ? 76 : 58,
      text: `${d.full_name}'s driving licence ${expired ? "has expired" : `expires ${when(f.today, d.license_expiry)}`}`,
      why: `Licence date ${shortish(d.license_expiry)}`,
      href: "/drivers",
    });
  }

  if (f.pendingApprovals.count > 0) {
    items.push({
      tone: "info",
      priority: 55,
      text: `Approve ${f.pendingApprovals.count} driver cost${f.pendingApprovals.count === 1 ? "" : "s"}`,
      why: `${money(f.pendingApprovals.total, cur)} waiting; they count in your books once approved`,
      href: "/expenses#approvals",
    });
  }

  if (f.fuel && f.fuel.count > 0) {
    items.push({
      tone: f.fuel.high ? "neg" : "warn",
      priority: f.fuel.high ? 70 : 52,
      text: `Check ${f.fuel.count} fuel warning${f.fuel.count === 1 ? "" : "s"} from this week`,
      why: [f.fuel.top, f.fuel.extraCost > 0 ? `about ${money(f.fuel.extraCost, cur)} of possible extra fuel` : null].filter(Boolean).join(" · ") || "Fills that don't match the truck's usual figure",
      href: "/fuel?period=week",
    });
  }

  items.sort((a, b) => b.priority - a.priority);
  return { ...f, actions: items.slice(0, 3), alerts: items.slice(3, 11) };
}

function shortish(d: string) {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
