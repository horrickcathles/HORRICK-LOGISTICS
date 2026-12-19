"use client";

import { ArrowUp, Check, Loader2, Mic, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Proposal = { id: string; summary: string; state: "pending" | "done" | "cancelled" | "failed"; note?: string };
type Msg = { role: "user" | "assistant"; content: string; proposals?: Proposal[] };
type Mode = "manager" | "driver";

/* Browser speech recognition (Chrome, Edge, Safari, Android). Not in the TS DOM lib yet. */
type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
function makeRecognizer(): Recognizer | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  return C ? new C() : null;
}

const SPEECH_LANG: Record<string, string> = { en: "en-GB", sw: "sw-TZ", fr: "fr-FR", ar: "ar-SA", zh: "zh-CN", pt: "pt-PT" };
const YES = /^\s*(yes|yeah|yep|ok(ay)?|confirm|sure|go ahead|do it|save( it)?|correct|ndiyo|ndio|sawa|thibitisha|haya|hifadhi|tuma)\b/i;
const NO = /^\s*(no|nope|cancel|stop|don'?t|hapana|acha|ghairi|usihifadhi)\b/i;

const EXAMPLES: Record<Mode, Record<"en" | "sw", string[]>> = {
  manager: {
    en: ["What should I deal with today?", "Log 200,000 fuel for T 123 ABC", "Which truck made the most profit this month?", "New trip Dar to Mwanza tomorrow for T 123 ABC"],
    sw: ["Nifanye nini leo?", "Weka mafuta 200,000 kwa T 123 ABC", "Gari gani limeleta faida kubwa mwezi huu?", "Safari mpya Dar kwenda Mwanza kesho"],
  },
  driver: {
    en: ["I've started the trip", "I'm at Morogoro, the truck needs a tyre", "Fuel 450,000 shillings, 150 litres at Puma", "I've delivered the cargo"],
    sw: ["Nimeanza safari", "Nimefika Morogoro, gari linahitaji tairi", "Mafuta laki nne na nusu, lita 150 Puma", "Nimekabidhi mzigo"],
  },
};

const WORDS = {
  en: {
    title: "Horrick AI",
    sub: { manager: "Speak or type. Changes save only when you confirm.", driver: "Speak and it fills in the update for you." },
    intro: "Tell me what you need, in your own words. For example:",
    confirm: "Confirm",
    confirmAll: "Confirm all",
    cancel: "Cancel",
    saved: "Saved",
    cancelled: "Cancelled",
    working: "Working on it…",
    listening: "Listening…",
    placeholder: "Type or tap the mic",
    sayYes: "Say “yes” to confirm or “no” to cancel.",
  },
  sw: {
    title: "Horrick AI",
    sub: { manager: "Ongea au andika. Mabadiliko yanahifadhiwa ukithibitisha tu.", driver: "Ongea, nitajaza taarifa kwa ajili yako." },
    intro: "Niambie unachohitaji kwa maneno yako. Kwa mfano:",
    confirm: "Thibitisha",
    confirmAll: "Thibitisha zote",
    cancel: "Ghairi",
    saved: "Imehifadhiwa",
    cancelled: "Imeghairiwa",
    working: "Nashughulikia…",
    listening: "Ninasikiliza…",
    placeholder: "Andika au bonyeza maikrofoni",
    sayYes: "Sema “ndiyo” kuthibitisha au “hapana” kughairi.",
  },
};

export function Assistant({ lang, mode = "manager" }: { lang: string; mode?: Mode }) {
  const [open, setOpen] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = (e: Event) => {
      setAutoListen(mode === "driver" || !!(e as CustomEvent<{ listen?: boolean }>).detail?.listen);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-assistant", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-assistant", onOpen);
    };
  }, [mode]);

  return (
    <>
      {!open && mode === "manager" && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Ask Horrick AI"
          title="Horrick AI (Ctrl+J)"
          className="brand-gradient fixed right-4 bottom-4 z-40 grid size-14 place-items-center rounded-full text-white shadow-pop ring-1 ring-white/20 transition-transform hover:scale-105 active:scale-95 print:hidden"
        >
          <Sparkles size={22} />
        </button>
      )}
      {open && <Panel lang={lang} mode={mode} autoListen={autoListen} onClose={() => setOpen(false)} />}
    </>
  );
}

