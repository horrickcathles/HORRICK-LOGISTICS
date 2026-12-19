/** Pure weather maths (no network), shared by the server module and tests. */

export type DayForecast = { date: string; tMax: number | null; tMin: number | null; rainMm: number; windMax: number | null; symbol: string | null };

export type MetStep = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; wind_speed?: number } };
    next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
    next_6_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
  };
};

/** Pure: MET hourly/6-hourly steps → daily figures and plain flags. Tested. */
export function summarise(steps: MetStep[], timeZoneOffsetHours = 3, days = 3): { days: DayForecast[]; flags: string[] } {
  const byDay = new Map<string, DayForecast & { counted: Set<number> }>();
  for (const s of steps) {
    const t = Date.parse(s.time);
    const local = new Date(t + timeZoneOffsetHours * 3600_000).toISOString().slice(0, 10);
    const d = byDay.get(local) ?? byDay.set(local, { date: local, tMax: null, tMin: null, rainMm: 0, windMax: null, symbol: null, counted: new Set() }).get(local)!;
    const temp = s.data.instant.details.air_temperature;
    if (typeof temp === "number") {
      d.tMax = d.tMax === null ? temp : Math.max(d.tMax, temp);
      d.tMin = d.tMin === null ? temp : Math.min(d.tMin, temp);
    }
    const wind = s.data.instant.details.wind_speed;
    if (typeof wind === "number") d.windMax = d.windMax === null ? wind : Math.max(d.windMax, wind);
    // Count rain once per hour: use the 1-hour amount where given, else the 6-hour block (without overlap).
    const hour = Math.floor(t / 3600_000);
    if (s.data.next_1_hours?.details?.precipitation_amount !== undefined) {
      if (!d.counted.has(hour)) {
        d.rainMm += s.data.next_1_hours.details.precipitation_amount ?? 0;
        d.counted.add(hour);
      }
    } else if (s.data.next_6_hours?.details?.precipitation_amount !== undefined) {
      if (![0, 1, 2, 3, 4, 5].some((k) => d.counted.has(hour + k))) {
        d.rainMm += s.data.next_6_hours.details.precipitation_amount ?? 0;
        for (let k = 0; k < 6; k++) d.counted.add(hour + k);
      }
    }
    const sym = s.data.next_1_hours?.summary?.symbol_code ?? s.data.next_6_hours?.summary?.symbol_code;
    if (sym && (!d.symbol || /thunder|heavyrain/.test(sym) || (/rain/.test(sym) && !/thunder|heavyrain/.test(d.symbol)))) d.symbol = sym;
  }
  const list = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, days).map((d) => ({ date: d.date, tMax: d.tMax, tMin: d.tMin, windMax: d.windMax, symbol: d.symbol, rainMm: Math.round(d.rainMm * 10) / 10 }));
  const flags: string[] = [];
  const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  for (const d of list) {
    if (d.rainMm >= 30) flags.push(`Heavy rain forecast ${day(d.date)} (${d.rainMm} mm)`);
    else if (d.symbol && /thunder/.test(d.symbol)) flags.push(`Thunderstorms forecast ${day(d.date)}`);
    if ((d.windMax ?? 0) >= 12) flags.push(`Strong wind forecast ${day(d.date)} (${Math.round(d.windMax!)} m/s)`);
  }
  return { days: list, flags };
}

