"use client";

import { useEffect } from "react";

/**
 * Micro-interaction for the landing page: cards with the `spot` class get a soft
 * glow that follows the pointer, and the nav gains a border once the page scrolls.
 */
export function Spotlight() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(".spot");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--x", `${e.clientX - r.left}px`);
      el.style.setProperty("--y", `${e.clientY - r.top}px`);
    };
    const scroll = () => {
      document.documentElement.toggleAttribute("data-scrolled", window.scrollY > 8);
      document.documentElement.toggleAttribute("data-scrolled-far", window.scrollY > 640);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    scroll();
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
      document.documentElement.removeAttribute("data-scrolled");
      document.documentElement.removeAttribute("data-scrolled-far");
    };
  }, []);
  return null;
}
