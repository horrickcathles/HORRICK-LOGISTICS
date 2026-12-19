import "server-only";
import { samePlace } from "@/lib/dispatch";
import { summarise, type DayForecast, type MetStep } from "./weather-summary";

export type { DayForecast };

/**
 * City weather forecasts from MET Norway's Locationforecast 2.0 (free, CC BY 4.0,
 * commercial use allowed with credit). Requests identify the app, coordinates
 * use at most 4 decimals, and each location is cached for an hour, as their
 * terms ask. These are FORECASTS for the city, not road reports or official
 * warnings.
 */

export const WEATHER_SOURCE = {
  name: "MET Norway",
  url: "https://api.met.no/",
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  changes: "Hourly forecasts summarised into daily figures by Horrick Logistics.",
};

/** City centres (approximate, 2 decimals) for places trucks commonly run between. */
export const CITIES: { name: string; lat: number; lon: number; country: string }[] = [
  { name: "Dar es Salaam", lat: -6.79, lon: 39.21, country: "Tanzania" },
  { name: "Dodoma", lat: -6.16, lon: 35.75, country: "Tanzania" },
  { name: "Morogoro", lat: -6.83, lon: 37.66, country: "Tanzania" },
  { name: "Iringa", lat: -7.77, lon: 35.69, country: "Tanzania" },
  { name: "Mbeya", lat: -8.91, lon: 33.46, country: "Tanzania" },
  { name: "Tunduma", lat: -9.3, lon: 32.77, country: "Tanzania" },
  { name: "Tanga", lat: -5.07, lon: 39.1, country: "Tanzania" },
  { name: "Arusha", lat: -3.39, lon: 36.68, country: "Tanzania" },
  { name: "Moshi", lat: -3.33, lon: 37.34, country: "Tanzania" },
  { name: "Mwanza", lat: -2.52, lon: 32.92, country: "Tanzania" },
  { name: "Shinyanga", lat: -3.66, lon: 33.42, country: "Tanzania" },
  { name: "Tabora", lat: -5.02, lon: 32.8, country: "Tanzania" },
  { name: "Kigoma", lat: -4.88, lon: 29.63, country: "Tanzania" },
  { name: "Singida", lat: -4.82, lon: 34.75, country: "Tanzania" },
  { name: "Songea", lat: -10.68, lon: 35.65, country: "Tanzania" },
  { name: "Mtwara", lat: -10.27, lon: 40.18, country: "Tanzania" },
  { name: "Bukoba", lat: -1.33, lon: 31.81, country: "Tanzania" },
  { name: "Musoma", lat: -1.5, lon: 33.8, country: "Tanzania" },
  { name: "Kahama", lat: -3.84, lon: 32.6, country: "Tanzania" },
  { name: "Nairobi", lat: -1.29, lon: 36.82, country: "Kenya" },
  { name: "Mombasa", lat: -4.04, lon: 39.67, country: "Kenya" },
  { name: "Kampala", lat: 0.35, lon: 32.58, country: "Uganda" },
  { name: "Kigali", lat: -1.94, lon: 30.06, country: "Rwanda" },
  { name: "Bujumbura", lat: -3.36, lon: 29.36, country: "Burundi" },
  { name: "Lusaka", lat: -15.39, lon: 28.32, country: "Zambia" },
  { name: "Ndola", lat: -12.96, lon: 28.64, country: "Zambia" },
  { name: "Lubumbashi", lat: -11.66, lon: 27.48, country: "DR Congo" },
  { name: "Lilongwe", lat: -13.96, lon: 33.77, country: "Malawi" },
];

export function findCity(place: string) {
  return CITIES.find((c) => samePlace(c.name, place)) ?? CITIES.find((c) => place.toLowerCase().includes(c.name.toLowerCase())) ?? null;
}

export type CityForecast = { city: string; country: string; days: DayForecast[]; flags: string[]; updatedAt: string | null; ok: boolean };

function userAgent() {
  const site = process.env.WEATHER_CONTACT || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "github.com/horrickcathles/horrick-logistics");
  return `HorrickLogistics/1.0 ${site}`;
}

export async function forecastFor(city: (typeof CITIES)[number]): Promise<CityForecast> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${city.lat.toFixed(2)}&lon=${city.lon.toFixed(2)}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": userAgent() }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { properties?: { meta?: { updated_at?: string }; timeseries?: MetStep[] } };
    const { days, flags } = summarise(j.properties?.timeseries ?? []);
    return { city: city.name, country: city.country, days, flags, updatedAt: j.properties?.meta?.updated_at ?? null, ok: true };
  } catch {
    return { city: city.name, country: city.country, days: [], flags: [], updatedAt: null, ok: false };
  }
}
