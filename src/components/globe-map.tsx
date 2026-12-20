"use client";

import { useEffect, useState } from "react";

/**
 * Decorative globe for the sign-in page: an orthographic projection with a
 * latitude/longitude grid and glowing great-circle routes between major
 * logistics hubs. Positions use real coordinates. It shows where the product
 * is built for, not live vehicles.
 */

const R = 150;
const C = 170; // centre of the 340×340 viewBox
const LON0 = 38; // view starts centred over East Africa / the Indian Ocean
const LAT0 = 12;
const SPEED = 7; // degrees of rotation per second
const rad = (d: number) => (d * Math.PI) / 180;

/** Current centre longitude while rendering (set once per frame). */
let lonC = LON0;

/** Orthographic projection. Returns null when the point is on the far side. */
function project(lon: number, lat: number): [number, number] | null {
  const l = rad(lon - lonC);
  const p = rad(lat);
  const p0 = rad(LAT0);
  const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
  if (cosc < 0) return null;
  const x = R * Math.cos(p) * Math.sin(l);
  const y = R * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l));
  return [C + x, C - y];
}

function pathFrom(points: ([number, number] | null)[]) {
  let d = "";
  let pen = false;
  for (const pt of points) {
    if (!pt) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${pt[0].toFixed(1)},${pt[1].toFixed(1)} `;
    pen = true;
  }
  return d;
}

/** Points along the great circle between two [lon, lat] positions. */
function greatCircle(a: [number, number], b: [number, number], steps = 48) {
  const toV = ([lon, lat]: [number, number]) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];
  const va = toV(a);
  const vb = toV(b);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const w = Math.acos(dot);
  const out: ([number, number] | null)[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s1 = Math.sin((1 - t) * w) / Math.sin(w);
    const s2 = Math.sin(t * w) / Math.sin(w);
    const v = [s1 * va[0] + s2 * vb[0], s1 * va[1] + s2 * vb[1], s1 * va[2] + s2 * vb[2]];
    const lat = (Math.asin(v[2]) * 180) / Math.PI;
    const lon = (Math.atan2(v[1], v[0]) * 180) / Math.PI;
    out.push(project(lon, lat));
  }
  return out;
}

/** `minor` hubs are the big African trucking destinations: smaller dot and label so the Africa cluster stays readable. */
const HUBS: Record<string, { at: [number, number]; name: string; dx?: number; dy?: number; anchor?: "start" | "end" | "middle"; minor?: boolean }> = {
  dar: { at: [39.28, -6.8], name: "Dar es Salaam", dx: 8, dy: 12 },
  // Congo (DRC) and the Copperbelt
  lubumbashi: { at: [27.48, -11.66], name: "Lubumbashi (DRC)", dx: -5, dy: 6, anchor: "end", minor: true },
  kolwezi: { at: [25.47, -10.71], name: "Kolwezi (DRC)", dx: -5, dy: -5, anchor: "end", minor: true },
  kinshasa: { at: [15.27, -4.44], name: "Kinshasa (DRC)", dx: -6, anchor: "end", minor: true },
  lusaka: { at: [28.32, -15.39], name: "Lusaka", dx: -6, dy: 2, anchor: "end", minor: true },
  // East Africa and the Great Lakes
  mombasa: { at: [39.67, -4.04], name: "Mombasa", dx: 6, dy: -1, minor: true },
  kampala: { at: [32.58, 0.35], name: "Kampala", dx: -5, dy: -3, anchor: "end", minor: true },
  kigali: { at: [30.06, -1.95], name: "Kigali", dx: -5, dy: 4, anchor: "end", minor: true },
  addis: { at: [38.76, 9.0], name: "Addis Ababa", dx: -6, anchor: "end", minor: true },
  djibouti: { at: [43.15, 11.59], name: "Djibouti", dx: 6, minor: true },
  // Southern Africa
  lilongwe: { at: [33.79, -13.96], name: "Lilongwe", dx: 6, dy: 5, minor: true },
  harare: { at: [31.05, -17.83], name: "Harare", dx: 6, dy: 1, minor: true },
  beira: { at: [34.84, -19.84], name: "Beira", dx: 6, dy: 2, minor: true },
  durban: { at: [31.02, -29.86], name: "Durban", dx: 6, dy: 2, minor: true },
  walvisbay: { at: [14.51, -22.96], name: "Walvis Bay", dx: -6, anchor: "end", minor: true },
  lobito: { at: [13.55, -12.36], name: "Lobito", dx: -6, anchor: "end", minor: true },
  nairobi: { at: [36.82, -1.29], name: "Nairobi", dx: 8, dy: -6 },
  dubai: { at: [55.27, 25.2], name: "Dubai", dx: 8 },
  mumbai: { at: [72.88, 19.08], name: "Mumbai", dx: 8 },
  singapore: { at: [103.82, 1.35], name: "Singapore", dx: -8, anchor: "end" },
  rotterdam: { at: [4.48, 51.92], name: "Rotterdam", dx: 8, dy: 3 },
  london: { at: [-0.13, 51.51], name: "London", dx: -8, dy: -4, anchor: "end" },
  lagos: { at: [3.38, 6.52], name: "Lagos", dx: -8, anchor: "end" },
  joburg: { at: [28.05, -26.2], name: "Johannesburg", dx: -8, anchor: "end" },
  cairo: { at: [31.24, 30.04], name: "Cairo", dx: -8, anchor: "end" },
  shanghai: { at: [121.47, 31.23], name: "Shanghai", dx: -8, dy: 6, anchor: "end" },
  tokyo: { at: [139.69, 35.68], name: "Tokyo", dx: 8, dy: -7 },
  sydney: { at: [151.21, -33.87], name: "Sydney", dx: 8 },
  newyork: { at: [-74.0, 40.71], name: "New York", dx: 8 },
  losangeles: { at: [-118.24, 34.05], name: "Los Angeles", dx: 8 },
  saopaulo: { at: [-46.63, -23.55], name: "São Paulo", dx: 8 },
};

const ROUTES: [string, string, boolean][] = [
  ["dar", "dubai", true],
  ["dubai", "rotterdam", true],
  ["dubai", "mumbai", true],
  ["mumbai", "singapore", false],
  ["dar", "joburg", true],
  ["dar", "nairobi", false],
  ["nairobi", "cairo", false],
  ["cairo", "london", false],
  ["lagos", "rotterdam", false],
  ["joburg", "lagos", false],
  ["singapore", "shanghai", true],
  ["shanghai", "tokyo", false],
  ["singapore", "sydney", false],
  ["tokyo", "losangeles", true],
  ["losangeles", "newyork", false],
  ["newyork", "rotterdam", true],
  ["newyork", "saopaulo", false],
  ["saopaulo", "lagos", true],
  ["joburg", "saopaulo", false],
  // African trucking corridors
  ["dar", "lubumbashi", true],
  ["lubumbashi", "kolwezi", true],
  ["kolwezi", "lobito", false],
  ["lubumbashi", "lusaka", false],
  ["lusaka", "harare", false],
  ["harare", "beira", false],
  ["lusaka", "walvisbay", false],
  ["joburg", "durban", false],
  ["dar", "lilongwe", false],
  ["dar", "kigali", false],
  ["mombasa", "kampala", false],
  ["kampala", "kigali", false],
  ["kinshasa", "lobito", false],
  ["djibouti", "addis", false],
];

/** How far a point is from the edge of the visible side: 1 = facing us, 0 = on the rim. */
function facing(lon: number, lat: number) {
  const p = rad(lat);
  const p0 = rad(LAT0);
  return Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(rad(lon - lonC));
}

/** Slowly spins the globe; still for people who ask their device for reduced motion. */
function useSpin(enabled: boolean) {
  const [lon, setLon] = useState(LON0);
  useEffect(() => {
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = 0;
    const start = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return; // ~30 fps is smooth enough and kind to phones
      last = now;
      setLon(LON0 - (((now - start) / 1000) * SPEED) % 360);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);
  return lon;
}

export function GlobeMap({ className = "", spin = true }: { className?: string; spin?: boolean }) {
  lonC = useSpin(spin);
  const meridians = Array.from({ length: 18 }, (_, i) => i * 20 - 180).map((lon) =>
    pathFrom(Array.from({ length: 61 }, (_, k) => project(lon, -90 + k * 3))),
  );
  const parallels = [-60, -40, -20, 0, 20, 40, 60].map((lat) => pathFrom(Array.from({ length: 121 }, (_, k) => project(-180 + k * 3, lat))));

  return (
    <svg viewBox="0 0 340 340" className={className} role="img" aria-label="Spinning globe with trade routes connecting Dar es Salaam to hubs on every continent">
      <defs>
        <radialGradient id="gm-sphere" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#1c3266" />
          <stop offset="0.6" stopColor="#0b1530" />
          <stop offset="1" stopColor="#050a18" />
        </radialGradient>
        <radialGradient id="gm-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0.82" stopColor="#4d7cff" stopOpacity="0" />
          <stop offset="0.9" stopColor="#4d7cff" stopOpacity="0.22" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gm-route" x1="0" y1="340" x2="340" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4d7cff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <filter id="gm-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="gm-clip">
          <circle cx={C} cy={C} r={R} />
        </clipPath>
      </defs>

      <circle cx={C} cy={C} r={R + 18} fill="url(#gm-halo)" />
      <circle cx={C} cy={C} r={R} fill="url(#gm-sphere)" stroke="#4d7cff" strokeOpacity="0.35" />

      <g clipPath="url(#gm-clip)" fill="none" stroke="#94b0ff" strokeOpacity="0.1" strokeWidth="0.7">
        {meridians.map((d, i) => (
          <path key={`m${i}`} d={d} />
        ))}
        {parallels.map((d, i) => (
          <path key={`p${i}`} d={d} strokeOpacity={i === 3 ? 0.22 : 0.1} />
        ))}
      </g>

      {ROUTES.map(([a, b, main]) => {
        const d = pathFrom(greatCircle(HUBS[a].at, HUBS[b].at));
        return (
          <g key={`${a}-${b}`}>
            <path d={d} fill="none" stroke="#4d7cff" strokeOpacity={main ? 0.25 : 0.14} strokeWidth={main ? 4 : 3} strokeLinecap="round" />
            <path
              d={d}
              fill="none"
              stroke="url(#gm-route)"
              strokeWidth={main ? 1.6 : 1.1}
              strokeOpacity={main ? 1 : 0.65}
              strokeLinecap="round"
              className="route-flow"
              filter={main ? "url(#gm-glow)" : undefined}
            />
          </g>
        );
      })}

      {Object.entries(HUBS).map(([k, h]) => {
        const p = project(...h.at);
        if (!p) return null;
        const home = k === "dar";
        const fade = Math.min(1, facing(...h.at) / 0.25);
        return (
          <g key={k} opacity={fade}>
            {home && <circle cx={p[0]} cy={p[1]} r={4} fill="none" stroke="#22d3ee" strokeWidth={1.5} className="pulse" />}
            <circle
              cx={p[0]}
              cy={p[1]}
              r={home ? 4 : h.minor ? 1.8 : 2.6}
              fill={home ? "#22d3ee" : "#0b1428"}
              stroke={home ? "#fff" : "#94b0ff"}
              strokeWidth={home ? 1.4 : h.minor ? 0.8 : 1}
            />
            <text
              x={p[0] + (h.dx ?? 8)}
              y={p[1] + (h.minor ? 2.2 : 3) + (h.dy ?? 0)}
              textAnchor={h.anchor ?? "start"}
              className={h.minor ? "fill-white/55 text-[5.5px] font-medium" : "fill-white/70 text-[8.5px] font-medium tracking-wide"}
            >
              {h.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
