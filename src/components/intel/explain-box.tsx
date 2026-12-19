"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { ListenButton } from "@/components/overview/listen-button";

const LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;

/** "Explain this to me": type any logistics word or question, get a plain answer from Horrick AI. */
export function ExplainBox({ lang, suggestions, initialLevel = "Beginner" }: { lang: string; suggestions: string[]; initialLevel?: (typeof LEVELS)[number] }) {
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(initialLevel);
  const [answer, setAnswer] = useState<{ q: string; text: string; setup?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (q: string) => {
    const t = q.trim();
    if (t.length < 3 || busy) return;
    setTopic(t);
    setBusy(true);
    try {
      const res = await fetch("/api/explain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: t, level, lang }) });
      const data = (await res.json().catch(() => ({}))) as { text?: string; setup?: boolean };
      setAnswer({ q: t, text: data.text ?? "Something went wrong. Please try again.", setup: data.setup });
    } catch {
      setAnswer({ q: t, text: "No connection. Check your internet and try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-accent/25 bg-surface p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
        <Sparkles size={15} className="text-accent-fg" /> Explain this to me
      </h2>
      <p className="mt-0.5 text-xs text-muted">Any logistics word or question, answered in plain language by Horrick AI.</p>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(topic);
        }}
      >
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. What is a bill of lading?"
          aria-label="Topic to explain"
          className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 py-2 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none sm:text-sm"
        />
        <select value={level} onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])} aria-label="Level" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg">
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <button disabled={busy || topic.trim().length < 3} className="brand-gradient inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-glow disabled:opacity-50">
          {busy && <Loader2 size={15} className="animate-spin" />} Explain
        </button>
      </form>
      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-line px-2.5 py-1 text-xs text-fg-2 hover:border-accent hover:bg-accent-soft">
              {s}
            </button>
          ))}
        </div>
      )}
      {answer && (
        <div className={`mt-4 rounded-lg px-4 py-3 text-sm ${answer.setup ? "bg-warn-soft text-warn" : "bg-surface-2 text-fg"}`}>
          {!answer.setup && <p className="mb-1.5 text-xs font-semibold text-muted">{answer.q}</p>}
          <p className="leading-relaxed whitespace-pre-wrap">{answer.text}</p>
          {!answer.setup && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted">Written by Horrick AI. General guidance, not legal or customs advice.</p>
              <ListenButton text={answer.text} lang={lang} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
