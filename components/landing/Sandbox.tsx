"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Sql, cx } from "@/components/ui";
import { VaultDoor } from "@/components/VaultDoor";
import { evaluate, LEVELS, type Level, type Verdict } from "./rules";

type Phase = "idle" | "typing" | "attacking" | "done";

const FLAG = "FLAG{7f3a9c1e}";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* Self-playing, then interactive, simulation of one round. Client only. */
export function Sandbox() {
  const [level, setLevel] = useState<Level>(1);
  const [rule, setRule] = useState(LEVELS[1].start);
  const [phase, setPhase] = useState<Phase>("idle");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [points, setPoints] = useState(0);
  const auto = useRef(true); // autoplay until the visitor touches anything
  const run = useRef(0); // cancels stale async steps

  const attack = useCallback(async (lvl: Level, text: string, id: number) => {
    setVerdict(null);
    setPhase("attacking");
    await wait(1400);
    if (id !== run.current) return;
    const v = evaluate(lvl, text);
    setVerdict(v);
    setPhase("done");
    if (!v.cracked) setPoints((p) => p + 100);
  }, []);

  const type = useCallback(async (text: string, id: number) => {
    setPhase("typing");
    for (let i = 0; i <= text.length; i++) {
      if (id !== run.current) return false;
      setRule(text.slice(0, i));
      await wait(45);
    }
    return id === run.current;
  }, []);

  // The autoplay loop: bad rule → cracked → fixed rule → safe.
  useEffect(() => {
    const id = ++run.current;
    (async () => {
      while (auto.current && id === run.current) {
        setLevel(1);
        setPoints(0);
        setVerdict(null);
        await wait(600);
        if (!(await type("auth.uid() is not null", id))) return;
        await wait(400);
        await attack(1, "auth.uid() is not null", id);
        await wait(2600);
        if (!(await type("auth.uid() = owner", id))) return;
        await wait(400);
        await attack(1, "auth.uid() = owner", id);
        await wait(3200);
      }
    })();
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      run.current++;
    };
  }, [attack, type]);

  const takeOver = () => {
    if (!auto.current) return;
    auto.current = false;
    run.current++;
    setPhase("idle");
  };

  const pickLevel = (l: Level) => {
    takeOver();
    setLevel(l);
    setRule(LEVELS[l].start);
    setVerdict(null);
    setPhase("idle");
  };

  const cracked = phase === "done" && verdict?.cracked;
  const safe = phase === "done" && verdict && !verdict.cracked;
  const L = LEVELS[level];

  return (
    <div
      className={cx("card relative grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl md:grid-cols-[1.2fr_1fr]", cracked && "animate-shake")}
      onPointerDown={takeOver}
      onKeyDown={takeOver}
    >
      {/* left: the editor */}
      <div className="flex min-w-0 flex-col gap-4 border-line p-5 md:border-r">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-fg-muted">Try it · sandbox</span>
          <div className="flex gap-1.5" role="tablist" aria-label="Level">
            {([1, 2, 3, 4, 5] as Level[]).map((l) => (
              <button
                key={l}
                role="tab"
                aria-selected={level === l}
                onClick={() => pickLevel(l)}
                className={`size-9 rounded-full font-mono text-sm transition-colors ${
                  level === l ? "bg-ink text-bg" : "bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-title font-semibold">
            Level {level}: {L.name}
          </h3>
          <p className="text-fg-muted">{L.goal}</p>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-fg-muted">{L.field}</span>
          <div className="flex items-center rounded-md border border-line bg-surface-2 px-3 font-mono focus-within:border-ink focus-within:bg-white">
            <span className="text-fg-subtle">(</span>
            <input
              value={rule}
              onChange={(e) => {
                takeOver();
                setRule(e.target.value);
                setVerdict(null);
                setPhase("idle");
              }}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent px-1 py-3 text-fg outline-none"
              aria-label="Policy condition"
            />
            {phase === "typing" && <span className="cursor-blink text-brand-ink">▍</span>}
            <span className="text-fg-subtle">)</span>
          </div>
        </label>

        <div className="flex flex-wrap gap-2">
          {L.presets.map((p) => (
            <button
              key={p}
              onClick={() => {
                takeOver();
                setRule(p);
                setVerdict(null);
                setPhase("idle");
              }}
              className="rounded-sm bg-surface-2 px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-surface-3"
            >
              <Sql>{p}</Sql>
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            takeOver();
            const id = ++run.current;
            attack(level, rule, id);
          }}
          disabled={phase === "attacking"}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-danger px-5 py-3.5 font-semibold text-white transition-transform duration-200 ease-spring active:scale-[0.96] disabled:opacity-50"
        >
          {phase === "attacking" ? "Attacking…" : "Attack my vault"}
        </button>
      </div>

      {/* right: the vault and the attack */}
      <div className="relative flex min-h-[300px] flex-col items-center gap-3 bg-surface-2/60 p-5 text-center">
        <div className="flex w-full items-center justify-between">
          <span className="text-sm font-medium text-fg-muted">vault_you</span>
          <span className="tabular text-sm font-semibold">{points} pts</span>
        </div>
        <VaultDoor size={136} state={cracked ? "cracked" : safe ? "locked" : "idle"} spin={phase === "attacking"}>
          <span className="font-mono text-[9px] font-bold text-white">{FLAG}</span>
        </VaultDoor>
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-2" aria-live="polite">
          {phase === "attacking" && (
            <div className="flex w-full animate-rise flex-col gap-2 text-left font-mono text-sm">
              <span className="text-danger-ink">› anon: select * from vault…</span>
              <span className="text-danger-ink">› mallory: signing in…</span>
              <div className="relative h-1 overflow-hidden rounded-full bg-surface-3">
                <div className="absolute inset-y-0 w-1/4 animate-scan bg-danger" />
              </div>
            </div>
          )}
          {cracked && verdict && (
            <div className="flex animate-slam flex-col items-center gap-1.5">
              <span className="text-3xl font-semibold tracking-tight text-danger-ink">Cracked</span>
              <Badge tone="danger">
                {verdict.attacker} · {verdict.method}
              </Badge>
              <p className="text-sm text-fg-muted">{verdict.why}</p>
            </div>
          )}
          {safe && verdict && (
            <div className="flex animate-slam flex-col items-center gap-1.5">
              <span className="text-3xl font-semibold tracking-tight text-brand-ink">Safe · +100</span>
              <p className="text-sm text-fg-muted">{verdict.why}</p>
            </div>
          )}
          {(phase === "idle" || phase === "typing") && (
            <p className="text-sm text-fg-subtle">Write a rule, then attack your own vault.</p>
          )}
        </div>
      </div>
    </div>
  );
}
