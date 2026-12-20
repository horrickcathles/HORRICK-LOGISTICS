/**
 * Public landing page, shown at "/" to visitors who aren't signed in.
 * Everything described as available is a feature that works today (see docs/ROADMAP.md);
 * anything planned is labelled as coming. No invented customers, numbers or testimonials.
 */
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  CircleDollarSign,
  ClipboardList,
  CloudSun,
  FileSpreadsheet,
  Fuel,
  Gauge,
  Globe2,
  LayoutDashboard,
  Link2,
  Lock,
  MapPin,
  MapPinned,
  Mic,
  Newspaper,
  PhoneOff,
  Plus,
  Receipt,
  Route,
  Satellite,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  WifiOff,
  Wrench,
} from "lucide-react";
import { GlobeMap } from "@/components/globe-map";
import { RoadMark } from "@/components/road-mark";
import { Reveal } from "@/components/reveal";
import { HeroPreview } from "@/components/hero-preview";
import { Spotlight } from "@/components/spotlight";
import "@fontsource-variable/sora";

/**
 * Founder photo: put the image at /public/founder.jpg and set this to "/founder.jpg".
 * Until then the founder card shows initials.
 */
const FOUNDER_PHOTO: string | null = "/founder.jpg";
const FOUNDER_NAME = "Horrick Cathles";

/* ───────────────────────── Content ───────────────────────── */

const PROBLEMS = [
  { icon: PhoneOff, title: "Run by phone calls", text: "Where is the truck? Has it arrived? Did it break down? Owners spend the day calling drivers to find out." },
  { icon: Fuel, title: "Fuel money disappears", text: "Fuel and road costs are paid in cash, receipts get lost, and nobody can say what a trip really cost." },
  { icon: CircleDollarSign, title: "Profit is a guess", text: "Which truck makes money and which one loses it? In notebooks and spreadsheets, nobody knows until it's too late." },
  { icon: Wallet, title: "Customers pay late", text: "Invoices are made by hand, partial payments are forgotten, and overdue money is chased from memory." },
  { icon: CalendarClock, title: "Papers expire", text: "Insurance, road licence and inspection dates slip by, and the truck is stopped at a checkpoint." },
  { icon: Route, title: "Dispatch from memory", text: "Which truck is free on Friday? Which driver knows the Tunduma route? It lives in one person's head." },
];

const SOLUTIONS = [
  "Drivers update from the road, so you stop chasing them",
  "Every cost has a receipt photo and an approval",
  "Profit per truck and per trip, calculated for you",
  "Invoices, payments and overdue money in one list",
  "Expiring papers flagged before the checkpoint",
  "Dispatch suggestions that explain themselves",
];

const STEPS = [
  { icon: Building2, title: "Create your company", text: "Sign up, name your company and choose your currency. Your data is private to you from the first minute." },
  { icon: Truck, title: "Add trucks and your team", text: "Truck profiles with paper expiry dates. Invite finance, operations and drivers, each with the right role." },
  { icon: Route, title: "Run every trip", text: "Create trips and assign trucks and drivers from the dispatch board. Drivers update from the road." },
  { icon: TrendingUp, title: "See the money", text: "Revenue, costs and profit per truck, per trip and per period. Invoices, payments and what is still owed." },
];

const FEATURES = [
  { icon: Truck, title: "Fleet management", text: "Every truck's profile, VIN, odometer, ownership, and insurance, road licence and inspection expiry dates." },
  { icon: ClipboardList, title: "Trips", text: "Trip references (HL-2026-0001), customers, cargo weight, expected arrival and an 8-stage workflow." },
  { icon: Route, title: "Dispatch board", text: "Trips that need a truck or driver, with suggestions that explain themselves: free on the dates, capacity, route experience, valid papers." },
  { icon: Smartphone, title: "Driver app", text: "Start, arrive, deliver with a photo of the signed note. Works offline and sends when the signal returns." },
  { icon: Fuel, title: "Fuel intelligence", text: "Kilometres per litre for every truck, compared with its own usual figure. Warnings for fuel waste, high prices and odd fills, with the receipts behind them." },
  { icon: Wrench, title: "Maintenance & repairs", text: "Service records with reminders. Each repair's cost flows into expenses once, automatically." },
  { icon: Receipt, title: "Invoices & payments", text: "Invoice from trips, record partial payments, track overdue money, print invoices, handle foreign currency." },
  { icon: LayoutDashboard, title: "Executive overview", text: "Revenue, profit and margin, profit by truck and route, per-km economics, fleet use. Every metric has a written definition." },
  { icon: BellRing, title: "Alerts & daily briefing", text: "A morning list of what to do first: driver problems, trips without a truck, expired papers, overdue invoices." },
  { icon: Link2, title: "Customer tracking links", text: "Send customers a link to follow their shipment. Route, status and last checkpoint; no prices, no login." },
  { icon: Users, title: "Team & roles", text: "Owner, admin, finance, operations, driver and viewer. Invitations, and an activity log of every change." },
  { icon: Globe2, title: "Global intelligence", text: "Logistics news, exchange rates, weather on your routes and a learning centre, each with its source and date." },
];

