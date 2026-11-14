"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Pref = "light" | "dark" | "system";
const ORDER: Pref[] = ["light", "dark", "system"];
const LABEL: Record<Pref, string> = { light: "Light theme", dark: "Dark theme", system: "System theme" };


function apply(pref: Pref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Cycles light → dark → system. The choice is remembered in this browser only. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [pref, setPref] = useState<Pref>("system");

  useEffect(() => {
    const sync = () => {
      let value: string | null = null;
      try { value = localStorage.getItem("theme"); } catch {}
      const saved = ORDER.includes(value as Pref) ? value as Pref : "system";
      setPref(saved); apply(saved);
    };
    sync();
    window.addEventListener("pageshow", sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener("pageshow", sync); window.removeEventListener("storage", sync); };
  }, []);

  useEffect(() => {
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const next = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];
  const Icon = pref === "light" ? Sun : pref === "dark" ? Moon : Monitor;

  return (
    <button
      type="button"
      onClick={() => {
        setPref(next);
        try {
          localStorage.setItem("theme", next);
        } catch {}
        apply(next);
      }}
      className={`grid h-9 w-9 place-items-center rounded-lg border border-line bg-paper text-muted transition hover:border-brand/50 hover:text-ink ${className}`}
      aria-label={`${LABEL[pref]}. Switch to ${LABEL[next].toLowerCase()}`}
      title={`${LABEL[pref]} (click for ${LABEL[next].toLowerCase()})`}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}
