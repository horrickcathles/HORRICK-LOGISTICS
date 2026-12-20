"use client";

import { ArrowUp, Camera, Mic, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AssistantRequest } from "@/components/assistant";

/** Opens Horrick AI with a question, a voice recording or a photo. */
export function askAI(detail: AssistantRequest = {}) {
  window.dispatchEvent(new CustomEvent("open-assistant", { detail }));
}

const IDEAS = {
  en: [
    "T 451 took 900 litres at Puma for 3.5M and left for Kolwezi",
    "Which truck made the most profit this month?",
    "New trip Dar to Lubumbashi tomorrow, 32 t of chemicals, USD 7,680",
    "Who owes us money?",
    "Add a driver: Juma Mwakalinga, 0754 110 201",
    "What should I deal with today?",
  ],
  sw: [
    "T 451 imeweka lita 900 Puma kwa milioni 3.5 na imeondoka kwenda Kolwezi",
    "Gari gani limeleta faida kubwa mwezi huu?",
    "Safari mpya Dar kwenda Lubumbashi kesho",
    "Nani anatudai pesa?",
    "Ongeza dereva: Juma Mwakalinga, 0754 110 201",
    "Nifanye nini leo?",
  ],
};

const WORDS = {
  en: { lead: "Just tell Horrick AI", hint: "Type it, say it or snap a receipt. It fills everything in; you just confirm.", speak: "Speak", snap: "Snap a receipt" },
  sw: { lead: "Mwambie tu Horrick AI", hint: "Andika, ongea au piga picha ya risiti. Inajaza kila kitu; wewe thibitisha tu.", speak: "Ongea", snap: "Piga picha ya risiti" },
};

/**
 * The AI command bar at the top of every page: the fastest way to do anything in
 * the app. Typing, speaking or a photo all open Horrick AI with the request.
 */
export function AskBar({ lang }: { lang: string }) {
  const sw = lang === "sw";
  const ideas = IDEAS[sw ? "sw" : "en"];
  const w = WORDS[sw ? "sw" : "en"];
  const [text, setText] = useState("");
  const [idea, setIdea] = useState(0);
  const [focused, setFocused] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Cycle through examples so people see what's possible.
  useEffect(() => {
    if (focused || text) return;
    const id = setInterval(() => setIdea((i) => (i + 1) % ideas.length), 3800);
    return () => clearInterval(id);
  }, [focused, text, ideas.length]);

  const submit = () => {
    const q = text.trim();
    askAI(q ? { prompt: q } : {});
    setText("");
  };

  return (
    <div className="mb-6 print:hidden">
      <div className="ask-ring rounded-2xl p-[1.5px] shadow-glow">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-center gap-2 rounded-[calc(1rem-1px)] bg-surface px-2.5 py-2 sm:gap-3 sm:px-3"
        >
          <span className="brand-gradient hidden size-10 shrink-0 place-items-center rounded-xl text-white sm:grid">
            <Sparkles size={18} />
          </span>
          <div className="relative min-w-0 flex-1">
            <label htmlFor="ask-bar" className="sr-only">
              {w.lead}
            </label>
            <input
              id="ask-bar"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoComplete="off"
              className="h-11 w-full bg-transparent text-[15px] text-fg outline-none"
            />
            {!text && (
              <p className="pointer-events-none absolute inset-0 flex items-center truncate text-[15px] text-muted" aria-hidden>
                <span className="truncate">
                  <span className="font-medium text-fg-2">{w.lead}</span>
                  <span className="hidden sm:inline">
                    {" · "}
                    <span key={idea} className="ask-idea italic">
                      “{ideas[idea]}”
                    </span>
                  </span>
                </span>
              </p>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) askAI({ photo: f, prompt: text.trim() || undefined });
              e.target.value = "";
              setText("");
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title={w.snap}
            aria-label={w.snap}
            className="grid size-10 shrink-0 place-items-center rounded-xl text-fg-2 transition-colors hover:bg-accent-soft hover:text-accent-fg"
          >
            <Camera size={18} />
          </button>
          <button
            type="button"
            onClick={() => askAI({ listen: true })}
            title={w.speak}
            aria-label={w.speak}
            className="grid size-10 shrink-0 place-items-center rounded-xl text-fg-2 transition-colors hover:bg-accent-soft hover:text-accent-fg"
          >
            <Mic size={18} />
          </button>
          <button type="submit" aria-label="Ask" className="brand-gradient grid size-10 shrink-0 place-items-center rounded-xl text-white transition hover:brightness-110">
            <ArrowUp size={18} />
          </button>
          <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 font-sans text-[10px] text-muted lg:block">⌘J</kbd>
        </form>
      </div>
      <p className="mt-2 hidden px-1 text-xs text-muted sm:block">{w.hint}</p>
    </div>
  );
}

/** First-run card: set the whole company up by conversation instead of forms. */
export function AiSetupCard({ lang }: { lang: string }) {
  const sw = lang === "sw";
  return (
    <div className="ask-ring mb-6 rounded-2xl p-[1.5px]">
      <div className="relative overflow-hidden rounded-[calc(1rem-1px)] bg-surface p-5 sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-accent/15 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="brand-gradient grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-glow">
            <Wand2 size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-semibold text-fg">{sw ? "Sajili kampuni yako kwa mazungumzo" : "Set up your whole company by just talking"}</p>
            <p className="mt-1 text-sm text-fg-2">
              {sw
                ? "Mwambie Horrick AI una magari gani, madereva na wateja. Inajaza fomu zote; wewe thibitisha tu. Dakika mbili."
                : "Tell Horrick AI your trucks, drivers and customers in your own words. It fills in every form for you; you just confirm. About two minutes."}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => askAI({ prompt: sw ? "Nisaidie kusajili kampuni yangu" : "Help me set up my company" })}
              className="brand-gradient btn-sheen inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Sparkles size={16} /> {sw ? "Anza na AI" : "Start with AI"}
            </button>
            <button
              onClick={() => askAI({ listen: true })}
              aria-label={sw ? "Ongea" : "Speak"}
              className="grid size-11 place-items-center rounded-xl border border-line text-fg-2 hover:border-accent hover:text-accent-fg"
            >
              <Mic size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
