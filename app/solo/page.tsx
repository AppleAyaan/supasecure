"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button, Card, Caption, Progress, Sql, Wordmark, cx } from "@/components/ui";
import { Praise, CrackFlash, praiseFor } from "@/components/fx";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Tilt } from "@/components/Tilt";
import { VaultDoor } from "@/components/VaultDoor";
import { Confetti } from "@/components/Confetti";
import { Terminal } from "@/components/solo/Terminal";
import { sfx } from "@/lib/sfx";
import { useSaved, saveRun } from "@/lib/store";
import {
  ALL_LEVELS, SOLO, FLAG, buildScript, check, dailyLevels, fmtTime, levelScore, makeCode, rankFor, rulesFor, shipSql, utcDay,
  type Mode,
} from "@/lib/solo";
import type { Level, Verdict } from "@/components/landing/rules";

type Step = "brief" | "attack1" | "fix" | "attack2" | "won";

export default function Solo() {
  const [mode, setMode] = useState<Mode | null>(null);
  return (
    <div className="ambient flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-6">
        <header className="flex items-center justify-between">
          <Wordmark />
          <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-fg-subtle">Solo</span>
        </header>
        {mode ? <Run key={mode} mode={mode} exit={() => setMode(null)} /> : <Menu pick={setMode} />}
      </main>
    </div>
  );
}

const MODE_CHIP: Record<Mode, string> = {
  easy: "bg-[linear-gradient(180deg,#6ae6ad,#33c47f)] text-ink [--edge:#1a9460]",
  hard: "bg-[linear-gradient(180deg,#2a2a2a,#0a0a0a)] text-white [--edge:#000]",
  daily: "bg-[linear-gradient(180deg,#ffd978,#f5b02e)] text-ink [--edge:#c98a12]",
};