const ROLES = [
  { icon: Briefcase, who: "Owners", gets: "Know which trucks make money, what you're owed, and what needs attention today, without calling anyone." },
  { icon: FileSpreadsheet, who: "Finance", gets: "Expenses with receipts, approvals, invoices, partial payments and foreign currency, adding up to the cent." },
  { icon: Route, who: "Operations", gets: "See every truck and driver that's free, assign trips with clear suggestions, and follow trips on the road." },
  { icon: Smartphone, who: "Drivers", gets: "One simple screen in Kiswahili or English. Report by voice, send receipts by photo, never see the money." },
  { icon: MapPinned, who: "Your customers", gets: "A tracking link for every shipment, so they stop calling you to ask where their cargo is." },
];

const INTEL = [
  { icon: Newspaper, title: "News that matters", text: "From The Loadstar, Splash247, gCaptain, Supply Chain Dive and East African sites. Every item dated and linked." },
  { icon: CircleDollarSign, title: "Exchange rates", text: "Daily rates against your company currency, clearly labelled as reference rates, not bank rates." },
  { icon: CloudSun, title: "Weather on your routes", text: "Forecasts for cities on trips leaving in the next three days, with heavy-rain and wind flags." },
  { icon: BookOpen, title: "Learn logistics", text: "11 plain-language lessons, and Explain this to me for any term or headline." },
];

const TRUST = [
  { icon: Lock, title: "Your company only", text: "Row-level security in the database keeps every company's data separate." },
  { icon: ShieldCheck, title: "Roles that mean something", text: "Drivers never see prices, invoices or other drivers. Viewers can only look." },
  { icon: Bot, title: "AI asks before it acts", text: "Horrick AI prepares changes and waits for a person to confirm. Every AI action is logged." },
  { icon: BadgeCheck, title: "Nothing lost by accident", text: "Records are archived, not destroyed, and the activity log shows who changed what and when." },
];

const ROADMAP = [
  {
    label: "Live now",
    tone: "live",
    items: [
      "Fleet, trips, drivers and customers",
      "Dispatch board with suggestions",
      "Driver app, offline, English & Kiswahili",
      "Fuel, expenses and driver cost approvals",
      "Fuel intelligence: km per litre and fuel warnings",
      "Tanker checks: litres loaded against litres delivered",
      "Money reports: profit & loss, cash flow, who owes you",
      "Driver scorecards and documents with expiry alerts",
      "Reports centre: download everything as spreadsheets",
      "Maintenance, invoices and payments",
      "Executive overview and daily briefing",
      "Horrick AI by text and voice",
      "Alerts and customer tracking links",
      "Global intelligence centre",
    ],
  },
  {
    label: "Coming next",
    tone: "next",
    items: [
      "Reading receipts and delivery notes from photos",
      "SMS, WhatsApp and email alerts",
      "Mobile money and card payments",
    ],
  },
  {
    label: "On the horizon",
    tone: "later",
    items: [
      "Maps and route planning",
      "Live GPS from real trackers",
      "Customer portal and subscription plans",
      "Forecasts, once there's enough history",
    ],
  },
] as const;

const FAQ = [
  {
    q: "What is Horrick Logistics?",
    a: "Software that runs a trucking company in one place: trucks, trips, drivers, fuel and expenses, maintenance, invoices and profit. It includes Horrick AI, an assistant you can talk to in English or Kiswahili, and a phone app for drivers.",
  },
  {
    q: "Who is it for?",
    a: "Trucking and transport companies of any size, from an owner with a few trucks to a fleet with dispatchers and a finance team. It started in Tanzania and East Africa, and any company in any country can sign up.",
  },
  {
    q: "What problems does it solve?",
    a: "It replaces phone calls, notebooks and scattered spreadsheets. You see where every trip stands, what every truck earned and cost, which invoices are unpaid, which papers are expiring, and what needs attention today.",
  },
  {
    q: "Do my drivers need a smartphone?",
    a: "Yes, any Android phone or iPhone with a browser. There is nothing to install from an app store. The driver app works offline and sends updates once the signal returns, and photos are shrunk so they send on a weak connection.",
  },
  {
    q: "Can drivers see prices or what customers pay?",
    a: "No. Drivers only see their own trip: route, truck, cargo and office instructions. Prices, invoices, customers and other drivers are blocked in the database, not just hidden on screen.",
  },
  {
    q: "Does Horrick AI change things on its own?",
    a: "Never. It prepares a change, shows it to you, and only saves it when a person confirms by tapping or saying “yes” or “ndiyo”. Owners and admins can review every action it has prepared.",
  },
  {
    q: "Does it work in Kiswahili?",
    a: "Yes. The driver app and Horrick AI work in Kiswahili and English. The office screens offer six languages (English, Kiswahili, French, Arabic, Chinese and Portuguese), with translation still being completed.",
  },
  {
    q: "Do I need GPS trackers?",
    a: "No. Drivers send location updates from the app. Live GPS from real trackers is on the roadmap; we will only show positions that come from a real device, and old positions will be marked as old.",
  },
  {
    q: "Which currencies does it handle?",
    a: "Your company chooses its currency, for example Tanzanian shillings. Invoices and payments can be in foreign currency with an exchange rate, and all money is calculated to the cent.",
  },
  {
    q: "Is my data safe?",
    a: "Each company's data is separated by the database itself, every role has limits, records are archived rather than deleted, and an activity log records every change. Delivery and receipt photos are kept in private storage.",
  },
  {
    q: "How much does it cost?",
    a: "Subscription plans (Starter, Growth and Enterprise) are being prepared. You can create your company and start setting it up today.",
  },
  {
    q: "How do I get started?",
    a: "Create your company, add your trucks, then invite your drivers with one tap; they get a message ready to send on WhatsApp. When they sign up with that email, they land straight in the driver app with their trips.",
  },
];

