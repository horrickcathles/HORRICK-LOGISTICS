"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { markAlertsRead } from "@/app/(app)/notifications/actions";
import { relativeTime } from "@/lib/format";
import type { Alerts } from "@/lib/queries/notifications";

const DOT = { info: "bg-accent", warning: "bg-warn", critical: "bg-neg" } as const;

/** The bell: unread count, latest alerts, opened = read. */
export function AlertsBell({ alerts, placement }: { alerts: Alerts; placement: "rail" | "top" }) {
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const unread = alerts.items.filter((a) => !a.read).map((a) => a.id);
    // Best effort: on a weak connection this can fail, and that must never break the page.
    if (unread.length)
      start(async () => {
        try {
          await markAlertsRead(unread);
        } catch {}
      });
    const away = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, alerts.items]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={alerts.unread ? `${alerts.unread} new alerts` : "Alerts"}
        aria-expanded={open}
        className={`relative grid place-items-center rounded-md text-white/70 hover:bg-navy-2 hover:text-white ${placement === "rail" ? "size-[38px] border border-white/[0.08] bg-white/[0.03]" : "size-9"}`}
      >
        <Bell size={placement === "rail" ? 16 : 18} />
        {alerts.unread > 0 && (
          <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-neg px-1 text-[10px] font-bold text-white ring-2 ring-navy">
            {alerts.unread > 9 ? "9+" : alerts.unread}
          </span>
        )}
      </button>
      {open && (
        <div
          className={`rise z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface text-fg shadow-pop ${
            placement === "rail" ? "fixed top-4 left-[268px]" : "fixed top-14 right-4"
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="text-sm font-semibold">Alerts</p>
            <Link href="/notifications" onClick={() => setOpen(false)} className="text-xs font-medium text-accent-fg">
              See all
            </Link>
          </div>
          {!alerts.ready ? (
            <p className="px-4 py-6 text-sm text-muted">Alerts need the latest database update.</p>
          ) : alerts.items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">Nothing yet. Driver updates, problem reports and costs waiting for approval appear here.</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
              {alerts.items.slice(0, 12).map((a) => (
                <li key={a.id}>
                  <Link href={a.link ?? "/notifications"} onClick={() => setOpen(false)} className={`flex gap-3 px-4 py-3 hover:bg-surface-2 ${a.read ? "" : "bg-accent-soft/40"}`}>
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[a.severity]}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-snug font-medium">{a.title}</span>
                      {a.body && <span className="block truncate text-xs text-muted">{a.body}</span>}
                      <span className="block text-[11px] text-muted">{relativeTime(a.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
