"use client";

import { useEffect, useRef, useState } from "react";
import type { Line, Tone } from "@/lib/solo";

const TONE: Record<Tone, string> = {
  cmd: "text-white",
  dim: "text-white/45",
  ok: "text-brand",
  bad: "text-[#ff6b72]",
  data: "text-[#ffb3b6]",
  warn: "text-warning",
};

/* Plays a script line by line, then calls onDone. Remount with a new key to replay. */
export function Terminal({ lines, onDone, onLine }: { lines: Line[]; onDone: () => void; onLine?: (l: Line) => void }) {
  const [n, setN] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const cb = useRef({ onDone, onLine });
  useEffect(() => {
    cb.current = { onDone, onLine };
  });

  useEffect(() => {
    if (n >= lines.length) {
      const t = setTimeout(() => cb.current.onDone(), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      cb.current.onLine?.(lines[n]);
      setN(n + 1);
    }, lines[n].wait);
    return () => clearTimeout(t);
  }, [n, lines]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [n]);

  return (
    <div className="h-64 overflow-y-auto rounded-xl bg-ink p-4 font-mono text-[13px] leading-relaxed" aria-live="polite">
      {lines.slice(0, n).map((l, i) => (
        <p key={i} className={`animate-rise whitespace-pre-wrap break-all ${TONE[l.tone]} ${l.t.includes("ACCESS") || l.t === "LOCKED OUT" ? "mt-1 text-lg font-black tracking-widest" : ""}`}>
          {l.t}
        </p>
      ))}
      {n < lines.length && <span className="cursor-blink text-brand" />}
      <div ref={end} />
    </div>
  );
}