function Panel({ lang, mode, autoListen, onClose }: { lang: string; mode: Mode; autoListen: boolean; onClose: () => void }) {
  const router = useRouter();
  const w = lang === "sw" ? WORDS.sw : WORDS.en;
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [canListen, setCanListen] = useState(false);
  const recRef = useRef<Recognizer | null>(null);
  const heardRef = useRef("");
  const viaVoice = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => setCanListen(!!makeRecognizer()), []);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);
  useEffect(
    () => () => {
      recRef.current?.stop();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    },
    [],
  );

  const say = useCallback(
    (text: string) => {
      if (!speak || typeof speechSynthesis === "undefined") return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = /\b(ya|kwa|na|wa|gari|safari|mafuta|nimefika|imehifadhiwa|thibitisha|tafadhali)\b/i.test(text) ? "sw-TZ" : (SPEECH_LANG[lang] ?? "en-GB");
      speechSynthesis.speak(u);
    },
    [speak, lang],
  );

  const pendingIds = messages.flatMap((m) => (m.proposals ?? []).filter((p) => p.state === "pending").map((p) => p.id));

  const decide = useCallback(
    async (ids: string[], decision: "confirm" | "cancel", voice = false) => {
      if (!ids.length) return;
      setBusy(true);
      try {
        const res = await fetch("/api/assistant/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids, decision, lang }) });
        const data = (await res.json().catch(() => ({}))) as { results?: { id: string; ok: boolean; message: string }[]; changed?: boolean; navigate?: string };
        const byId = new Map((data.results ?? []).map((r) => [r.id, r]));
        setMessages((ms) =>
          ms.map((m) => ({
            ...m,
            proposals: m.proposals?.map((p) => {
              const r = byId.get(p.id);
              if (!r) return p;
              return { ...p, state: decision === "cancel" ? "cancelled" : r.ok ? "done" : "failed", note: r.message };
            }),
          })),
        );
        const summary = (data.results ?? []).map((r) => r.message).join(" ");
        if (summary) {
          setMessages((ms) => [...ms, { role: "assistant", content: summary }]);
          if (voice) say(summary);
        }
        if (data.navigate) router.push(data.navigate);
        else if (data.changed) router.refresh();
      } catch {
        setMessages((ms) => [...ms, { role: "assistant", content: "No connection. Check your internet and try again." }]);
      } finally {
        setBusy(false);
      }
    },
    [router, say, lang],
  );

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || busy) return;
      const voice = viaVoice.current;
      viaVoice.current = false;
      setInput("");

      // "Yes" / "no" answers the changes waiting for confirmation.
      if (pendingIds.length && (YES.test(q) || NO.test(q))) {
        setMessages((m) => [...m, { role: "user", content: q }]);
        await decide(pendingIds, YES.test(q) ? "confirm" : "cancel", voice);
        return;
      }

      const next: Msg[] = [...messages, { role: "user", content: q }];
      setMessages(next);
      setBusy(true);
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), lang }),
        });
        const data = (await res.json().catch(() => ({}))) as { reply?: string; navigate?: string; proposals?: { id: string; summary: string }[] };
        const reply = data.reply ?? "Something went wrong. Please try again.";
        const proposals = (data.proposals ?? []).map((p) => ({ ...p, state: "pending" as const }));
        setMessages((m) => [...m, { role: "assistant", content: reply, proposals: proposals.length ? proposals : undefined }]);
        if (voice) say(proposals.length ? `${reply} ${w.sayYes}` : reply);
        if (data.navigate) router.push(data.navigate);
      } catch {
        setMessages((m) => [...m, { role: "assistant", content: "No connection. Check your internet and try again." }]);
      } finally {
        setBusy(false);
      }
    },
    [busy, decide, lang, messages, pendingIds, router, say, w.sayYes],
  );

  const startMic = useCallback(() => {
    const rec = makeRecognizer();
    if (!rec) return;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    rec.lang = SPEECH_LANG[lang] ?? "en-GB";
    rec.interimResults = true;
    rec.continuous = false;
    heardRef.current = "";
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      heardRef.current = t;
      setInput(t);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setMessages((m) => [...m, { role: "assistant", content: "Microphone access is blocked. Allow the microphone for this site in your browser settings." }]);
    };
    rec.onend = () => {
      setListening(false);
      if (heardRef.current.trim()) {
        viaVoice.current = true;
        void send(heardRef.current);
      }
    };
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [lang, send]);

  useEffect(() => {
    if (autoListen && canListen && !started.current) {
      started.current = true;
      startMic();
    }
  }, [autoListen, canListen, startMic]);

  const examples = EXAMPLES[mode][lang === "sw" ? "sw" : "en"];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:inset-auto sm:right-4 sm:bottom-4 print:hidden" role="dialog" aria-label="Horrick AI">
      <button className="absolute inset-0 bg-black/40 sm:hidden" aria-label="Close" onClick={onClose} />
      <div className="rise relative flex h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-pop sm:h-[620px] sm:w-[410px] sm:rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <span className="brand-gradient grid size-9 place-items-center rounded-full text-white">
            <Sparkles size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-fg">{w.title}</p>
            <p className="truncate text-[11px] text-muted">{w.sub[mode]}</p>
          </div>
          <button
            onClick={() => {
              setSpeak((v) => !v);
              if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
            }}
            className="grid size-9 place-items-center rounded-md text-muted hover:bg-accent-soft hover:text-fg"
            aria-label={speak ? "Mute spoken replies" : "Speak replies"}
          >
            {speak ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-md text-muted hover:bg-accent-soft hover:text-fg" aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-3 pt-1">
              <p className="text-sm text-fg-2">{w.intro}</p>
              <div className="flex flex-col gap-2">
                {examples.map((ex) => (
                  <button key={ex} onClick={() => send(ex)} className="rounded-xl border border-line px-3 py-2.5 text-left text-[13px] text-fg-2 hover:border-accent hover:bg-accent-soft">
                    “{ex}”
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-2"}>
              <p className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap ${m.role === "user" ? "brand-gradient rounded-br-sm text-white" : "rounded-bl-sm bg-accent-soft text-fg"}`}>
                {m.content}
              </p>
              {m.proposals && (
                <div className="w-full max-w-[92%] space-y-2">
                  {m.proposals.map((p) => (
                    <div key={p.id} className="rounded-xl border border-line-strong bg-surface p-3 shadow-card">
                      <p className="text-sm font-medium text-fg">{p.summary}</p>
                      {p.state === "pending" ? (
                        <div className="mt-2.5 flex gap-2">
                          <button disabled={busy} onClick={() => decide([p.id], "confirm")} className="brand-gradient flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50">
                            <Check size={16} /> {w.confirm}
                          </button>
                          <button disabled={busy} onClick={() => decide([p.id], "cancel")} className="h-10 rounded-lg border border-line px-4 text-sm text-fg-2 disabled:opacity-50">
                            {w.cancel}
                          </button>
                        </div>
                      ) : (
                        <p className={`mt-1.5 text-xs font-medium ${p.state === "done" ? "text-pos" : p.state === "cancelled" ? "text-muted" : "text-neg"}`}>
                          {p.state === "done" ? `✓ ${w.saved}` : p.state === "cancelled" ? w.cancelled : p.note}
                        </p>
                      )}
                    </div>
                  ))}
                  {m.proposals.filter((p) => p.state === "pending").length > 1 && (
                    <button disabled={busy} onClick={() => decide(m.proposals!.filter((p) => p.state === "pending").map((p) => p.id), "confirm")} className="text-sm font-semibold text-accent-fg">
                      {w.confirmAll}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={14} className="animate-spin" /> {w.working}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {canListen && (
            <button
              type="button"
              onClick={() => (listening ? recRef.current?.stop() : startMic())}
              disabled={busy}
              aria-label={listening ? "Stop listening" : "Speak"}
              className={`grid shrink-0 place-items-center rounded-full transition-colors ${mode === "driver" ? "size-14" : "size-11"} ${
                listening ? "animate-pulse bg-red-500 text-white" : "brand-gradient text-white"
              } disabled:opacity-50`}
            >
              {listening ? <Square size={16} /> : <Mic size={mode === "driver" ? 22 : 18} />}
            </button>
          )}
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            placeholder={listening ? w.listening : w.placeholder}
            className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-line bg-transparent px-3 py-2.5 text-base text-fg outline-none placeholder:text-muted focus:border-accent sm:text-sm"
          />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-fg text-surface disabled:opacity-30">
            <ArrowUp size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