const TICKER = [
  "Fleet profiles",
  "8-stage trips",
  "Dispatch suggestions",
  "Offline driver app",
  "Receipt photos",
  "Cost approvals",
  "Invoices & payments",
  "Profit per truck",
  "Daily briefing",
  "Voice in Kiswahili",
  "Tracking links",
  "Route weather",
  "Logistics news",
  "Exchange rates",
];

const FACTS = [
  ["8", "trip stages, draft to delivered"],
  ["6", "team roles with real limits"],
  ["6", "interface languages"],
  ["13", "expense categories"],
];

/* ───────────────────────── Pieces ───────────────────────── */

const STARS = Array.from({ length: 40 }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 53) % 80,
  d: (i % 7) * 0.45,
  s: i % 5 === 0 ? 2 : 1,
}));

function Stars() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {STARS.map((st, i) => (
        <span
          key={i}
          className="twinkle absolute rounded-full bg-white"
          style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, animationDelay: `${st.d}s` }}
        />
      ))}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.28em] text-[#7dd3fc] uppercase">
      <span className="h-px w-6 bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" />
      {children}
    </p>
  );
}

function Heading({ label, title, sub, center }: { label: string; title: React.ReactNode; sub?: string; center?: boolean }) {
  return (
    <Reveal className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <SectionLabel>{label}</SectionLabel>
      <h2 className="font-display text-[32px] leading-[1.08] font-semibold sm:text-[44px]">{title}</h2>
      {sub && <p className="mt-4 text-[16px] leading-relaxed text-white/55">{sub}</p>}
    </Reveal>
  );
}

function Grad({ children }: { children: React.ReactNode }) {
  return <span className="bg-gradient-to-r from-[#7da0ff] via-[#4d7cff] to-[#22d3ee] bg-clip-text text-transparent">{children}</span>;
}

function Card({ icon: Icon, title, text, tint = "blue" }: { icon: typeof Truck; title: string; text: string; tint?: "blue" | "cyan" | "red" }) {
  const tints = {
    blue: "border-white/[0.08] from-white/[0.05] to-white/[0.01] hover:border-[#4d7cff]/40 [&_.ic]:bg-[#4d7cff]/10 [&_.ic]:text-[#94b0ff]",
    cyan: "border-white/[0.08] from-[#22d3ee]/[0.06] to-transparent hover:border-[#22d3ee]/40 [&_.ic]:bg-[#22d3ee]/10 [&_.ic]:text-[#22d3ee]",
    red: "border-[#f0736a]/15 from-[#f0736a]/[0.06] to-transparent [&_.ic]:bg-[#f0736a]/10 [&_.ic]:text-[#f0736a]",
  };
  return (
    <div className={`spot group relative h-full overflow-hidden rounded-2xl border bg-gradient-to-b p-5 transition duration-300 hover:-translate-y-1 ${tints[tint]}`}>
      <div className="pointer-events-none absolute -top-16 -right-16 size-32 rounded-full bg-[#4d7cff]/0 blur-2xl transition group-hover:bg-[#4d7cff]/20" aria-hidden />
      <span className="ic grid size-10 place-items-center rounded-xl">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-white/50">{text}</p>
    </div>
  );
}

