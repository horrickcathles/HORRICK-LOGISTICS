"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/intelligence", label: "News" },
  { href: "/intelligence/leaders", label: "Industry leaders" },
  { href: "/intelligence/markets", label: "Markets" },
  { href: "/intelligence/weather", label: "Route weather" },
  { href: "/intelligence/learn", label: "Learn" },
];

export function IntelTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Global Intelligence" className="mb-6 flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface p-0.5 text-[13px] whitespace-nowrap shadow-card">
      {TABS.map((t) => {
        const active = t.href === "/intelligence" ? path === t.href : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={`rounded-md px-3 py-1.5 transition-colors ${active ? "bg-accent-soft font-medium text-accent-fg" : "text-fg-2 hover:bg-surface-2"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