function Menu({ pick }: { pick: (m: Mode) => void }) {
  const saved = useSaved();
  const best = saved.runs[0];
  const today = useSyncExternalStore(() => () => {}, () => utcDay(), () => "");
  const doneToday = saved.daily.last === today;
  const opts: { m: Mode; title: string; body: string }[] = [
    { m: "easy", title: "Classic", body: "5 levels with hints and presets. Start here." },
    { m: "hard", title: "Hard mode", body: "No presets, hints cost double, 1.5x points." },
    { m: "daily", title: "Daily challenge", body: `Today's 3 levels, same for everyone. ${doneToday ? "Done today. Play again to improve." : "Keep your streak alive."}` },
  ];
  return (
    <>
      <div className="animate-rise pt-4">
        <h1 className="pt-6 text-[clamp(2.8rem,9vw,5rem)] font-display font-medium lowercase leading-[0.9] tracking-[-0.055em]">
          <span className="grain-text">hack it.</span><br /><span className="grain-text [--grain-from:#0a7a50] [--grain-to:#2bb87a]">then fix it.</span>
        </h1>
        <p className="mt-4 max-w-[44ch] text-lg text-fg-muted">
          A broken Supabase app, a real attack, and one rule between them. No signup, nothing to install, no real data.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {opts.map((o, k) => (
          <div key={o.m} className="animate-pop" style={{ animationDelay: `${120 + k * 90}ms` }}>
            <Tilt className="h-full rounded-lg" max={10}>
              <button
                onClick={() => { sfx.unlock(); sfx.pop(); pick(o.m); }}
                className="card group flex h-full w-full flex-col rounded-lg p-6 text-left transition-[transform,box-shadow] duration-300 ease-spring hover:shadow-lift active:scale-[0.96]"
              >
                <span className={cx("mb-8 flex size-12 items-center justify-center rounded-2xl font-display text-xl font-semibold shadow-[inset_0_1px_0_#ffffff60,0_3px_0_var(--edge)] transition-transform duration-500 ease-spring group-hover:-rotate-6 group-hover:scale-110", MODE_CHIP[o.m])}>
                  {o.m === "easy" ? "1" : o.m === "hard" ? "2×" : "☀"}
                </span>
                <p className="font-display text-title font-medium">{o.title}</p>
                <p className="mt-1 text-fg-muted">{o.body}</p>
              </button>
            </Tilt>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
        {best && <span>Best run: <b className="text-fg">{best.score}</b> pts · {fmtTime(best.secs)}</span>}
        {saved.daily.streak > 0 && <span>Daily streak: <b className="text-fg">{saved.daily.streak}</b></span>}
        <Link href="/play" className="underline underline-offset-4">Playing with a group? Join live</Link>
      </div>
    </>
  );
}

function Run({ mode, exit }: { mode: Mode; exit: () => void }) {
  const hard = mode === "hard";
  const levels = useMemo<Level[]>(() => (mode === "daily" ? dailyLevels(utcDay()) : ALL_LEVELS), [mode]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [muted, setMuted] = useState(false);
  const [done, setDone] = useState(false);
  const [total, setTotal] = useState(0);

  const play = (f: () => void) => { if (!muted) f(); };

  const levelDone = (pts: number, secsUsed: number) => {
    const s = score + pts;
    setScore(s);
    setTotal((t) => t + secsUsed);
    if (i + 1 >= levels.length) {
      const secs = total + secsUsed;
      saveRun({ score: s, levels: levels.length, secs, mode, at: Date.now() }, utcDay());
      setDone(true);
    } else setI(i + 1);
  };

  if (done) return <Finish mode={mode} score={score} secs={total} n={levels.length} exit={exit} />;
  return (
    <>
      <div className="flex items-center justify-between text-sm">
        <button onClick={exit} className="rounded-full px-1 text-fg-muted transition-transform duration-200 ease-spring hover:text-fg active:scale-90">← Menu</button>
        <div className="flex items-center gap-3 text-fg-muted">
          <span>{mode === "daily" ? "Daily" : hard ? "Hard" : "Classic"} · {i + 1}/{levels.length}</span>
          <button onClick={() => setMuted(!muted)} aria-label="Toggle sound" className="card rounded-full px-3 py-1.5 text-[13px] transition-transform duration-200 ease-spring active:scale-90">{muted ? "Sound off" : "Sound on"}</button>
          <span key={score} className="animate-bump inline-flex items-center rounded-full bg-ink px-3.5 py-1.5 font-display font-medium text-brand shadow-[0_3px_0_#000]">
            <AnimatedNumber value={score} />&nbsp;pts
          </span>
        </div>
      </div>
      <Progress total={levels.length} current={i} done={(k) => k < i} />
      <LevelView key={levels[i]} n={levels[i]} hard={hard} play={play} onDone={levelDone} last={i + 1 >= levels.length} />
    </>
  );
}

function LevelView({ n, hard, play, onDone, last }: { n: Level; hard: boolean; play: (f: () => void) => void; onDone: (pts: number, secs: number) => void; last: boolean }) {
  const meta = SOLO[n];
  const info = rulesFor(n);
  const [step, setStep] = useState<Step>("brief");
  const [rule, setRule] = useState(info.start);
  const [live, setLive] = useState(info.start);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [lines, setLines] = useState<ReturnType<typeof buildScript>>([]);
  const [run, setRun] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [hints, setHints] = useState(0);
  const [solved, setSolved] = useState(false);
  const [shake, setShake] = useState(false);
  const [copied, setCopied] = useState(false);
  const [won, setWon] = useState({ pts: 0, secs: 0 });
  const start = useRef(0);

  const launch = (r: string, next: Step) => {
    if (!start.current) start.current = Date.now();
    const v = check(n, r);
    setVerdict(v);
    setLines(buildScript(n, v));
    setRun((x) => x + 1);
    setStep(next);
  };
  const onLine = (l: { tone: string; t: string }) => {
    if (l.t.includes("ACCESS GRANTED")) play(sfx.crack);
    else if (l.t.includes("ACCESS DENIED")) play(sfx.safe);
    else if (l.tone === "cmd") play(sfx.tick);
  };
  const afterAttack1 = () => { setShake(true); setTimeout(() => setShake(false), 600); setStep("fix"); };
  const afterAttack2 = () => {
    if (verdict && !verdict.cracked && !verdict.incomplete) {
      const secs = Math.round((Date.now() - start.current) / 1000);
      setWon({ secs, pts: levelScore({ attempts, hints, usedSolution: solved, secs, hard }) });
      play(sfx.win);
      navigator.vibrate?.([30, 40, 60]);
      setStep("won");
    }
    else { setAttempts((a) => a + 1); setStep("fix"); }
  };
  const submit = () => { setLive(rule); launch(rule, "attack2"); };
  const showCracked = step === "attack1" || (step === "fix" && verdict?.cracked);
  const doorState = step === "won" ? "locked" : showCracked ? "cracked" : "idle";

  return (
    <div className={cx("animate-pop flex flex-col gap-5", shake && "animate-shake")}>
      {step === "won" && <Confetti />}
      {step === "won" && <Praise word={praiseFor(won.pts)} sub={`+${won.pts}`} />}
      {step === "attack1" && shake && <CrackFlash />}
      <div>
        <Caption>Level {n}</Caption>
        <h2 className="font-display text-headline font-medium">{info.name}</h2>
        <p className="mt-1 text-fg-muted">{meta.story.replace(/`/g, "")}</p>
      </div>

      <Card className="flex items-center gap-4 p-4">
        <VaultDoor size={92} state={doorState} spin={step === "attack1" || step === "attack2"}>
          <span className="font-mono text-[9px] font-bold text-white">{FLAG}</span>
        </VaultDoor>
        <div className="min-w-0 text-sm">
          <Caption>{meta.table === "vault" ? "vault" : "members"} · {meta.command} policy · live</Caption>
          <pre className="mt-1 whitespace-pre-wrap break-words font-mono"><Sql>{live}</Sql></pre>
        </div>
      </Card>

      {step === "brief" && (
        <Button variant="danger" onClick={() => launch(info.start, "attack1")} className="text-lg">Hack it first →</Button>
      )}

      {(step === "attack1" || step === "attack2") && <Terminal key={run} lines={lines} onLine={onLine} onDone={step === "attack1" ? afterAttack1 : afterAttack2} />}

      {step === "fix" && (
        <>
          {verdict && (
            <Card className={cx("animate-rise p-4", verdict.incomplete ? "border-warning/40" : "border-danger/30")}>
              <Caption className={verdict.incomplete ? "text-warning-ink" : "text-danger-ink"}>
                {verdict.incomplete ? "Blocked, but your app broke" : `Cracked by ${verdict.attacker} · ${verdict.method}`}
              </Caption>
              <p className="mt-1">{verdict.why}</p>
            </Card>
          )}
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium text-fg-muted">Your fix · {info.field}</span>
            <div className="flex items-start rounded-md border border-line bg-surface-2 px-3 font-mono focus-within:border-ink focus-within:bg-white">
              <span className="py-3 text-fg-subtle">(</span>
              <textarea value={rule} onChange={(e) => setRule(e.target.value)} rows={2} spellCheck={false} maxLength={200}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && rule.trim()) { e.preventDefault(); submit(); } }}
                className="min-w-0 flex-1 resize-none bg-transparent px-1 py-3 outline-none" aria-label="Policy condition" />
              <span className="py-3 text-fg-subtle">)</span>
            </div>
          </label>
          {!hard && (
            <div className="flex flex-wrap gap-2">
              {info.presets.map((p) => (
                <button key={p} onClick={() => { setRule(p); play(sfx.pop); }} className="rounded-lg bg-white/80 px-3 py-2 text-left text-sm shadow-[0_2px_0_#d6d6cf] transition-transform duration-200 ease-spring hover:-translate-y-0.5 active:translate-y-0.5 active:scale-95"><Sql>{p}</Sql></button>
              ))}
            </div>
          )}
          {hints > 0 && <p className="animate-rise rounded-md bg-surface-2 p-3 text-sm">Hint: {meta.hint}</p>}
          {solved && <p className="animate-rise rounded-md bg-surface-2 p-3 text-sm">Answer: <Sql>{meta.solution}</Sql></p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="success" onClick={submit} disabled={!rule.trim()} className="flex-1">Deploy fix</Button>
            <Button variant="secondary" onClick={() => setHints(hints + 1)}>Hint (-{hard ? 200 : 100})</Button>
            <Button variant="ghost" onClick={() => { setSolved(true); setRule(meta.solution); }}>Show answer</Button>
          </div>
        </>
      )}

      {step === "won" && (
        <Card className="animate-pop flex flex-col gap-4 border-brand/30 p-5 [animation-delay:900ms]">
          <p className="font-display text-headline font-medium text-brand-ink">Vault secured · +<AnimatedNumber value={won.pts} from={0} duration={1200} /></p>
          <p>{meta.lesson.replace(/`/g, "")}</p>
          <div>
            <Caption>Ship it: paste into your Supabase SQL editor</Caption>
            <pre className="mt-1 overflow-x-auto rounded-md bg-ink p-3 font-mono text-[13px] text-brand">{shipSql(n, live)}</pre>
            <button onClick={() => { navigator.clipboard?.writeText(shipSql(n, live)); setCopied(true); }} className="mt-2 text-sm underline underline-offset-4">
              {copied ? "Copied" : "Copy SQL"}
            </button>
          </div>
          <Button variant="success" onClick={() => onDone(won.pts, won.secs)} className="text-lg">{last ? "Finish run →" : "Next level →"}</Button>
        </Card>
      )}
    </div>
  );
}

const CHECKLIST = [
  "Is RLS enabled on every table in the public schema?",
  "Does any policy say `using (true)` on private data?",
  "Do any policies rely on `user_metadata`? Move roles to `app_metadata`.",
  "Can anyone insert into your membership or roles tables?",
  "Is the service_role key anywhere in client code?",
];

function Finish({ mode, score, secs, n, exit }: { mode: Mode; score: number; secs: number; n: number; exit: () => void }) {
  const code = makeCode(n, score, secs, mode);
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "" : `${location.origin}/r/${code}`;
  const text = `I secured ${n} Supabase vaults in ${fmtTime(secs)} and scored ${score} on SupaSecure. Can you beat it?`;
  return (
    <div className="animate-rise flex flex-col gap-5">
      <Confetti count={48} />
      <div>
        <Caption>Run complete</Caption>
        <h2 className="text-[clamp(2.6rem,8vw,4.4rem)] font-display font-medium lowercase leading-[0.9] tracking-[-0.05em]"><span className="grain-text">{rankFor(score, n)}</span></h2>
        <p className="mt-2 text-lg text-fg-muted"><b className="text-fg">{score}</b> pts · {n} levels · {fmtTime(secs)}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/card?c=${code}`} alt="Your result card" className="w-full rounded-xl border border-line" width={1200} height={630} />
      <div className="flex flex-wrap gap-2">
        <Button variant="success" onClick={() => { navigator.clipboard?.writeText(`${text} ${url}`); setCopied(true); }}>{copied ? "Link copied" : "Copy share link"}</Button>
        <a className="candy relative inline-flex items-center overflow-hidden rounded-full bg-[linear-gradient(180deg,#2a2a2a,#0a0a0a)] px-6 py-3.5 font-display font-medium text-white [--edge:#000]" target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}>Post on X</a>
        <Button variant="secondary" onClick={exit}>Play again</Button>
      </div>
      <Card className="p-5">
        <p className="text-title font-bold">Now audit your real project</p>
        <ul className="mt-3 grid gap-2 text-fg-muted">
          {CHECKLIST.map((c) => <li key={c} className="flex gap-2"><span className="text-brand-ink">✓</span>{c.replace(/`/g, "")}</li>)}
        </ul>
      </Card>
    </div>
  );
}
