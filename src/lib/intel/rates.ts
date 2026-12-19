import "server-only";
import { unstable_cache } from "next/cache";

/**
 * Reference exchange rates from ExchangeRate-API's open access endpoint
 * (free, no key, updated once a day; attribution required). Fetched once
 * centrally and cached for 6 hours. These are reference rates, not bank rates.
 */
export type Rates = { ok: true; base: string; rates: Record<string, number>; updatedAt: string; nextUpdateAt: string | null; fetchedAt: string } | { ok: false; error: string; fetchedAt: string };

export const RATES_SOURCE = { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com", attribution: "Rates By Exchange Rate API" };

export const getRates = unstable_cache(
  async (): Promise<Rates> => {
    const fetchedAt = new Date().toISOString();
    try {
      const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(8000), cache: "no-store" });
      const j = (await res.json()) as { result?: string; base_code?: string; rates?: Record<string, number>; time_last_update_unix?: number; time_next_update_unix?: number; "error-type"?: string };
      if (j.result !== "success" || !j.rates || !j.time_last_update_unix) return { ok: false, error: j["error-type"] ?? `HTTP ${res.status}`, fetchedAt };
      return {
        ok: true,
        base: j.base_code ?? "USD",
        rates: j.rates,
        updatedAt: new Date(j.time_last_update_unix * 1000).toISOString(),
        nextUpdateAt: j.time_next_update_unix ? new Date(j.time_next_update_unix * 1000).toISOString() : null,
        fetchedAt,
      };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Failed", fetchedAt };
    }
  },
  ["intel-rates-v1"],
  { revalidate: 6 * 3600 },
);

/** How many units of `to` one unit of `from` buys, via the USD-based table. */
export function cross(rates: Record<string, number>, from: string, to: string): number | null {
  const a = rates[from];
  const b = rates[to];
  return a && b ? b / a : null;
}
