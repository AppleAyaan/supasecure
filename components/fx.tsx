"use client";

import { useEffect, useState, type CSSProperties } from "react";

/*
 * Game-feel overlays. All are fixed, pointer-events: none, and unmount
 * themselves, so a parent can drop them in with a fresh `key` per moment.
 */

/* A big celebration word whose letters spring in one by one, with a score
   chip underneath, then the whole thing floats up and blurs away. */
export function Praise({ word, sub }: { word: string; sub?: string }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), 2000);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <div aria-live="polite" className="praise-out pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-center">
      <div className="praise-glow absolute size-[60vmin] rounded-full" />
      <p className="relative flex font-display text-[clamp(4rem,16vw,9rem)] font-semibold lowercase leading-none tracking-[-0.04em]">
        {[...word].map((ch, i) => (
          <span key={i} className="praise-letter" style={{ "--i": i } as CSSProperties}>
            {ch === " " ? " " : ch}
          </span>
        ))}
      </p>
      {sub && (
        <span className="praise-sub relative mt-4 rounded-full bg-ink px-5 py-2 font-display text-2xl font-medium tracking-tight text-brand shadow-lift" style={{ "--i": word.length } as CSSProperties}>
          {sub}
        </span>
      )}
    </div>
  );
}

/* Pick a word by how well the level went. */
export function praiseFor(pts: number) {
  if (pts >= 1100) return "flawless!";
  if (pts >= 900) return "airtight!";
  if (pts >= 600) return "locked!";
  return "secured!";
}

/* The cracked moment: the screen blurs, a red vignette pulses, then clears. */
export function CrackFlash() {
  return (
    <div aria-hidden className="crack-flash pointer-events-none fixed inset-0 z-50">
      <div className="absolute inset-0 shadow-[inset_0_0_160px_40px_#f2555acc]" />
    </div>
  );
}
