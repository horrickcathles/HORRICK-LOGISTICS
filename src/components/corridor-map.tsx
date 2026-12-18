/**
 * Stylised map of Tanzania's main trucking corridors (positions follow real
 * longitude/latitude). Decorative only: it shows where the product is built
 * for, not live vehicles.
 */
const P = {
  dar: [371, 191, "Dar es Salaam"],
  morogoro: [306, 192, "Morogoro"],
  dodoma: [230, 168, "Dodoma"],
  iringa: [228, 226, "Iringa"],
  makambako: [193, 265, ""],
  mbeya: [138, 266, "Mbeya"],
  tunduma: [111, 281, "Tunduma"],
  arusha: [267, 67, "Arusha"],
  mwanza: [116, 37, "Mwanza"],
  singida: [190, 120, ""],
} as const;

type K = keyof typeof P;
const path = (...ks: K[]) => ks.map((k, i) => `${i ? "L" : "M"}${P[k][0]},${P[k][1]}`).join(" ");

const ROUTES = [
  { d: path("dar", "morogoro", "iringa", "makambako", "mbeya", "tunduma"), main: true },
  { d: path("morogoro", "dodoma", "singida", "mwanza"), main: false },
  { d: `M${P.dar[0]},${P.dar[1]} Q330,110 ${P.arusha[0]},${P.arusha[1]}`, main: false },
];

export function CorridorMap({ className = "" }: { className?: string }) {
  const labelled = (Object.keys(P) as K[]).filter((k) => P[k][2]);
  return (
    <svg viewBox="40 10 390 300" className={className} role="img" aria-label="Map of Tanzania's main trucking corridors: Dar es Salaam to Tunduma, Mwanza and Arusha">
      <defs>
        <linearGradient id="cm-route" x1="380" y1="190" x2="100" y2="280" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#4d7cff" />
        </linearGradient>
        <filter id="cm-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {ROUTES.map((r, i) => (
        <g key={i}>
          <path d={r.d} fill="none" stroke="#4d7cff" strokeOpacity={r.main ? 0.22 : 0.14} strokeWidth={r.main ? 6 : 4} strokeLinecap="round" strokeLinejoin="round" />
          <path
            d={r.d}
            fill="none"
            stroke="url(#cm-route)"
            strokeWidth={r.main ? 2 : 1.4}
            strokeOpacity={r.main ? 1 : 0.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="route-flow"
            filter={r.main ? "url(#cm-glow)" : undefined}
          />
        </g>
      ))}

      {labelled.map((k) => {
        const [x, y, name] = P[k];
        const hub = k === "dar";
        const right = x < 200 || k === "dodoma" || k === "morogoro";
        return (
          <g key={k}>
            {hub && <circle cx={x} cy={y} r={4} fill="none" stroke="#22d3ee" strokeWidth={1.5} className="pulse" />}
            <circle cx={x} cy={y} r={hub ? 5 : 3.2} fill={hub ? "#22d3ee" : "#0b1428"} stroke={hub ? "#fff" : "#94b0ff"} strokeWidth={hub ? 1.5 : 1.2} />
            <text
              x={hub ? x : right ? x - 9 : x + 9}
              y={hub ? y - 13 : k === "morogoro" ? y + 16 : y + (k === "iringa" ? 14 : 4)}
              textAnchor={hub ? "middle" : right ? "end" : "start"}
              className="fill-white/70 text-[10px] font-medium tracking-wide"
            >
              {name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
