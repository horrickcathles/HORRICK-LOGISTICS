/**
 * Reporting periods. All dates are calendar dates (YYYY-MM-DD) in the company's
 * time zone, so "today" in Dar es Salaam is still today when the server runs in UTC.
 * Ranges are inclusive on both ends.
 */

export const PERIODS = ["today", "week", "month", "last_month", "quarter", "year", "custom"] as const;
export type PeriodKey = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<PeriodKey, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  last_month: "Last month",
  quarter: "This quarter",
  year: "This year",
  custom: "Custom",
};

export type Period = {
  key: PeriodKey;
  from: string;
  to: string;
  /** Same-length window immediately before, for comparisons. */
  prevFrom: string;
  prevTo: string;
  label: string;
  days: number;
};

export const DEFAULT_TIME_ZONE = "Africa/Dar_es_Salaam";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in a time zone, as YYYY-MM-DD. */
export function todayIn(timeZone = DEFAULT_TIME_ZONE, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function parse(d: string): Date {
  return new Date(`${d}T00:00:00Z`);
}
export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: string, n: number): string {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
}
/** Whole days from a to b, inclusive (a = b gives 1). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000) + 1;
}
export function monthStart(d: string): string {
  return d.slice(0, 7) + "-01";
}
export function monthEnd(d: string): string {
  const x = parse(monthStart(d));
  x.setUTCMonth(x.getUTCMonth() + 1);
  x.setUTCDate(0);
  return iso(x);
}
export function addMonths(d: string, n: number): string {
  const x = parse(monthStart(d));
  x.setUTCMonth(x.getUTCMonth() + n);
  return iso(x);
}

function fmt(d: string, withYear = true) {
  return parse(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" });
}

export function resolvePeriod(
  params: { period?: string; from?: string; to?: string },
  today: string = todayIn(),
): Period {
  let key: PeriodKey = (PERIODS as readonly string[]).includes(params.period ?? "") ? (params.period as PeriodKey) : "month";
  let from: string;
  let to: string;

  switch (key) {
    case "today":
      from = to = today;
      break;
    case "week": {
      const dow = (parse(today).getUTCDay() + 6) % 7; // Monday = 0
      from = addDays(today, -dow);
      to = addDays(from, 6);
      break;
    }
    case "last_month":
      from = addMonths(today, -1);
      to = monthEnd(from);
      break;
    case "quarter": {
      const m = Number(today.slice(5, 7));
      const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
      from = `${today.slice(0, 4)}-${String(qStartMonth).padStart(2, "0")}-01`;
      to = monthEnd(addMonths(from, 2));
      break;
    }
    case "year":
      from = `${today.slice(0, 4)}-01-01`;
      to = `${today.slice(0, 4)}-12-31`;
      break;
    case "custom":
      if (params.from && params.to && ISO.test(params.from) && ISO.test(params.to)) {
        [from, to] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
        break;
      }
      key = "month";
      from = monthStart(today);
      to = monthEnd(today);
      break;
    default:
      from = monthStart(today);
      to = monthEnd(today);
  }

  const days = daysBetween(from, to);
  // Whole calendar months compare with the previous whole month(s); everything else with the same number of days before.
  const wholeMonths = from === monthStart(from) && to === monthEnd(to);
  let prevFrom: string, prevTo: string;
  if (wholeMonths) {
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
    prevFrom = addMonths(from, -months);
    prevTo = addDays(from, -1);
  } else {
    prevTo = addDays(from, -1);
    prevFrom = addDays(prevTo, -(days - 1));
  }

  const label =
    key === "today"
      ? `Today, ${fmt(from)}`
      : key === "month" || key === "last_month"
        ? parse(from).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
        : key === "year"
          ? from.slice(0, 4)
          : `${fmt(from, from.slice(0, 4) !== to.slice(0, 4))} – ${fmt(to)}`;

  return { key, from, to, prevFrom, prevTo, label, days };
}
