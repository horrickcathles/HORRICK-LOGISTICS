"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { LANGS, type Lang } from "@/lib/i18n";

/** Saves the choice in a cookie for a year and re-renders the page in that language. */
export function LanguagePicker({ value, label, tone = "rail" }: { value: Lang; label: string; tone?: "rail" | "page" }) {
  const router = useRouter();
  return (
    <label
      className={`flex items-center gap-2 rounded-md px-2 py-1 text-xs ${
        tone === "rail" ? "bg-white/5 text-white/70" : "border border-line bg-surface text-fg-2 shadow-card"
      }`}
    >
      <Languages size={13} aria-hidden />
      <span className="sr-only">{label}</span>
      <select
        value={value}
        aria-label={label}
        onChange={(e) => {
          document.cookie = `lang=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}
        className={`flex-1 cursor-pointer bg-transparent outline-none ${tone === "rail" ? "[&>option]:bg-navy" : ""}`}
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
