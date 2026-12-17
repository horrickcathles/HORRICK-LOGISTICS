export function RoadMark({ compact }: { compact?: boolean }) {
  return (
    <div className={`relative flex items-center gap-3 ${compact ? "text-ink" : "text-white"}`}>
      <span className="grid size-9 place-items-center rounded-md bg-signal" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5 text-ink" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M5 20 10 4M19 20 14 4M12 7v2M12 12v2M12 17v2" />
        </svg>
      </span>
      <span className="display text-lg font-bold">Horrick Logistics</span>
    </div>
  );
}
