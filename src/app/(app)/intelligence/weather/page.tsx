import type { Metadata } from "next";
import { WeatherView } from "@/components/intel/weather-view";
import { addDays, todayIn } from "@/lib/period";
import { CITIES, findCity, forecastFor } from "@/lib/intel/weather";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Route weather" };

const HUBS = ["Dar es Salaam", "Dodoma", "Morogoro", "Mbeya", "Mwanza", "Arusha"];

export default async function WeatherPage() {
  const { supabase } = await getSession();
  const today = todayIn();
  const { data: trips } = await supabase
    .from("trips")
    .select("reference, origin, destination, status, start_date")
    .in("status", ["in_transit", "delayed", "planned", "assigned", "ready"])
    .lte("start_date", addDays(today, 3))
    .limit(100);

  // Cities on trips that are moving or leave within 3 days, then the main hubs, at most 12.
  const usedBy = new Map<string, string[]>();
  for (const t of trips ?? []) {
    for (const place of [t.origin, t.destination]) {
      const c = findCity(place);
      if (c) usedBy.set(c.name, [...(usedBy.get(c.name) ?? []), t.reference ?? ""].filter(Boolean));
    }
  }
  const names = [...usedBy.keys(), ...HUBS.filter((h) => !usedBy.has(h))].slice(0, 12);
  const forecasts = await Promise.all(names.map((n) => forecastFor(CITIES.find((c) => c.name === n)!)));
  const unknown = [...new Set((trips ?? []).flatMap((t) => [t.origin, t.destination]).filter((p) => !findCity(p)))];

  return <WeatherView forecasts={forecasts} usedBy={Object.fromEntries(usedBy)} unknown={unknown} today={today} />;
}
