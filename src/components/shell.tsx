"use client";

import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  CornerDownLeft,
  FileCheck2,
  Fuel,
  Wallet,
  Award,
  Droplets,
  Gauge,
  Globe2,
  LineChart,
  LogOut,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Plug,
  Plus,
  Receipt,
  Route,
  Search,
  Settings,
  Sparkles,
  Sun,
  Truck,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertsBell } from "@/components/alerts-bell";
import { AskBar } from "@/components/ask-bar";
import { Assistant } from "@/components/assistant";
import { LanguagePicker } from "@/components/language-picker";
import { RoadMark } from "@/components/road-mark";
import type { Dict, Lang } from "@/lib/i18n";
import type { Alerts } from "@/lib/queries/notifications";
import { MODULE_GROUPS, MODULES, type AppModule } from "@/lib/modules";

const ICONS: Record<string, LucideIcon> = {
  Gauge, Globe2, Truck, Route, ClipboardList, MapPin, Users, Building2, LineChart, Fuel, Wallet, Award, Droplets, Receipt, Wrench, FileCheck2, Sparkles, BarChart3, Bell, Plug, Settings,
};

/* ───────────────────────────── Theme ───────────────────────────── */

type Theme = "light" | "dark" | "system";

function applyTheme(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("theme", t);
  } catch {}
}

function readTheme(): Theme {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "system" ? t : "dark"; // dark is the default look
  } catch {
    return "dark";
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");
  useEffect(() => setTheme(readTheme()), []);
  const options: { value: Theme; icon: LucideIcon; label: string }[] = [
    { value: "light", icon: Sun, label: "Light" },
    { value: "dark", icon: Moon, label: "Dark" },
    { value: "system", icon: Monitor, label: "System" },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-md bg-white/5 p-0.5">
      {options.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          role="radio"
          aria-checked={theme === value}
          title={label}
          onClick={() => {
            setTheme(value);
            applyTheme(value);
          }}
          className={`grid h-6 flex-1 place-items-center rounded transition-colors ${
            theme === value ? "bg-navy-3 text-white" : "text-white/45 hover:text-white/80"
          }`}
        >
          <Icon size={13} />
        </button>
      ))}
    </div>
  );
}

/* ───────────────────────────── Navigation ───────────────────────────── */

