import { AlertTriangle, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Sun, Wind } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { addDays } from "@/lib/period";
import { WEATHER_SOURCE, type CityForecast } from "@/lib/intel/weather";

function sky(symbol: string | null) {
  const s = (symbol ?? "").replace(/_(day|night|polartwilight)$/, "");
  if (/thunder/.test(s)) return { Icon: CloudLightning, text: "Thunderstorms" };
  if (/heavyrain/.test(s)) return { Icon: CloudRain, text: "Heavy rain" };
  if (/lightrain|drizzle/.test(s)) return { Icon: CloudDrizzle, text: "Light rain" };
  if (/rain/.test(s)) return { Icon: CloudRain, text: /showers/.test(s) ? "Showers" : "Rain" };
  if (/fog/.test(s)) return { Icon: CloudFog, text: "Fog" };
  if (/partlycloudy|fair/.test(s)) return { Icon: CloudSun, text: s.startsWith("fair") ? "Fair" : "Partly cloudy" };
  if (/cloudy/.test(s)) return { Icon: Cloud, text: "Cloudy" };
  if (/clearsky/.test(s)) return { Icon: Sun, text: "Clear" };
  return { Icon: Cloud, text: "—" };
}
const dayName = (d: string, today: string) => (d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));

/** City forecasts for the places trucks are heading, with plain flags and MET Norway's credit. */
export function WeatherView({ forecasts, usedBy: used, unknown, today }: { forecasts: CityForecast[]; usedBy: Record<string, string[]>; unknown: string[]; today: string }) {
  const usedBy = new Map(Object.entries(used));
  const flagged = forecasts.filter((f) => f.flags.length);

  return (
    <div className="space-y-5">
      <p className="max-w-prose text-sm text-muted">
        City forecasts for the places your trucks are going in the next three days, plus the main hubs. These are weather forecasts, not road reports or official warnings: check with your drivers and local authorities before changing a route.
      </p>

      {flagged.length > 0 && (
        <div className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-warn">
            <AlertTriangle size={16} /> Worth checking before trucks leave
          </p>
          <ul className="mt-1.5 space-y-0.5 text-fg-2">
            {flagged.flatMap((f) => f.flags.map((x) => <li key={f.city + x}>{f.city}: {x}{usedBy.get(f.city)?.length ? ` · trips ${usedBy.get(f.city)!.join(", ")}` : ""}</li>))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {forecasts.map((f) => (
          <Card key={f.city}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-fg">{f.city}</p>
                <p className="text-xs text-muted">{f.country}</p>
              </div>
              {usedBy.get(f.city)?.length ? <Badge tone="accent">{usedBy.get(f.city)!.length} trip{usedBy.get(f.city)!.length === 1 ? "" : "s"}</Badge> : <Badge>Hub</Badge>}
            </div>
            {!f.ok ? (
              <p className="text-sm text-muted">Forecast unavailable just now.</p>
            ) : (
              <ul className="space-y-2">
                {f.days.map((d) => {
                  const { Icon, text } = sky(d.symbol);
                  return (
                    <li key={d.date} className="grid grid-cols-[84px_1fr_auto] items-center gap-2 text-sm">
                      <span className="text-fg-2">{dayName(d.date, today)}</span>
                      <span className="flex items-center gap-1.5 text-fg">
                        <Icon size={16} className={d.rainMm >= 30 ? "text-warn" : "text-muted"} /> {text}
                      </span>
                      <span className="num text-right text-xs text-fg-2">
                        {d.tMin !== null && d.tMax !== null ? `${Math.round(d.tMin)}–${Math.round(d.tMax)}°C` : "—"} · {d.rainMm} mm
                        {(d.windMax ?? 0) >= 12 && (
                          <span className="ml-1 inline-flex items-center text-warn">
                            <Wind size={11} />
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ))}
      </div>

      {unknown.length > 0 && <p className="text-xs text-muted">No forecast location yet for: {unknown.slice(0, 8).join(", ")}{unknown.length > 8 ? "…" : ""}.</p>}
      <p className="text-xs text-muted">
        Weather data from{" "}
        <a href={WEATHER_SOURCE.url} target="_blank" rel="noopener noreferrer" className="text-accent-fg">
          {WEATHER_SOURCE.name}
        </a>{" "}
        under{" "}
        <a href={WEATHER_SOURCE.licenceUrl} target="_blank" rel="noopener noreferrer" className="text-accent-fg">
          {WEATHER_SOURCE.licence}
        </a>
        . {WEATHER_SOURCE.changes} Forecasts refresh hourly.
      </p>
    </div>
  );
}