/** Floating example cards around the globe. Labelled as examples; not live data. */
function FloatingCards() {
  const cards = [
    { pos: "top-[6%] -left-2 lg:-left-10", delay: "-1s", icon: Truck, tone: "bg-[#4d7cff]/20 text-[#94b0ff]", t: "Trip HL-2026-0001", d: "In transit · Morogoro" },
    { pos: "top-[44%] -right-2 lg:-right-8", delay: "-3s", icon: Check, tone: "bg-[#3fb47f]/20 text-[#3fb47f]", t: "Delivered", d: "Signed note photo attached" },
    { pos: "bottom-[8%] left-[2%]", delay: "-5s", icon: Fuel, tone: "bg-[#e3a447]/20 text-[#e3a447]", t: "Fuel receipt", d: "Waiting for approval" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 hidden sm:block" aria-hidden>
      {cards.map(({ pos, delay, icon: Icon, tone, t, d }) => (
        <div key={t} className={`float absolute ${pos}`} style={{ animationDelay: delay }}>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0b1222]/75 px-3.5 py-2.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md">
            <span className={`grid size-8 place-items-center rounded-lg ${tone}`}>
              <Icon className="size-4" />
            </span>
            <div>
              <p className="text-[12px] font-semibold">{t}</p>
              <p className="text-[11px] text-white/55">{d}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A two-lane highway with trucks driving across: decoration only. */
function Highway() {
  const lanes = [
    { top: "30%", trucks: [{ dur: 18, delay: 0 }, { dur: 18, delay: -9 }], dir: 1 },
    { top: "66%", trucks: [{ dur: 24, delay: -4 }, { dur: 24, delay: -16 }], dir: -1 },
  ];
  return (
    <div className="relative h-28 overflow-hidden border-y border-white/[0.06] bg-gradient-to-b from-[#060b1a] to-[#030712]" aria-hidden>
      <div className="road-lines absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2" />
      {lanes.map((lane, li) =>
        lane.trucks.map((t, ti) => (
          <div
            key={`${li}-${ti}`}
            className="drive absolute left-0"
            style={{
              top: lane.top,
              animationDuration: `${t.dur}s`,
              animationDelay: `${t.delay}s`,
              animationDirection: lane.dir === 1 ? "normal" : "reverse",
            }}
          >
            <div className="relative -translate-y-1/2">
              <div
                className={`absolute top-1/2 h-px w-16 -translate-y-1/2 bg-gradient-to-r ${lane.dir === 1 ? "right-full from-transparent to-[#22d3ee]/60" : "left-full from-[#4d7cff]/60 to-transparent"}`}
              />
              <Truck className={`size-7 text-[#94b0ff] drop-shadow-[0_0_8px_rgba(77,124,255,0.8)] ${lane.dir === 1 ? "" : "-scale-x-100"}`} />
            </div>
          </div>
        )),
      )}
      <p className="absolute right-4 bottom-2 text-[10px] tracking-[0.3em] text-white/25 uppercase max-sm:hidden">
        Dar es Salaam · Dubai · Shanghai · Rotterdam · New York · São Paulo
      </p>
    </div>
  );
}

function Ticker() {
  const row = [...TICKER, ...TICKER];
  return (
    <div className="relative overflow-hidden py-5 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]" aria-hidden>
      <div className="marquee flex w-max gap-3">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 text-[13px] whitespace-nowrap text-white/65">
            <Sparkles className="size-3.5 text-[#22d3ee]" />
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

function FounderPhoto() {
  return (
    <div className="relative mx-auto h-[300px] w-[225px] shrink-0 sm:h-[360px] sm:w-[270px]">
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-[#4d7cff]/30 via-transparent to-[#22d3ee]/25 blur-2xl" aria-hidden />
      <div className="glow-border relative size-full rounded-[1.75rem] p-[2px]">
        <div className="size-full overflow-hidden rounded-[calc(1.75rem-2px)] bg-gradient-to-br from-[#0e1730] to-[#060b1a]">
          {FOUNDER_PHOTO ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={FOUNDER_PHOTO} alt={`${FOUNDER_NAME}, founder of Horrick Logistics`} className="size-full object-cover object-[50%_40%] transition duration-700 hover:scale-[1.03]" />
          ) : (
            <div className="grid size-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(77,124,255,0.35),transparent_60%)]">
              <span className="font-display text-6xl font-semibold text-white/90">HC</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

const NAV = [
  ["Product", "#platform"],
  ["How it works", "#how"],
  ["Roadmap", "#roadmap"],
  ["FAQ", "#faq"],
];

export function Landing() {
  const year = new Date().getFullYear();

  return (
    <div className="dark min-h-screen overflow-x-clip bg-[#030712] text-white">
      {/* ── Nav ── */}
      <Spotlight />
      <header className="landing-nav sticky top-0 z-40 border-b backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="Horrick Logistics home">
            <RoadMark />
          </Link>
          <div className="hidden items-center gap-6 text-sm text-white/60 lg:flex">
            {NAV.map(([t, h]) => (
              <a key={h} href={h} className="relative transition after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-[#22d3ee] after:transition hover:text-white hover:after:scale-x-100">
                {t}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm text-white/70 transition hover:text-white">
              Sign in
            </Link>
            <Link href="/login?mode=signup" className="brand-gradient btn-sheen max-sm:hidden rounded-lg px-3.5 py-2 text-sm font-medium text-white shadow-glow transition hover:brightness-110 sm:px-4">
              Get started
            </Link>
          </div>
        </nav>
      </header>

      {/* ── Hero ── */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_30%,black_10%,transparent_70%)]" aria-hidden />
        <div className="drift pointer-events-none absolute -top-40 left-1/3 size-[680px] rounded-full bg-[#4d7cff]/20 blur-[130px]" aria-hidden />
        <div className="drift pointer-events-none absolute top-40 -right-40 size-[460px] rounded-full bg-[#22d3ee]/10 blur-[110px]" style={{ animationDelay: "-7s" }} aria-hidden />
        <Stars />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-24 lg:pb-14">
          <div className="rise">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/75 backdrop-blur">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#22d3ee] opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-[#22d3ee]" />
              </span>
              Built in Tanzania · Made for the world
            </p>
            <h1 className="font-display text-[42px] leading-[1.0] font-semibold sm:text-[60px] lg:text-[68px]">
              Run your trucking company <Grad>by just telling it.</Grad>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/60">
              Horrick Logistics is the AI operating system for transport companies. Say it, type it or snap a receipt, and Horrick AI does the paperwork: trips, fuel, drivers, invoices and profit, in English or Kiswahili. You just confirm.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/login?mode=signup"
                className="brand-gradient btn-sheen group inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white shadow-glow transition hover:brightness-110"
              >
                Create your company
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </Link>
              <a href="#preview" className="group inline-flex items-center gap-2 rounded-xl px-3 py-3 text-[15px] font-medium text-white/75 transition hover:text-white">
                See it in action
                <ArrowRight className="size-4 rotate-90 transition group-hover:translate-y-0.5" />
              </a>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/50">
              {["Speak, type or snap a receipt", "English & Kiswahili", "Offline driver app"].map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check className="size-4 text-[#22d3ee]" />
                  {x}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-[520px]">
            <div className="pointer-events-none absolute inset-[12%] rounded-full bg-[#4d7cff]/25 blur-[80px]" aria-hidden />
            <GlobeMap className="relative w-full" />
            <FloatingCards />
            <p className="mt-1 text-center text-[11px] tracking-wide text-white/30">Global trade hubs and corridors · example updates</p>
          </div>
        </div>

        <div id="preview" className="relative mx-auto max-w-5xl scroll-mt-24 px-4 pb-6 sm:px-6">
          <Reveal>
            <p className="mb-4 text-center text-[13px] text-white/45">A look inside · tap a tab</p>
            <HeroPreview />
          </Reveal>
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <Ticker />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 pt-4 pb-16 sm:px-6">
          <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02] sm:grid-cols-4">
            {FACTS.map(([n, t], i) => (
              <Reveal
                key={t}
                delay={i * 80}
                className={`border-white/[0.06] p-5 text-center ${i < 2 ? "max-sm:border-b" : ""} ${i % 2 === 0 ? "max-sm:border-r" : ""} ${i < 3 ? "sm:border-r" : ""}`}
              >
                <p className="font-display bg-gradient-to-b from-white to-white/60 bg-clip-text text-4xl font-semibold text-transparent">{n}</p>
                <p className="mt-1 text-[12px] text-white/45">{t}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <Highway />

      {/* ── Problem & solution ── */}
      <section id="problem" className="relative scroll-mt-20 py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading
            label="The problem"
            title={
              <>
                Trucking runs on phone calls, notebooks and <Grad>guesswork.</Grad>
              </>
            }
            sub="Trucks move the economy, yet most transport companies are still managed from WhatsApp threads and paper. Money leaks out in ways nobody can see."
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PROBLEMS.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 90}>
                <Card {...p} tint="red" />
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-10">
            <div className="glow-border relative overflow-hidden rounded-3xl p-[1px]">
              <div className="relative rounded-[calc(1.5rem-1px)] bg-gradient-to-br from-[#0e1730] to-[#050914] p-7 sm:p-10">
                <div className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-[#22d3ee]/15 blur-3xl" aria-hidden />
                <div className="relative grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
                  <div>
                    <SectionLabel>The solution</SectionLabel>
                    <h3 className="font-display text-[28px] leading-tight font-semibold sm:text-[34px]">One system that knows every truck, every trip and every shilling.</h3>
                  </div>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {SOLUTIONS.map((x) => (
                      <li key={x} className="flex gap-2.5 text-sm text-white/75">
                        <Check className="mt-0.5 size-4 shrink-0 text-[#22d3ee]" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading label="How it works" title="Up and running in four steps." sub="No installation and no hardware. Everything runs in the browser, on a computer or a phone." center />
          <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-6">
            <li className="pointer-events-none absolute top-6 right-[12%] left-[12%] hidden md:block" aria-hidden>
              <div className="road-lines h-[2px] w-full opacity-60" />
            </li>
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <Reveal as="li" key={title} delay={i * 120} className="relative text-center">
                <span className="brand-gradient relative mx-auto grid size-12 place-items-center rounded-2xl text-white shadow-glow">
                  <Icon className="size-5" />
                  <span className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full border border-white/20 bg-[#030712] text-[10px] font-semibold">{i + 1}</span>
                </span>
                <h3 className="mt-5 font-semibold">{title}</h3>
                <p className="mx-auto mt-1.5 max-w-[240px] text-sm leading-relaxed text-white/50">{text}</p>
              </Reveal>
            ))}
          </ol>

          <Reveal className="mt-16">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6">
              <p className="mb-4 text-xs font-medium tracking-wide text-white/45">Every trip, from first call to signed delivery note</p>
              <ol className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {["Draft", "Planned", "Assigned", "Ready", "In transit", "Delivered"].map((s, i, all) => (
                  <li key={s}>
                    <div className="h-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-1 rounded-full bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" style={{ width: `${((i + 1) / all.length) * 100}%` }} />
                    </div>
                    <p className="mt-2.5 text-[13px] font-medium text-white/85">{s}</p>
                    <p className="text-[11px] text-white/35">Stage {i + 1}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-[12px] text-white/35">Plus “Delayed” and “Cancelled” when plans change.</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Platform ── */}
      <section id="platform" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading
            label="The platform"
            title={
              <>
                Everything a transport company needs, <Grad>connected.</Grad>
              </>
            }
            sub="Each module talks to the others, so a delivered trip, its fuel, its repairs and its invoice tell one story, and the profit adds up on its own."
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 90}>
                <Card {...f} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Horrick AI ── */}
      <section id="ai" className="relative scroll-mt-20 overflow-hidden border-t border-white/[0.06] py-20 lg:py-28">
        <div className="drift pointer-events-none absolute top-1/2 -left-40 size-[520px] -translate-y-1/2 rounded-full bg-[#4d7cff]/15 blur-[120px]" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <Heading
              label="Horrick AI"
              title={
                <>
                  Stop typing. <Grad>Start telling.</Grad>
                </>
              }
              sub="Horrick AI is the fastest way to do anything in the app. One sentence, by voice or text, in English or Kiswahili, and it fills in the forms for you. Hours of data entry become seconds."
            />
            <Reveal>
              <ul className="mt-7 space-y-3 text-sm text-white/70">
                {[
                  "Set up your whole fleet in a two-minute conversation",
                  "Snap a fuel receipt and it becomes an expense",
                  "One sentence can log fuel, start a trip and assign a driver",
                  "Ask anything: profit per truck, who owes you, which driver is free",
                  "Drivers just speak from the road, hands-free",
                  "Nothing is saved until you confirm, and every AI action is logged",
                ].map((x) => (
                  <li key={x} className="flex gap-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#22d3ee]" />
                    {x}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>

          <Reveal>
            <div className="glow-border relative rounded-3xl p-[1px] shadow-[0_30px_80px_-30px_rgba(77,124,255,0.55)]">
              <div className="rounded-[calc(1.5rem-1px)] bg-gradient-to-b from-[#0e1730] to-[#060b1a] p-5 sm:p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span className="brand-gradient grid size-7 place-items-center rounded-lg">
                      <Bot className="size-4" />
                    </span>
                    Horrick AI
                  </div>
                  <span className="text-[11px] text-white/35">Example</span>
                </div>
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#2f5bff] px-4 py-3 text-[15px]">
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] text-white/70">
                    <Mic className="size-3" /> Driver, by voice
                    <span className="ml-1 flex h-3 items-end gap-[2px]" aria-hidden>
                      {[0, 1, 2, 3, 4].map((b) => (
                        <span key={b} className="voice-bar w-[2px] rounded-full bg-white/80" style={{ animationDelay: `${b * 0.12}s` }} />
                      ))}
                    </span>
                  </p>
                  “Nimefika Morogoro, gari linahitaji tairi.”
                </div>
                <div className="mt-4 max-w-[92%] rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/80">
                  I’ve prepared two updates for your trip:
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2">
                      <MapPinned className="size-4 text-[#22d3ee]" /> Location update: Morogoro
                    </div>
                    <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2">
                      <BellRing className="size-4 text-[#e3a447]" /> Problem report: tyre
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <span className="brand-gradient rounded-lg px-3 py-1.5 text-xs font-semibold text-white">Confirm · Ndiyo</span>
                    <span className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">Cancel</span>
                  </div>
                </div>
                <div className="mt-4 ml-auto max-w-[80%] rounded-2xl rounded-br-md bg-white/[0.07] px-4 py-3 text-sm text-white/80">
                  <p className="mb-1 text-[11px] text-white/45">Owner</p>
                  Which trucks made the most profit this month?
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Drivers ── */}
      <section id="drivers" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
          <Reveal className="order-2 lg:order-1">
            <div className="float relative mx-auto w-[270px] rounded-[2.6rem] border border-white/15 bg-[#0b1222] p-3 shadow-[0_40px_90px_-30px_rgba(34,211,238,0.35)]">
              <div className="mx-auto mb-3 h-5 w-24 rounded-full bg-black/60" />
              <div className="space-y-3 rounded-[2rem] bg-[#050914] p-4">
                <p className="text-[11px] text-white/40">Safari ya leo · Today’s trip</p>
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                  <p className="text-sm font-semibold">Dar es Salaam → Mbeya</p>
                  <p className="mt-0.5 text-[11px] text-white/45">Example route · cargo and instructions from the office</p>
                </div>
                {(
                  [
                    ["Anza safari", "Start trip", true],
                    ["Nimefika", "I’ve arrived", true],
                    ["Imefikishwa", "Delivered + photo", false],
                  ] as const
                ).map(([sw, en, done]) => (
                  <div key={sw} className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${done ? "bg-[#4d7cff]/15 text-white" : "brand-gradient font-semibold"}`}>
                    <span>
                      {sw} <span className="text-[11px] opacity-60">· {en}</span>
                    </span>
                    {done ? <Check className="size-4 text-[#22d3ee]" /> : <ArrowRight className="size-4" />}
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="rounded-lg border border-white/10 px-2 py-2 text-center text-white/60">Mafuta · Fuel</div>
                  <div className="rounded-lg border border-white/10 px-2 py-2 text-center text-white/60">Tatizo · Problem</div>
                </div>
              </div>
            </div>
          </Reveal>

          <div className="order-1 lg:order-2">
            <Heading
              label="For drivers"
              title="Made for the road, not the office."
              sub="Big buttons, Kiswahili first, and it keeps working on the highway when the signal drops. Proof of delivery and receipts arrive as photos, not phone calls."
            />
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                { Icon: WifiOff, t: "Works offline", d: "Updates wait on the phone and send once, when the connection returns." },
                { Icon: Receipt, t: "Receipts by photo", d: "Fuel and costs with the odometer reading, waiting for approval." },
                { Icon: BellRing, t: "Report problems", d: "Breakdown, tyre, accident, police, border, weather, fuel, medical." },
                { Icon: Lock, t: "No prices shown", d: "Drivers see their job, never the money or other drivers." },
              ].map(({ Icon, t, d }, i) => (
                <Reveal key={t} delay={i * 80}>
                  <div className="h-full rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                    <Icon className="size-5 text-[#94b0ff]" />
                    <p className="mt-2.5 text-sm font-semibold">{t}</p>
                    <p className="mt-1 text-[13px] text-white/50">{d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Who it's for ── */}
      <section className="relative border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading label="Who it's for" title="One system, the right screen for everyone." sub="Each person sees what their job needs, and nothing they shouldn't." />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ROLES.map(({ icon, who, gets }, i) => (
              <Reveal key={who} delay={i * 80}>
                <Card icon={icon} title={who} text={gets} tint="cyan" />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Intelligence ── */}
      <section className="relative overflow-hidden border-t border-white/[0.06] py-20 lg:py-28">
        <div className="pointer-events-none absolute top-10 -right-40 size-[480px] rounded-full bg-[#22d3ee]/10 blur-[120px]" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <Heading
            label="Horrick Global Intelligence"
            title={
              <>
                See the industry, <Grad>not just your yard.</Grad>
              </>
            }
            sub="A logistics briefing built into the app. Every item shows its source and date, and anything that isn't connected yet says so."
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INTEL.map((f, i) => (
              <Reveal key={f.title} delay={i * 80}>
                <Card {...f} tint="cyan" />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trust ── */}
      <section className="border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading label="Security & control" title="Your numbers stay yours." />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((f, i) => (
              <Reveal key={f.title} delay={i * 80}>
                <Card {...f} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Roadmap ── */}
      <section id="roadmap" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Heading
            label="Roadmap"
            title={
              <>
                Where we are, and <Grad>where we’re going.</Grad>
              </>
            }
            sub="We only call a feature live when it really works. Here is what you can use today, and what we're building next."
          />
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {ROADMAP.map((col, ci) => (
              <Reveal key={col.label} delay={ci * 120}>
                <div
                  className={`h-full rounded-2xl border p-6 ${col.tone === "live" ? "border-[#3fb47f]/30 bg-[#3fb47f]/[0.05]" : col.tone === "next" ? "border-[#4d7cff]/30 bg-[#4d7cff]/[0.05]" : "border-white/[0.08] bg-white/[0.02]"}`}
                >
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {col.tone === "live" ? (
                      <span className="relative flex size-2">
                        <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#3fb47f] opacity-60" />
                        <span className="relative inline-flex size-2 rounded-full bg-[#3fb47f]" />
                      </span>
                    ) : col.tone === "next" ? (
                      <Gauge className="size-4 text-[#94b0ff]" />
                    ) : (
                      <Satellite className="size-4 text-white/50" />
                    )}
                    {col.label}
                  </p>
                  <ul className="mt-4 space-y-2.5">
                    {col.items.map((it) => (
                      <li key={it} className="flex gap-2.5 text-sm text-white/70">
                        {col.tone === "live" ? (
                          <Check className="mt-0.5 size-4 shrink-0 text-[#3fb47f]" />
                        ) : (
                          <span className={`mt-[7px] size-1.5 shrink-0 rounded-full ${col.tone === "next" ? "bg-[#94b0ff]" : "bg-white/30"}`} />
                        )}
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Founder ── */}
      <section id="founder" className="relative scroll-mt-20 overflow-hidden border-t border-white/[0.06] py-20 lg:py-28">
        <div className="pointer-events-none absolute -right-40 bottom-0 size-[520px] rounded-full bg-[#22d3ee]/10 blur-[120px]" aria-hidden />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
          <Reveal>
            <div className="flex flex-col items-center gap-10 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.01] p-8 sm:p-12 md:flex-row md:items-center">
              <FounderPhoto />
              <div className="text-center md:text-left">
                <SectionLabel>Meet the founder</SectionLabel>
                <blockquote className="font-display text-2xl leading-snug font-medium text-white/90 sm:text-[28px]">
                  “Trucks move East Africa’s economy. The companies that run them deserve tools as serious as the work they do.”
                </blockquote>
                <p className="mt-6 font-semibold">{FOUNDER_NAME}</p>
                <p className="text-sm text-[#7dd3fc]">Founder, Horrick Logistics</p>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/55">
                  Horrick Logistics started in Tanzania with one goal: give transporters a single place to see every truck, every trip and every shilling, and grow from East Africa to the world.
                </p>
              </div>
            </div>
          </Reveal>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Target, t: "Mission", d: "Give every transport company, big or small, the tools to run on facts instead of phone calls." },
              { icon: Globe2, t: "Vision", d: "The operating system for logistics, built in Africa and used around the world." },
              { icon: Scale, t: "Principle", d: "No fake data. Every number has a definition, every source has a date, and every AI change needs a yes." },
            ].map(({ icon, t, d }, i) => (
              <Reveal key={t} delay={i * 90}>
                <Card icon={icon} title={t} text={d} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section id="faq" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Heading label="FAQ" title="Questions, answered." center />
          <div className="mt-12 space-y-3">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] transition open:border-[#4d7cff]/35 open:bg-[#4d7cff]/[0.05]">
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-[15px] font-medium">
                  {q}
                  <Plus className="size-4 shrink-0 text-white/50 transition group-open:rotate-45 group-open:text-[#22d3ee]" />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-white/60">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative overflow-hidden border-t border-white/[0.06] py-24 lg:py-32">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_50%,black_10%,transparent_65%)]" aria-hidden />
        <div className="drift pointer-events-none absolute top-1/4 left-1/4 size-[560px] rounded-full bg-[#4d7cff]/20 blur-[130px]" aria-hidden />
        <Reveal className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="font-display text-[34px] leading-[1.06] font-semibold sm:text-[54px]">
            Put your fleet on <Grad>one screen</Grad> today.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-white/55">Create your company, add your trucks and invite your team and drivers. It takes minutes.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?mode=signup"
              className="brand-gradient btn-sheen group inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-[15px] font-semibold text-white shadow-glow transition hover:brightness-110"
            >
              Get started
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            <Link href="/login" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3.5 text-[15px] font-medium text-white/90 transition hover:bg-white/[0.08]">
              Sign in
            </Link>
          </div>
        </Reveal>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <RoadMark />
            <p className="mt-4 max-w-xs text-sm text-white/45">The AI operating system for trucking and transport companies. Built in Tanzania, made for the world.</p>
          </div>
          {[
            { h: "Product", l: [["Platform", "#platform"], ["Horrick AI", "#ai"], ["Driver app", "#drivers"], ["Roadmap", "#roadmap"]] },
            { h: "Company", l: [["Why Horrick", "#problem"], ["How it works", "#how"], ["Founder", "#founder"], ["FAQ", "#faq"]] },
            { h: "Account", l: [["Create your company", "/login?mode=signup"], ["Sign in", "/login"]] },
          ].map((col) => (
            <div key={col.h}>
              <p className="text-xs font-semibold tracking-[0.2em] text-white/35 uppercase">{col.h}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {col.l.map(([t, href]) => (
                  <li key={t}>
                    <a href={href} className="text-white/60 transition hover:text-white">
                      {t}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-white/[0.06]">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-white/35 sm:flex-row sm:px-6">
            <p>© {year} Horrick Logistics. All rights reserved.</p>
            <p className="flex items-center gap-1.5">
              <MapPin className="size-3.5" /> Dar es Salaam, Tanzania
            </p>
          </div>
        </div>
      </footer>

      {/* Phones: one clear action, always in reach */}
      <div className="mobile-cta fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#030712]/85 p-3 backdrop-blur-xl sm:hidden">
        <Link href="/login?mode=signup" className="brand-gradient btn-sheen flex items-center justify-center gap-2 rounded-xl py-3 text-[15px] font-semibold text-white shadow-glow">
          Create your company <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="h-20 sm:hidden" aria-hidden />
    </div>
  );
}