function NavItem({ m, onNavigate, t }: { m: AppModule; onNavigate?: () => void; t: Dict }) {
  const name = (t.modules as Record<string, string>)[m.key] ?? m.label;
  const path = usePathname();
  const Icon = ICONS[m.icon] ?? Gauge;

  if (m.key === "ai") {
    return (
      <li>
        <button
          onClick={() => {
            onNavigate?.();
            window.dispatchEvent(new Event("open-assistant"));
          }}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-[7px] text-left text-[13px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white"
        >
          <Icon size={16} strokeWidth={1.75} className="text-[#7dd3fc]" />
          <span className="flex-1 truncate">{name}</span>
          <kbd className="rounded bg-white/10 px-1.5 font-sans text-[10px] text-white/60">⌘J</kbd>
        </button>
      </li>
    );
  }

  if (!m.href) {
    return (
      <li>
        <span
          title={m.note}
          aria-disabled
          className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] text-white/35"
        >
          <Icon size={16} strokeWidth={1.75} />
          <span className="flex-1 truncate">{name}</span>
          <span className="rounded border border-white/10 px-1 py-px text-[9px] font-semibold tracking-wider text-white/40 uppercase">
            {m.status === "needs_integration" ? t.setup : t.soon}
          </span>
        </span>
      </li>
    );
  }

  // The most specific match wins, so /drivers/performance doesn't also light up /drivers.
  const matches = (href: string) => path === href || path.startsWith(href + "/");
  const active = matches(m.href) && !MODULES.some((o) => o.href && o.href !== m.href && o.href.startsWith(m.href + "/") && matches(o.href));
  return (
    <li>
      <Link
        href={m.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] transition-colors ${
          active
            ? "bg-gradient-to-r from-[#4d7cff]/25 via-[#4d7cff]/10 to-transparent font-medium text-white ring-1 ring-[#4d7cff]/20 ring-inset"
            : "text-white/65 hover:bg-white/[0.04] hover:text-white"
        }`}
      >
        {active && <span className="absolute inset-y-1.5 -left-3 w-[3px] rounded-r bg-gradient-to-b from-[#4d7cff] to-[#22d3ee] shadow-[0_0_12px_#4d7cff]" aria-hidden />}
        <Icon size={16} strokeWidth={1.75} className={active ? "text-[#7dd3fc]" : ""} />
        <span className="truncate">{name}</span>
      </Link>
    </li>
  );
}

function NavGroups({ onNavigate, t }: { onNavigate?: () => void; t: Dict }) {
  return (
    <nav aria-label="Main" className="space-y-5">
      {MODULE_GROUPS.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-[0.16em] text-white/30 uppercase">{t.groups[g]}</p>
          <ul className="space-y-px">
            {MODULES.filter((m) => m.group === g).map((m) => (
              <NavItem key={m.key} m={m} onNavigate={onNavigate} t={t} />
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function RailFooter({ company, person, signOut, lang, t }: ShellProps) {
  const initials = person
    .split(/[\s@.]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
  return (
    <div className="space-y-3 border-t border-white/[0.07] pt-3">
      <div className="grid grid-cols-2 gap-2">
        <LanguagePicker value={lang} label={t.language} />
        <ThemeToggle />
      </div>
      <div className="flex items-center gap-2.5">
        <span className="brand-gradient grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white">{initials || "H"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-white">{company}</span>
          <span className="block truncate text-[11px] text-white/45">{person}</span>
        </span>
        <form action={signOut}>
          <button className="grid size-7 place-items-center rounded text-white/45 hover:bg-navy-2 hover:text-white" aria-label={t.signOut} title={t.signOut}>
            <LogOut size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}

type ShellProps = { company: string; person: string; role: string | null; signOut: () => Promise<void>; lang: Lang; t: Dict; alerts: Alerts };

function SearchButton({ onOpen, label }: { onOpen: () => void; label: string }) {
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 text-[13px] text-white/50 transition-colors hover:border-[#4d7cff]/40 hover:bg-[#4d7cff]/[0.06] hover:text-white/85"
    >
      <Search size={14} />
      <span className="flex-1 truncate text-left">{label}</span>
      <kbd className="rounded bg-white/10 px-1.5 font-sans text-[10px] text-white/60">⌘K</kbd>
    </button>
  );
}

export function AppShell({ children, ...props }: ShellProps & { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const path = usePathname();

  useEffect(() => setDrawerOpen(false), [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr] print:block">
      {/* Desktop command rail */}
      <div className="rail hidden border-r border-white/[0.04] lg:block print:hidden">
      <aside className="sticky top-0 flex h-screen flex-col gap-5 overflow-y-auto px-3 pt-5 pb-3">
        <div className="px-1.5">
          <RoadMark />
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchButton onOpen={() => setPaletteOpen(true)} label={props.t.search} />
          </div>
          <AlertsBell alerts={props.alerts} placement="rail" />
        </div>
        <div className="flex-1">
          <NavGroups t={props.t} />
        </div>
        <RailFooter {...props} />
      </aside>
      </div>

      {/* Mobile top bar */}
      <header className="rail sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] px-4 py-3 lg:hidden print:hidden">
        <RoadMark />
        <div className="flex items-center gap-1">
          <button onClick={() => setPaletteOpen(true)} className="grid size-9 place-items-center rounded-md text-white/70 hover:bg-navy-2" aria-label="Search">
            <Search size={18} />
          </button>
          <AlertsBell alerts={props.alerts} placement="top" />
          <button onClick={() => setDrawerOpen(true)} className="grid size-9 place-items-center rounded-md text-white/70 hover:bg-navy-2" aria-label="Open menu">
            <Menu size={20} />
          </button>
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setDrawerOpen(false)} />
          <div className="rise rail absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col gap-5 overflow-y-auto px-3 pt-4 pb-3">
            <div className="flex items-center justify-between px-1.5">
              <RoadMark />
              <button onClick={() => setDrawerOpen(false)} className="grid size-8 place-items-center rounded text-white/60" aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1">
              <NavGroups onNavigate={() => setDrawerOpen(false)} t={props.t} />
            </div>
            <RailFooter {...props} />
          </div>
        </div>
      )}

      <main className="min-w-0">
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <AskBar lang={props.lang} />
          {children}
        </div>
      </main>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <Assistant lang={props.lang} mode="manager" />
    </div>
  );
}

/* ───────────────────────────── Command palette ───────────────────────────── */

type Command = { id: string; label: string; hint: string; icon: LucideIcon; run: (router: ReturnType<typeof useRouter>) => void };

function buildCommands(): Command[] {
  const go: Command[] = MODULES.filter((m) => m.href).map((m) => ({
    id: `go-${m.key}`,
    label: m.label,
    hint: "Go to",
    icon: ICONS[m.icon] ?? Gauge,
    run: (r) => r.push(m.href!),
  }));
  const create: Command[] = [
    { id: "ask-ai", label: "Ask Horrick AI", hint: "AI", icon: Sparkles, run: () => window.dispatchEvent(new Event("open-assistant")) },
    { id: "new-trip", label: "New trip", hint: "Create", icon: Plus, run: (r) => r.push("/trips?add=1") },
    { id: "new-truck", label: "Add truck", hint: "Create", icon: Plus, run: (r) => r.push("/trucks?add=1") },
    { id: "new-driver", label: "Add driver", hint: "Create", icon: Plus, run: (r) => r.push("/drivers?add=1") },
    { id: "new-expense", label: "Log fuel or expense", hint: "Create", icon: Plus, run: (r) => r.push("/expenses?add=1") },
    { id: "new-invoice", label: "Create invoice", hint: "Create", icon: Receipt, run: (r) => r.push("/invoices?add=1") },
    { id: "new-customer", label: "Add customer", hint: "Create", icon: Building2, run: (r) => r.push("/customers?add=1") },
    { id: "new-service", label: "Log service or repair", hint: "Create", icon: Wrench, run: (r) => r.push("/maintenance?add=1") },
    { id: "invite", label: "Invite a team member", hint: "Create", icon: Users, run: (r) => r.push("/settings") },
  ];
  const views: Command[] = [
    { id: "p-month", label: "Overview: this month", hint: "View", icon: Gauge, run: (r) => r.push("/dashboard?period=month") },
    { id: "p-last", label: "Overview: last month", hint: "View", icon: Gauge, run: (r) => r.push("/dashboard?period=last_month") },
    { id: "p-year", label: "Overview: this year", hint: "View", icon: Gauge, run: (r) => r.push("/dashboard?period=year") },
    { id: "d-board", label: "Dispatch board", hint: "View", icon: ClipboardList, run: (r) => r.push("/dispatch") },
    { id: "i-news", label: "Logistics news (Tanzania & East Africa)", hint: "Intelligence", icon: Globe2, run: (r) => r.push("/intelligence?region=Tanzania") },
    { id: "i-rates", label: "Exchange rates", hint: "Intelligence", icon: Globe2, run: (r) => r.push("/intelligence/markets") },
    { id: "i-weather", label: "Weather on my routes", hint: "Intelligence", icon: Globe2, run: (r) => r.push("/intelligence/weather") },
    { id: "i-learn", label: "Learn: explain a logistics term", hint: "Intelligence", icon: Globe2, run: (r) => r.push("/intelligence/learn") },
    { id: "e-approve", label: "Approve driver expenses", hint: "View", icon: Fuel, run: (r) => r.push("/expenses#approvals") },
    { id: "t-transit", label: "Trips in transit", hint: "View", icon: Route, run: (r) => r.push("/trips?status=in_transit") },
    { id: "t-delayed", label: "Delayed trips", hint: "View", icon: Route, run: (r) => r.push("/trips?status=delayed") },
    { id: "i-overdue", label: "Overdue invoices", hint: "View", icon: Receipt, run: (r) => r.push("/invoices?state=overdue") },
  ];
  const theme: Command[] = [
    { id: "th-light", label: "Light theme", hint: "Theme", icon: Sun, run: () => applyTheme("light") },
    { id: "th-dark", label: "Dark theme", hint: "Theme", icon: Moon, run: () => applyTheme("dark") },
  ];
  return [...go, ...create, ...views, ...theme];
}

function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const all = useMemo(buildCommands, []);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((c) => `${c.hint} ${c.label}`.toLowerCase().includes(s));
  }, [q, all]);

  useEffect(() => setIndex(0), [q]);

  const run = useCallback(
    (c: Command | undefined) => {
      if (!c) return;
      onClose();
      c.run(router);
    },
    [onClose, router],
  );

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal aria-label="Command palette">
      <button className="absolute inset-0 bg-navy/50 backdrop-blur-[2px]" aria-label="Close" onClick={onClose} />
      <div className="rise relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, results.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              }
              if (e.key === "Enter") run(results[index]);
            }}
            placeholder="Search pages and actions…"
            className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted focus-visible:outline-none"
            aria-label="Search pages and actions"
          />
          <kbd className="rounded border border-line px-1.5 text-[10px] text-muted">Esc</kbd>
        </div>
        <ul ref={listRef} className="max-h-[52vh] overflow-y-auto p-1.5" role="listbox">
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nothing matches “{q}”.</li>}
          {results.map((c, i) => {
            const Icon = c.icon;
            return (
              <li key={c.id} data-i={i} role="option" aria-selected={i === index}>
                <button
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => run(c)}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${i === index ? "bg-accent-soft text-fg" : "text-fg-2"}`}
                >
                  <Icon size={16} className={i === index ? "text-accent-fg" : "text-muted"} />
                  <span className="flex-1">{c.label}</span>
                  <span className="text-xs text-muted">{c.hint}</span>
                  {i === index && <CornerDownLeft size={13} className="text-muted" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
