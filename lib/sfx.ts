// Tiny Web Audio sound effects; no audio files. Browsers only allow sound
// after a user gesture, so the host's first click unlocks it.
let ctx: AudioContext | null = null;
let muted = typeof window !== "undefined" && (() => { try { return localStorage.getItem("ss-muted") === "1"; } catch { return false; } })();
const listeners = new Set<() => void>();

/** Global mute, remembered per device. Subscribable for useSyncExternalStore. */
export const sound = {
  get: () => muted,
  set(m: boolean) {
    muted = m;
    try { localStorage.setItem("ss-muted", m ? "1" : "0"); } catch {}
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
};

function audio() {
  if (typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain = 0.15, slideTo?: number) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

export const sfx = {
  unlock: () => audio(),
  crack: () => {
    tone(110, 0, 0.5, "sawtooth", 0.18, 55);
    tone(160, 0.05, 0.4, "square", 0.08, 80);
  },
  safe: () => {
    tone(660, 0, 0.18, "sine", 0.12);
    tone(990, 0.09, 0.35, "sine", 0.1);
  },
  tick: () => tone(1800, 0, 0.03, "square", 0.03),
  /** bright rising arpeggio with a sparkle on top */
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.32, "triangle", 0.11));
    tone(2093, 0.3, 0.5, "sine", 0.05);
    tone(1568, 0.34, 0.45, "sine", 0.04);
  },
  /** soft UI blip */
  pop: () => tone(520, 0, 0.09, "sine", 0.07, 880),
};
