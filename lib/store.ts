import { useSyncExternalStore } from "react";
import type { Mode } from "./solo";

/* Tiny localStorage store for solo runs: personal best, top runs, daily streak. */

export type Run = { score: number; levels: number; secs: number; mode: Mode; at: number };
export type Saved = { runs: Run[]; daily: { last: string; streak: number; best: number } };

const KEY = "supasecure.solo.v1";
const EMPTY: Saved = { runs: [], daily: { last: "", streak: 0, best: 0 } };

let raw: string | null = null;
let cache: Saved = EMPTY;
const listeners = new Set<() => void>();

function read(): Saved {
  let s: string | null = null;
  try {
    s = localStorage.getItem(KEY);
  } catch {}
  if (s === raw) return cache;
  raw = s;
  try {
    cache = s ? { ...EMPTY, ...JSON.parse(s) } : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export const useSaved = () => useSyncExternalStore(subscribe, read, () => EMPTY);

const dayBefore = (day: string) => new Date(Date.parse(day) - 864e5).toISOString().slice(0, 10);

export function saveRun(run: Run, today: string) {
  const cur = read();
  const runs = [...cur.runs, run].sort((a, b) => b.score - a.score).slice(0, 5);
  let daily = cur.daily;
  if (run.mode === "daily") {
    const streak = daily.last === today ? daily.streak : daily.last === dayBefore(today) ? daily.streak + 1 : 1;
    daily = { last: today, streak, best: daily.last === today ? Math.max(daily.best, run.score) : run.score };
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ runs, daily }));
  } catch {}
  listeners.forEach((l) => l());
}
