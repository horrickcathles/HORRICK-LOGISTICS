/**
 * Horrick Logistics mark: an "H" whose crossbar is a forward chevron — two
 * lanes joined by motion — on an electric blue → cyan tile.
 * `compact` = shown on a light page instead of the navy rail.
 */
export function BrandGlyph({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="hl-tile" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2f5bff" />
          <stop offset="0.55" stopColor="#4d7cff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id="hl-shine" x1="0" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="url(#hl-tile)" />
      <rect x="0.5" y="0.5" width="39" height="39" rx="9.5" fill="url(#hl-shine)" stroke="#fff" strokeOpacity="0.18" />
      <path d="M12.5 10.5v19M27.5 10.5v19" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M17 15.5l4.6 4.5-4.6 4.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function RoadMark({ compact, size = "md" }: { compact?: boolean; size?: "md" | "lg" }) {
  return (
    <div className={`flex items-center gap-3 ${compact ? "text-fg" : "text-white"}`}>
      <BrandGlyph className={size === "lg" ? "size-11" : "size-9"} />
      <span className="leading-none">
        <span className={`block font-semibold tracking-[0.22em] ${size === "lg" ? "text-lg" : "text-[14px]"}`}>HORRICK</span>
        <span
          className={`mt-1 block font-medium tracking-[0.42em] ${size === "lg" ? "text-[11px]" : "text-[9px]"} ${compact ? "text-accent-fg" : "text-[#7dd3fc]"}`}
        >
          LOGISTICS
        </span>
      </span>
    </div>
  );
}
