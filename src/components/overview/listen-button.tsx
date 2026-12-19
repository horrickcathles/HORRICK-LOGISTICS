"use client";

import { Square, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";

/** Reads the briefing aloud with the phone's or computer's own voice (free, offline-capable). */
export function ListenButton({ text, lang }: { text: string; lang: string }) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported(typeof speechSynthesis !== "undefined");
    return () => {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);
  if (!supported || !text) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (speaking) {
          speechSynthesis.cancel();
          setSpeaking(false);
          return;
        }
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === "sw" ? "sw-TZ" : "en-GB";
        u.onend = () => setSpeaking(false);
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
        setSpeaking(true);
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-fg-2 hover:bg-surface-2"
    >
      {speaking ? <Square size={13} /> : <Volume2 size={14} />}
      {speaking ? "Stop" : "Listen"}
    </button>
  );
}
