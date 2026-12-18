"use client";

import { ArrowUp, Loader2, Mic, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";

type Msg = { role: "user" | "assistant"; content: string };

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

const SPEECH_LANG: Record<Lang, string> = { en: "en-GB", sw: "sw-TZ", fr: "fr-FR", ar: "ar-SA", zh: "zh-CN", pt: "pt-PT" };

const EXAMPLES: Record<"en" | "sw", string[]> = {
  en: ["Log 200,000 fuel for T 123 ABC", "Which truck made the most profit this month?", "New trip Dar to Mwanza for T 123 ABC", "Show trips in transit"],
  sw: ["Weka mafuta 200,000 kwa T 123 ABC", "Gari gani limeleta faida kubwa mwezi huu?", "Safari mpya Dar kwenda Mwanza", "Nionyeshe safari zilizo njiani"],
};

export function Assistant({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-assistant", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-assistant", onOpen);
    };
  }, []);

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Ask the AI assistant"
          title="Ask AI (Ctrl+J)"
          className="brand-gradient fixed right-4 bottom-4 z-40 grid size-14 place-items-center rounded-full text-white shadow-pop ring-1 ring-white/20 transition-transform hover:scale-105 active:scale-95 print:hidden"
        >
          <Sparkles size={22} />
        </button>
      )}
      {open && <Panel lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}

function Panel({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const router = useRouter();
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
  const sw = lang === "sw";

  useEffect(() => setCanListen(!!makeRecognizer()), []);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);
  useEffect(() => () => {
    recRef.current?.stop();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);

  const say = useCallback(
    (text: string, replyLang: string) => {
      if (!speak || typeof speechSynthesis === "undefined") return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = replyLang;
      speechSynthesis.speak(u);
    },
    [speak],
  );

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || busy) return;
      const next = [...messages, { role: "user" as const, content: q }];
      setMessages(next);
      setInput("");
      setBusy(true);
      const voice = viaVoice.current;
      viaVoice.current = false;
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: next, lang }),
        });
        const data = (await res.json().catch(() => ({}))) as { reply?: string; navigate?: string; changed?: boolean };
        const reply = data.reply ?? "Something went wrong. Please try again.";
        setMessages((m) => [...m, { role: "assistant", content: reply }]);
        if (voice) say(reply, /\b(ya|kwa|na|wa|gari|safari|mafuta)\b/i.test(reply) ? "sw-TZ" : SPEECH_LANG[lang]);
        if (data.navigate) router.push(data.navigate);
        else if (data.changed) router.refresh();
      } catch {
        setMessages((m) => [...m, { role: "assistant", content: "No connection. Check your internet and try again." }]);
      } finally {
        setBusy(false);
      }
    },
    [busy, lang, messages, router, say],
  );

  const toggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = makeRecognizer();
    if (!rec) return;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    rec.lang = SPEECH_LANG[lang];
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
        send(heardRef.current);
      }
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:inset-auto sm:right-4 sm:bottom-4 print:hidden" role="dialog" aria-label="AI assistant">
      <button className="absolute inset-0 bg-black/40 sm:hidden" aria-label="Close" onClick={onClose} />
      <div className="rise relative flex h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-pop sm:h-[600px] sm:w-[400px] sm:rounded-2xl">
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="brand-gradient grid size-8 place-items-center rounded-full text-white">
            <Sparkles size={15} />
          </span>
          <div className="flex-1">
            <p className="text-sm font-semibold text-fg">{sw ? "Msaidizi wa AI" : "AI assistant"}</p>
            <p className="text-[11px] text-muted">{sw ? "Ongea au andika, nitafanya" : "Speak or type, it gets done"}</p>
          </div>
          <button
            onClick={() => {
              setSpeak((v) => !v);
              if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
            }}
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-accent-soft hover:text-fg"
            aria-label={speak ? "Mute spoken replies" : "Speak replies"}
            title={speak ? "Spoken replies on" : "Spoken replies off"}
          >
            {speak ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted hover:bg-accent-soft hover:text-fg" aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-3 pt-2">
              <p className="text-sm text-fg-2">
                {sw ? "Niambie unachotaka. Kwa mfano:" : "Tell me what you need, in your own words. For example:"}
              </p>
              <div className="flex flex-col gap-2">
                {EXAMPLES[sw ? "sw" : "en"].map((ex) => (
                  <button key={ex} onClick={() => send(ex)} className="rounded-lg border border-line px-3 py-2 text-left text-[13px] text-fg-2 hover:border-accent hover:bg-accent-soft">
                    “{ex}”
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <p
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user" ? "brand-gradient rounded-br-sm text-white" : "rounded-bl-sm bg-accent-soft text-fg"
                }`}
              >
                {m.content}
              </p>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={14} className="animate-spin" /> {sw ? "Nafanya..." : "Working on it…"}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 border-t border-line p-3"
        >
          {canListen && (
            <button
              type="button"
              onClick={toggleMic}
              disabled={busy}
              aria-label={listening ? "Stop listening" : "Speak"}
              className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${
                listening ? "animate-pulse bg-red-500 text-white" : "brand-gradient text-white"
              } disabled:opacity-50`}
            >
              {listening ? <Square size={16} /> : <Mic size={18} />}
            </button>
          )}
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder={listening ? (sw ? "Ninasikiliza..." : "Listening…") : sw ? "Andika au bonyeza maikrofoni" : "Type or tap the mic"}
            className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-line bg-transparent px-3 py-2.5 text-base text-fg outline-none placeholder:text-muted focus:border-accent sm:text-sm"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-fg text-surface disabled:opacity-30"
          >
            <ArrowUp size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
