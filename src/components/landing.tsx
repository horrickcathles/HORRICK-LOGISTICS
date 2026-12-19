/**
 * Public landing page, shown at "/" to visitors who aren't signed in.
 * Everything described here is a feature that works today (see docs/roadmap).
 * No invented customers, numbers or testimonials.
 */
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Bot,
  Check,
  Fuel,
  Globe2,
  LayoutDashboard,
  Lock,
  MapPinned,
  Mic,
  Receipt,
  Route,
  ShieldCheck,
  Smartphone,
  Truck,
  WifiOff,
} from "lucide-react";
import { GlobeMap } from "@/components/globe-map";
import { RoadMark } from "@/components/road-mark";

/**
 * Founder photo: put the image at /public/founder.jpg and set this to "/founder.jpg".
 * Until then the founder card shows initials.
 */
const FOUNDER_PHOTO: string | null = null;
const FOUNDER_NAME = "Horrick Cathles";

const FEATURES = [
  { icon: Truck, title: "Fleet & trips", text: "Every truck's profile, papers and history. Trips with references, cargo and an 8-stage workflow from draft to delivered." },
  { icon: Route, title: "Dispatch board", text: "Trips that still need a truck or driver, with suggestions that explain themselves: free on the dates, capacity, route experience, valid papers." },
  { icon: Smartphone, title: "Driver app", text: "Mobile-first, English and Kiswahili. Start, arrive, deliver with a photo of the signed note. Works offline and sends when signal returns." },
  { icon: Fuel, title: "Fuel & expenses", text: "Drivers send fuel and costs with receipt photo and odometer. Nothing counts until the office approves it." },
  { icon: Receipt, title: "Invoices & payments", text: "Invoice customers, record payments, track what is still owed. Foreign currency handled to the cent." },
  { icon: LayoutDashboard, title: "Executive overview", text: "Revenue, costs and profit per truck and per period, every metric with a written definition, plus a daily briefing of what to do first." },
  { icon: BellRing, title: "Alerts & tracking links", text: "The right people hear about starts, deliveries and problems. Customers follow their shipment by link, without prices or a login." },
  { icon: Globe2, title: "Global intelligence", text: "Dated logistics news, exchange rates and route weather, each with its source. Sources that fail are shown as failing." },
];

const STAGES = ["Draft", "Planned", "Assigned", "Ready", "In transit", "Delivered"];

const TRUST = [
  { icon: Lock, title: "Your company only", text: "Row-level security keeps each company's data separate inside the database." },
  { icon: ShieldCheck, title: "Roles that mean something", text: "Owner, admin, finance, operations, driver, viewer. Drivers never see prices or invoices." },
  { icon: Bot, title: "AI asks before it acts", text: "Horrick AI prepares changes and waits for your confirm. Every action is logged." },
  { icon: Check, title: "Nothing deleted by accident", text: "Records are archived, not destroyed, and an audit log shows who changed what." },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.28em] text-[#7dd3fc] uppercase">
      <span className="h-px w-6 bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" />
      {children}
    </p>
  );
}

