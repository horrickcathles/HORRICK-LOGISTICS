"use client";

import { Check, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";

/** Copy a link, or open WhatsApp with a ready message (to a number if we have one). */
export function ShareLink({ url, message, phone, compact }: { url: string; message: string; phone?: string | null; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const wa = `https://wa.me/${(phone ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(`${message}\n${url}`)}`;
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            window.prompt("Copy this link", url);
          }
        }}
        title="Copy tracking link"
        aria-label="Copy tracking link"
        className={`inline-flex items-center gap-1 rounded-md p-1.5 text-muted transition-colors hover:bg-accent-soft hover:text-accent-fg ${compact ? "" : "border border-line px-2.5 text-xs"}`}
      >
        {copied ? <Check size={15} className="text-pos" /> : <Link2 size={15} />}
        {!compact && (copied ? "Copied" : "Copy link")}
      </button>
      <a
        href={wa}
        target="_blank"
        rel="noreferrer"
        title="Send on WhatsApp"
        aria-label="Send on WhatsApp"
        className={`inline-flex items-center gap-1 rounded-md p-1.5 text-muted transition-colors hover:bg-pos-soft hover:text-pos ${compact ? "" : "border border-line px-2.5 text-xs"}`}
      >
        <MessageCircle size={15} />
        {!compact && "WhatsApp"}
      </a>
    </span>
  );
}
