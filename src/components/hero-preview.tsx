"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Bell, Bot, Check, Fuel, LayoutDashboard, MapPin, Mic, Route, Smartphone, Truck } from "lucide-react";

/**
 * Interactive product preview for the landing page. Four tabs cycle on their
 * own and stop when the visitor picks one. All figures are example data and
 * are labelled as such on screen.
 */
const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "dispatch", label: "Dispatch", icon: Route },
  { id: "driver", label: "Driver app", icon: Smartphone },
  { id: "ai", label: "Horrick AI", icon: Bot },
] as const;
type Tab = (typeof TABS)[number]["id"];

const BARS = [42, 55, 48, 63, 58, 74, 69, 82, 77, 88, 84, 96];

function Overview() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        ["Revenue", "TZS 184.6M", "+12%"],
        ["Operating profit", "TZS 51.2M", "+8%"],
        ["Trucks on the road", "14 of 18", "78%"],
      ].map(([k, v, d]) => (
        <div key={k} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
          <p className="text-[11px] text-white/45">{k}</p>
          <p className="num mt-1 text-xl font-semibold">{v}</p>
          <p className="mt-0.5 text-[11px] text-[#3fb47f]">{d}</p>
        </div>
      ))}
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 sm:col-span-2">
        <p className="text-[11px] text-white/45">Profit by month</p>
        <div className="mt-3 flex h-28 items-end gap-1.5">
          {BARS.map((h, i) => (
            <div key={i} className="grow-bar flex-1 rounded-t bg-gradient-to-t from-[#2f5bff] to-[#22d3ee]" style={{ height: `${h}%`, animationDelay: `${i * 40}ms` }} />
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[11px] text-white/45">Do these first</p>
        <ul className="mt-2 space-y-2 text-[12px]">
          <li className="flex gap-2"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#f0736a]" />T 412 DFG: insurance expires in 5 days</li>
          <li className="flex gap-2"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#e3a447]" />2 fuel receipts to approve</li>
          <li className="flex gap-2"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#94b0ff]" />Trip to Mwanza needs a driver</li>
        </ul>
      </div>
    </div>
  );
}

function Dispatch() {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_1.2fr]">
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[11px] text-white/45">Needs a truck</p>
        <p className="mt-1 font-semibold">Dar es Salaam → Mwanza</p>
        <p className="text-[12px] text-white/50">28 t cement · leaves Friday</p>
      </div>
      <div className="rounded-xl border border-[#4d7cff]/40 bg-[#4d7cff]/[0.08] p-4">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-semibold"><Truck className="size-4 text-[#94b0ff]" /> T 233 DKL</p>
          <span className="rounded-full bg-[#3fb47f]/15 px-2 py-0.5 text-[10px] text-[#3fb47f]">Best match</span>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-1.5 text-[12px] text-white/70">
          {["Free on the dates", "30 t capacity", "Driven to Mwanza 4×", "Papers valid"].map((r) => (
            <li key={r} className="flex items-center gap-1.5"><Check className="size-3.5 text-[#22d3ee]" />{r}</li>
          ))}
        </ul>
        <span className="brand-gradient mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold">Assign <ArrowRight className="size-3.5" /></span>
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 sm:col-span-2">
        <p className="text-[11px] text-white/45">On the road</p>
        <div className="mt-2 space-y-2 text-[12px]">
          {[["HL-2026-0141", "Iringa", "In transit", "bg-[#22d3ee]"], ["HL-2026-0139", "Tunduma border", "Delayed", "bg-[#e3a447]"]].map(([r, at, s, c]) => (
            <div key={r} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
              <span className="num text-white/80">{r}</span>
              <span className="flex items-center gap-1 text-white/50"><MapPin className="size-3" />{at}</span>
              <span className="flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${c}`} />{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Driver() {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
      <div className="mx-auto w-[200px] rounded-[1.8rem] border border-white/15 bg-[#050914] p-3">
        <p className="text-[10px] text-white/40">Safari ya leo</p>
        <p className="mt-1 text-sm font-semibold">Dar → Mbeya</p>
        <div className="mt-3 space-y-2 text-[12px]">
          <div className="flex justify-between rounded-lg bg-[#4d7cff]/15 px-2.5 py-2">Anza safari <Check className="size-3.5 text-[#22d3ee]" /></div>
          <div className="brand-gradient flex justify-between rounded-lg px-2.5 py-2 font-semibold">Nimefika <ArrowRight className="size-3.5" /></div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-white/60">
            <span className="rounded-md border border-white/10 py-1.5 text-center">Mafuta</span>
            <span className="rounded-md border border-white/10 py-1.5 text-center">Tatizo</span>
          </div>
        </div>
      </div>
      <ul className="space-y-2 text-[13px] text-white/70">
        {[
          [Fuel, "Fuel receipt photo, 120 L, odometer 184,220 km"],
          [Bell, "Office alerted: arrived at Morogoro, 10:42"],
          [Check, "Saved offline, sent when the signal returned"],
        ].map(([I, t], i) => {
          const Icon = I as typeof Fuel;
          return (
            <li key={i} className="slide-in flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5" style={{ animationDelay: `${i * 120}ms` }}>
              <Icon className="size-4 shrink-0 text-[#22d3ee]" />
              {t as string}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Ai() {
  return (
    <div className="space-y-3 text-sm">
      <div className="slide-in ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#2f5bff] px-4 py-2.5">
        <span className="mb-0.5 flex items-center gap-1 text-[10px] text-white/70"><Mic className="size-3" /> Owner</span>
        Ni lori gani lilileta faida zaidi mwezi huu?
      </div>
      <div className="slide-in max-w-[90%] rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-white/80" style={{ animationDelay: "150ms" }}>
        T 233 DKL made the most this month: TZS 9.4M profit on 6 trips, mostly Dar–Mwanza. T 118 CXZ is second with TZS 7.1M.
        <p className="mt-2 text-[11px] text-white/40">From your trips and expenses · this month</p>
      </div>
      <div className="slide-in ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.07] px-4 py-2.5" style={{ animationDelay: "300ms" }}>
        Log 350,000 for tyres on T 233 DKL.
      </div>
      <div className="slide-in flex flex-wrap items-center gap-2 rounded-2xl border border-[#4d7cff]/40 bg-[#4d7cff]/[0.08] px-4 py-3" style={{ animationDelay: "450ms" }}>
        <span className="text-white/80">Expense ready: Tyres · TZS 350,000 · T 233 DKL</span>
        <span className="brand-gradient ml-auto rounded-lg px-3 py-1 text-xs font-semibold">Confirm</span>
      </div>
    </div>
  );
}

export function HeroPreview() {
  const [tab, setTab] = useState<Tab>("overview");
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setTab((cur) => TABS[(TABS.findIndex((x) => x.id === cur) + 1) % TABS.length].id);
    }, 5000);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <div className="glow-border relative rounded-[1.4rem] p-[1px] shadow-[0_50px_120px_-40px_rgba(77,124,255,0.6)]">
      <div className="overflow-hidden rounded-[calc(1.4rem-1px)] bg-[#060b1a]/95 backdrop-blur-xl">
        {/* Window bar */}
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
          <div className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
          </div>
          <div role="tablist" aria-label="Product preview" className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id);
                  setAuto(false);
                }}
                className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition ${tab === id ? "bg-white/[0.08] text-white" : "text-white/50 hover:text-white/80"}`}
              >
                <Icon className="size-3.5" />
                {label}
                {tab === id && auto && <span key={tab} className="tab-progress absolute inset-x-2 -bottom-[1px] h-px origin-left bg-[#22d3ee]" />}
              </button>
            ))}
          </div>
          <span className="hidden shrink-0 text-[10px] tracking-wide text-white/35 sm:block">Example data</span>
        </div>
        <div key={tab} className="rise min-h-[330px] p-4 sm:p-5" role="tabpanel">
          {tab === "overview" && <Overview />}
          {tab === "dispatch" && <Dispatch />}
          {tab === "driver" && <Driver />}
          {tab === "ai" && <Ai />}
        </div>
      </div>
    </div>
  );
}