function FounderPhoto() {
  return (
    <div className="relative mx-auto size-56 shrink-0 sm:size-64">
      <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-[#4d7cff]/40 via-transparent to-[#22d3ee]/30 blur-2xl" aria-hidden />
      <div className="relative size-full overflow-hidden rounded-[1.75rem] border border-white/15 bg-gradient-to-br from-[#0e1730] to-[#060b1a] p-1.5">
        {FOUNDER_PHOTO ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={FOUNDER_PHOTO} alt={`${FOUNDER_NAME}, founder of Horrick Logistics`} className="size-full rounded-[1.4rem] object-cover" />
        ) : (
          <div className="grid size-full place-items-center rounded-[1.4rem] bg-[radial-gradient(circle_at_30%_20%,rgba(77,124,255,0.35),transparent_60%)]">
            <span className="display text-6xl font-semibold text-white/90">HC</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Fixed star positions (no randomness, so server and browser render the same). */
const STARS = Array.from({ length: 36 }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 53) % 70,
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

/** A two-lane highway with trucks driving across: decoration only. */
function Highway() {
  const lanes = [
    { top: "28%", trucks: [{ dur: 18, delay: 0 }, { dur: 18, delay: -9 }], dir: 1 },
    { top: "64%", trucks: [{ dur: 24, delay: -4 }, { dur: 24, delay: -16 }], dir: -1 },
  ];
  return (
    <div className="relative h-28 overflow-hidden border-y border-white/[0.06] bg-gradient-to-b from-[#060b1a] to-[#030712]" aria-hidden>
      <div className="road-lines absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2" />
      {lanes.map((lane, li) =>
        lane.trucks.map((t, ti) => (
          <div
            key={`${li}-${ti}`}
            className="drive absolute left-0 flex items-center gap-2"
            style={{
              top: lane.top,
              animationDuration: `${t.dur}s`,
              animationDelay: `${t.delay}s`,
              animationDirection: lane.dir === 1 ? "normal" : "reverse",
            }}
          >
            <div className="relative -translate-y-1/2">
              <div className={`absolute top-1/2 h-px w-16 -translate-y-1/2 bg-gradient-to-r ${lane.dir === 1 ? "right-full from-transparent to-[#22d3ee]/60" : "left-full from-[#4d7cff]/60 to-transparent"}`} />
              <Truck className={`size-7 text-[#94b0ff] drop-shadow-[0_0_8px_rgba(77,124,255,0.8)] ${lane.dir === 1 ? "" : "-scale-x-100"}`} />
            </div>
          </div>
        )),
      )}
      <p className="absolute right-4 bottom-2 text-[10px] tracking-[0.3em] text-white/25 uppercase">Dar es Salaam · Dubai · Shanghai · Rotterdam · New York · São Paulo</p>
    </div>
  );
}

export function Landing() {
  const year = new Date().getFullYear();

  return (
    <div className="dark min-h-screen overflow-x-hidden bg-[#030712] text-white">
      {/* ── Nav ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#030712]/75 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="Horrick Logistics home">
            <RoadMark />
          </Link>
          <div className="hidden items-center gap-7 text-sm text-white/60 md:flex">
            <a href="#platform" className="transition hover:text-white">Platform</a>
            <a href="#ai" className="transition hover:text-white">Horrick AI</a>
            <a href="#drivers" className="transition hover:text-white">Drivers</a>
            <a href="#founder" className="transition hover:text-white">Founder</a>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm text-white/80 transition hover:text-white">
              Sign in
            </Link>
            <Link href="/login?mode=signup" className="brand-gradient hidden rounded-lg px-4 py-2 text-sm font-medium text-white shadow-glow transition hover:brightness-110 sm:inline-block">
              Get started
            </Link>
          </div>
        </nav>
      </header>

      {/* ── Hero ────────────────────────────────────────── */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_30%,black_10%,transparent_70%)]" aria-hidden />
        <div className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-[#4d7cff]/20 blur-[120px]" aria-hidden />
        <Stars />
        <div className="drift pointer-events-none absolute top-40 -right-40 size-[420px] rounded-full bg-[#22d3ee]/10 blur-[100px]" aria-hidden />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24 lg:pb-28">
          <div>
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/75 backdrop-blur">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#22d3ee] opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-[#22d3ee]" />
              </span>
              Built in Tanzania for East Africa and beyond
            </p>
            <h1 className="display text-[40px] leading-[1.02] font-semibold sm:text-[56px] lg:text-[64px]">
              The AI operating system for{" "}
              <span className="bg-gradient-to-r from-[#7da0ff] via-[#4d7cff] to-[#22d3ee] bg-clip-text text-transparent">trucking companies.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/60">
              Fleet, trips, drivers, fuel, invoices and profit in one place, with an assistant that understands English and Kiswahili, by text or by voice.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/login?mode=signup"
                className="brand-gradient group inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white shadow-glow transition hover:brightness-110"
              >
                Create your company
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </Link>
              <Link href="/login" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-[15px] font-medium text-white/90 backdrop-blur transition hover:bg-white/[0.08]">
                Sign in
              </Link>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/50">
              {["English & Kiswahili", "Works offline for drivers", "TZS and foreign currency"].map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check className="size-4 text-[#22d3ee]" />
                  {x}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <GlobeMap className="float mx-auto w-full max-w-[480px]" />
            <p className="mt-1 text-center text-[11px] tracking-wide text-white/30">Global trade hubs and corridors · illustration</p>
          </div>
        </div>

        {/* Trip lifecycle strip */}
        <div className="relative mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6">
            <p className="mb-4 text-xs font-medium tracking-wide text-white/45">Every trip, from first call to signed delivery note</p>
            <ol className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {STAGES.map((s, i) => (
                <li key={s} className="relative">
                  <div className="h-1 rounded-full bg-white/10">
                    <div className="h-1 rounded-full bg-gradient-to-r from-[#4d7cff] to-[#22d3ee]" style={{ width: `${((i + 1) / STAGES.length) * 100}%` }} />
                  </div>
                  <p className="mt-2.5 text-[13px] font-medium text-white/85">{s}</p>
                  <p className="text-[11px] text-white/35">Stage {i + 1}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <Highway />

      {/* ── Platform ────────────────────────────────────── */}
      <section id="platform" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>The platform</SectionLabel>
          <h2 className="display max-w-2xl text-3xl font-semibold sm:text-[42px] sm:leading-[1.1]">Run the whole operation from one screen.</h2>
          <p className="mt-4 max-w-2xl text-white/55">No more spreadsheets, notebooks and WhatsApp threads that never add up. Each module talks to the others, so a delivered trip, its fuel and its invoice tell one story.</p>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-5 transition hover:border-[#4d7cff]/40"
              >
                <div className="pointer-events-none absolute -top-16 -right-16 size-32 rounded-full bg-[#4d7cff]/0 blur-2xl transition group-hover:bg-[#4d7cff]/25" aria-hidden />
                <span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-[#4d7cff]/10 text-[#94b0ff]">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/50">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Horrick AI ──────────────────────────────────── */}
      <section id="ai" className="relative scroll-mt-20 overflow-hidden border-t border-white/[0.06] py-20 lg:py-28">
        <div className="pointer-events-none absolute top-1/2 -left-40 size-[520px] -translate-y-1/2 rounded-full bg-[#4d7cff]/15 blur-[120px]" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <SectionLabel>Horrick AI</SectionLabel>
            <h2 className="display text-3xl font-semibold sm:text-[42px] sm:leading-[1.1]">Talk to your business. In Kiswahili, too.</h2>
            <p className="mt-4 text-white/55">
              Ask how the month is going, which invoices are overdue or which driver is free tomorrow. A driver can just speak, and Horrick AI turns it into the right updates.
            </p>
            <ul className="mt-7 space-y-3 text-sm text-white/70">
              {[
                "Business summary and daily briefing for any period",
                "Prepares trips, expenses and assignments for you",
                "Nothing is saved until a person confirms",
                "Every AI action is logged for owners to review",
              ].map((x) => (
                <li key={x} className="flex gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-[#22d3ee]" />
                  {x}
                </li>
              ))}
            </ul>
          </div>

          {/* Example conversation */}
          <div className="relative rounded-3xl border border-white/10 bg-gradient-to-b from-[#0e1730] to-[#060b1a] p-5 shadow-[0_30px_80px_-30px_rgba(77,124,255,0.55)] sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="grid size-7 place-items-center rounded-lg brand-gradient">
                  <Bot className="size-4" />
                </span>
                Horrick AI
              </div>
              <span className="text-[11px] text-white/35">Example</span>
            </div>
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#2f5bff] px-4 py-3 text-[15px]">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] text-white/70">
                <Mic className="size-3" /> Driver, by voice
              </p>
              “Nimefika Morogoro, gari linahitaji tairi.”
            </div>
            <div className="mt-4 max-w-[90%] rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/80">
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
                <span className="brand-gradient rounded-lg px-3 py-1.5 text-xs font-semibold text-white">Confirm</span>
                <span className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">Cancel</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Drivers ─────────────────────────────────────── */}
      <section id="drivers" className="relative scroll-mt-20 border-t border-white/[0.06] py-20 lg:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
          {/* Phone */}
          <div className="order-2 lg:order-1">
            <div className="relative mx-auto w-[270px] rounded-[2.6rem] border border-white/15 bg-[#0b1222] p-3 shadow-[0_40px_90px_-30px_rgba(34,211,238,0.35)]">
              <div className="mx-auto mb-3 h-5 w-24 rounded-full bg-black/60" />
              <div className="space-y-3 rounded-[2rem] bg-[#050914] p-4">
                <p className="text-[11px] text-white/40">Safari ya leo · Today’s trip</p>
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                  <p className="text-sm font-semibold">Dar es Salaam → Mbeya</p>
                  <p className="mt-0.5 text-[11px] text-white/45">Example route · cargo and instructions from the office</p>
                </div>
                {[
                  ["Anza safari", "Start trip", true],
                  ["Nimefika", "I've arrived", true],
                  ["Imefikishwa", "Delivered + photo", false],
                ].map(([sw, en, done]) => (
                  <div key={String(sw)} className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${done ? "bg-[#4d7cff]/15 text-white" : "brand-gradient font-semibold"}`}>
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
          </div>

          <div className="order-1 lg:order-2">
            <SectionLabel>For drivers</SectionLabel>
            <h2 className="display text-3xl font-semibold sm:text-[42px] sm:leading-[1.1]">Made for the road, not the office.</h2>
            <p className="mt-4 text-white/55">Big buttons, Kiswahili first, and it keeps working on the Morogoro road when the signal drops. Proof of delivery and receipts arrive as photos, not phone calls.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                [WifiOff, "Works offline", "Updates wait on the phone and send once, when the connection returns."],
                [Receipt, "Receipts by photo", "Fuel and costs with odometer, waiting for approval."],
                [BellRing, "Report problems", "Breakdown, tyre, police, border, weather, medical."],
                [Lock, "No prices shown", "Drivers see their job, never the money."],
              ].map(([Icon, t, d]) => {
                const I = Icon as typeof Check;
                return (
                  <div key={String(t)} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                    <I className="size-5 text-[#94b0ff]" />
                    <p className="mt-2.5 text-sm font-semibold">{String(t)}</p>
                    <p className="mt-1 text-[13px] text-white/50">{String(d)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── Trust ───────────────────────────────────────── */}
      <section className="border-t border-white/[0.06] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>Security & control</SectionLabel>
          <h2 className="display max-w-2xl text-3xl font-semibold sm:text-[38px] sm:leading-[1.1]">Your numbers stay yours.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-white/[0.08] p-5">
                <Icon className="size-5 text-[#22d3ee]" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-white/50">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Founder ─────────────────────────────────────── */}
      <section id="founder" className="relative scroll-mt-20 overflow-hidden border-t border-white/[0.06] py-20 lg:py-28">
        <div className="pointer-events-none absolute -right-40 bottom-0 size-[520px] rounded-full bg-[#22d3ee]/10 blur-[120px]" aria-hidden />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex flex-col items-center gap-10 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.01] p-8 sm:p-12 md:flex-row md:items-center">
            <FounderPhoto />
            <div className="text-center md:text-left">
              <SectionLabel>Meet the founder</SectionLabel>
              <blockquote className="display text-2xl leading-snug font-medium text-white/90 sm:text-[28px]">
                “Trucks move East Africa’s economy. The companies that run them deserve tools as serious as the work they do.”
              </blockquote>
              <p className="mt-6 font-semibold">{FOUNDER_NAME}</p>
              <p className="text-sm text-[#7dd3fc]">Founder, Horrick Logistics</p>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/55">
                Horrick Logistics started in Tanzania with one goal: give transporters a single place to see every truck, every trip and every shilling, and grow from East Africa to the world.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-t border-white/[0.06] py-20 lg:py-24">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_50%,black_10%,transparent_65%)]" aria-hidden />
        <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="display text-3xl font-semibold sm:text-[46px] sm:leading-[1.08]">
            Put your fleet on <span className="bg-gradient-to-r from-[#7da0ff] to-[#22d3ee] bg-clip-text text-transparent">one screen</span> today.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/55">Create your company, add your trucks and invite your team and drivers.</p>
          <Link
            href="/login?mode=signup"
            className="brand-gradient group mt-8 inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-[15px] font-semibold text-white shadow-glow transition hover:brightness-110"
          >
            Get started
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-white/40 sm:flex-row sm:px-6">
          <RoadMark />
          <p>© {year} Horrick Logistics · Dar es Salaam, Tanzania</p>
          <Link href="/login" className="transition hover:text-white">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
