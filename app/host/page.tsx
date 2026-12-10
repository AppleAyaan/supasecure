"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase, supabaseConfigured, type Attack, type Player } from "@/lib/supabase";
import { LEVELS, levelInfo } from "@/lib/levels";
import { STATUS, splitExplanation } from "@/lib/status";
import { sfx } from "@/lib/sfx";
import { Badge, Button, Card, Sql, StatusIcon, Wordmark, cx, type Tone } from "@/components/ui";
import { VaultDoor } from "@/components/VaultDoor";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Confetti } from "@/components/Confetti";
import { Praise, CrackFlash } from "@/components/fx";

const AUTO_SECONDS = 30;
const TONE: Record<Player["status"], Tone> = { pending: "neutral", safe: "brand", cracked: "danger", locked_out: "warning" };

type Crack = { key: number; name: string; level: number; attacker: string; method: string };
type Celebration = { key: number; delta: number };
type Hit = { created_at: string; cracked: boolean };

export default function Host() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [attacks, setAttacks] = useState<Attack[]>([]);
  const [history, setHistory] = useState<Hit[]>([]);
  const [attacking, setAttacking] = useState(false);
  const [auto, setAuto] = useState(false);
  const [countdown, setCountdown] = useState(AUTO_SECONDS);
  const [ticker, setTicker] = useState<{ id: number; text: string; tone?: Tone }[]>([]);
  const [cracks, setCracks] = useState<Crack[]>([]); // takeover queue
  const [celebrate, setCelebrate] = useState<Record<string, Celebration>>({});
  const [lastCracked, setLastCracked] = useState<string | null>(null);
  const [held, setHeld] = useState<{ key: number; name: string; delta: number } | null>(null);
  const lastHeld = useRef(0);
  const [now, setNow] = useState(0); // set after mount; Date.now() isn't prerender-safe
  const playersRef = useRef<Player[]>([]);
  const attackingRef = useRef(false);
  const tickId = useRef(0);
  const playUrl = useSyncExternalStore(
    () => () => {},
    () => `${window.location.origin}/play`,
    () => "",
  );

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  // keep the chart's time axis moving
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  // initial load + realtime
  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.from("players").select("*").then(({ data }) => data && setPlayers(data as Player[]));
    supabase
      .from("attacks")
      .select("*")
      .not("explanation", "is", null)
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data }) => data && setAttacks(data as Attack[]));
    supabase
      .from("attacks")
      .select("created_at,cracked")
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data }) => data && setHistory(data as Hit[]));

    const channel = supabase
      .channel("host")
      .on("postgres_changes", { event: "*", schema: "public", table: "players" }, (msg) => {
        if (msg.eventType === "DELETE") {
          const old = msg.old as Partial<Player>;
          setPlayers((ps) => ps.filter((p) => p.id !== old.id));
          return;
        }
        const p = msg.new as Player;
        const prev = playersRef.current.find((x) => x.id === p.id);
        if (prev && p.status === "safe" && prev.status !== "safe") {
          setCelebrate((c) => ({ ...c, [p.id]: { key: Date.now(), delta: p.points - prev.points } }));
          // one big-screen celebration at a time; rapid follow-ups just get the row pop
          if (Date.now() - lastHeld.current > 2500) {
            lastHeld.current = Date.now();
            sfx.win();
            setHeld({ key: Date.now(), name: p.name, delta: p.points - prev.points });
          } else sfx.safe();
        }
        setPlayers((ps) => [...ps.filter((x) => x.id !== p.id), p]);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attacks" }, (msg) => {
        const a = msg.new as Attack;
        setHistory((h) => [{ created_at: a.created_at, cracked: a.cracked }, ...h].slice(0, 300));
        if (a.cracked) {
          const name = playersRef.current.find((p) => p.id === a.player_id)?.name ?? "someone";
          setCracks((q) => [...q, { key: a.id, name, level: a.level, attacker: a.attacker, method: a.method }]);
          setLastCracked(a.player_id);
        }
        if (a.explanation) setAttacks((as) => [a, ...as].slice(0, 5));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // play the crack takeover queue one at a time
  const current = cracks[0];
  useEffect(() => {
    if (!current) return;
    sfx.crack();
    const t = setTimeout(() => setCracks((q) => q.slice(1)), 2800);
    return () => clearTimeout(t);
  }, [current]);

  const pushTick = (text: string, tone?: Tone) =>
    setTicker((t) => [...t, { id: ++tickId.current, text, tone }].slice(-8));

  const launch = async () => {
    if (attackingRef.current) return;
    sfx.unlock();
    attackingRef.current = true;
    setAttacking(true);

    // stream the queries Mallory is about to run
    const lines = playersRef.current.flatMap((p) => {
      const v = `${p.vault.slice(0, 14)}…`;
      const l = [`anon     select * from ${v}`, `mallory  select * from ${v}`];
      if (p.level === 4) l.push(`mallory  insert into members (me)`);
      return l;
    });
    let i = 0;
    const stream = setInterval(() => {
      if (i < lines.length) {
        pushTick(`› ${lines[i++]}`);
        sfx.tick();
      }
    }, 110);

    const { data, error } = await supabase.functions.invoke("attack", { method: "POST" });
    clearInterval(stream);
    if (error) pushTick(`✗ attack failed: ${error.message}`, "danger");
    else {
      for (const r of (data?.results ?? []) as { name: string; status?: string; cracked_by?: string | null }[]) {
        if (r.status === "cracked") pushTick(`✗ ${r.name}: cracked via ${r.cracked_by}`, "danger");
        else if (r.status === "safe") pushTick(`✓ ${r.name}: held`, "brand");
      }
      pushTick(`done · ${data?.attacked ?? 0} vaults · ${data?.cracked ?? 0} cracked`);
    }
    attackingRef.current = false;
    setAttacking(false);
  };
  const launchRef = useRef(launch);
  useEffect(() => {
    launchRef.current = launch;
  });

  useEffect(() => {
    if (!auto) return;
    let left = AUTO_SECONDS;
    const t = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        left = AUTO_SECONDS;
        launchRef.current();
      }
      setCountdown(left);
    }, 1000);
    return () => {
      clearInterval(t);
      setCountdown(AUTO_SECONDS);
    };
  }, [auto]);

  // clear the "just cracked" tag after 10s
  useEffect(() => {
    if (!lastCracked) return;
    const t = setTimeout(() => setLastCracked(null), 10_000);
    return () => clearTimeout(t);
  }, [lastCracked]);

  const ranked = [...players].sort((a, b) => b.points - a.points || a.created_at.localeCompare(b.created_at));
  const safe = players.filter((p) => p.status === "safe").length;
  const cracked = players.filter((p) => p.status === "cracked").length;
  const pct = (n: number) => (players.length ? Math.round((n / players.length) * 100) : 0);
  const landed = history.filter((h) => h.cracked).length;
  const joinedRecently = now ? players.filter((p) => now - new Date(p.created_at).getTime() < 10 * 60_000).length : 0;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "someone";

  // pixel chart: one column per minute, last 24 minutes
  const buckets = useMemo(() => {
    const COLS = 24;
    const cols = Array.from({ length: COLS }, (_, i) => ({ cracked: 0, held: 0, t: now - (COLS - 1 - i) * 60_000 }));
    for (const h of history) {
      const age = Math.floor((now - new Date(h.created_at).getTime()) / 60_000);
      if (age < 0 || age >= COLS) continue;
      cols[COLS - 1 - age][h.cracked ? "cracked" : "held"]++;
    }
    return cols;
  }, [history, now]);

  // FLIP: animate rows to their new rank
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const prevTops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    rowRefs.current.forEach((el, id) => {
      const top = el.getBoundingClientRect().top;
      const prev = prevTops.current.get(id);
      if (prev !== undefined && prev !== top) {
        el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: "none" }], {
          duration: 700,
          easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        });
      }
      prevTops.current.set(id, top);
    });
  });

  return (
    <main className={cx("relative flex h-screen flex-col gap-4 overflow-hidden bg-bg p-6 2xl:gap-5 2xl:p-8", current && "animate-shake")}>
      {current && <CrackTakeover key={current.key} crack={current} />}
      {current && <CrackFlash key={`f${current.key}`} />}
      {held && !current && (
        <>
          <Confetti key={held.key} count={140} />
          <Praise key={`p${held.key}`} word="held!" sub={`${held.name} +${held.delta}`} />
        </>
      )}

      {/* header */}
      <header className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Wordmark className="[&_span]:text-[26px] 2xl:[&_span]:text-[30px] [&_svg]:size-10" />
            <Badge tone="brand">
              <span className="animate-pulse-soft size-1.5 rounded-full bg-brand" /> Live
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-fg-muted">Write row level security. Survive the attacker.</p>
        </div>
        <div className="flex items-center gap-5">
          <label className="flex cursor-pointer items-center gap-3 text-sm text-fg-muted">
            <span>Auto-attack every {AUTO_SECONDS}s</span>
            {auto && <span className="tabular w-8 font-mono text-fg">{countdown}s</span>}
            <input type="checkbox" checked={auto} onChange={(e) => (sfx.unlock(), setAuto(e.target.checked))} className="peer sr-only" />
            <span className="relative h-[28px] w-[46px] rounded-full bg-surface-3 transition-colors duration-300 peer-checked:bg-ink after:absolute after:left-[2px] after:top-[2px] after:size-6 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-300 after:ease-spring peer-checked:after:translate-x-[18px]" />
          </label>
          <Button onClick={launch} disabled={attacking} className="relative px-7 py-3">
            {attacking && <span className="animate-scan absolute inset-y-0 left-0 w-1/4 bg-white/25 blur-md" />}
            <span className="relative">{attacking ? "Attacking…" : "Launch attack"}</span>
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[15rem_minmax(0,1fr)_20rem] gap-4 2xl:grid-cols-[18rem_minmax(0,1fr)_26rem] 2xl:gap-5">
        {/* left: join + terminal */}
        <section className="flex min-h-0 flex-col gap-4">
          <Card className="flex flex-col items-center gap-3 p-4">
            <div className="w-full">
              <p className="font-medium">Scan to join</p>
              <p className="truncate text-sm text-fg-muted">{playUrl.replace(/^https?:\/\//, "")}</p>
            </div>
            {playUrl && (
              <QRCodeSVG value={playUrl} size={200} style={{ width: "min(200px, 23vh)", height: "auto" }} bgColor="#ffffff" fgColor="#0a0a0a" />
            )}
          </Card>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-ink p-4 font-mono text-[12.5px] leading-6">
            <p className="mb-2 flex items-center gap-1.5 text-[#8a8a8a]">
              <span className="size-2 rounded-full bg-danger" /> mallory
            </p>
            <div className="min-h-0 flex-1 overflow-hidden">
              {ticker.length === 0 && <p className="cursor-blink text-[#8a8a8a]">$</p>}
              {ticker.map((t) => (
                <p
                  key={t.id}
                  className={cx("animate-rise truncate", t.tone === "danger" ? "text-[#ff7a80]" : t.tone === "brand" ? "text-brand" : "text-[#c9c9c9]")}
                >
                  {t.text}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* middle: KPIs, chart, leaderboard */}
        <section className="flex min-h-0 flex-col gap-4">
          <div className="grid grid-cols-4 gap-3">
            <Kpi
              label="Vaults online"
              value={players.length}
              pill={joinedRecently > 0 ? `↗ +${joinedRecently} new` : "none new"}
              tone={joinedRecently > 0 ? "brand" : "neutral"}
              note="Last 10 minutes"
            />
            <Kpi label="Protected" value={safe} pill={`↗ ${pct(safe)}%`} tone="brand" note="Held every attack" />
            <Kpi label="Cracked" value={cracked} pill={`↘ ${pct(cracked)}%`} tone="danger" note="Needs a better rule" />
            <Kpi
              label="Attacks run"
              value={history.length}
              pill={`${history.length ? Math.round((landed / history.length) * 100) : 0}%`}
              tone="neutral"
              note="Share that landed"
            />
          </div>

          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-medium">Attacks tonight</p>
                <p className="text-sm text-fg-muted">Cracked vs held, one column per minute</p>
              </div>
              <div className="flex items-center gap-4 text-sm text-fg-muted">
                <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-ink" /> Cracked</span>
                <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-brand" /> Held</span>
              </div>
            </div>
            <PixelChart buckets={buckets} />
          </Card>

          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <div>
                <p className="font-medium">Leaderboard</p>
                <p className="text-sm text-fg-muted">Ranked by points. Four levels, one vault each.</p>
              </div>
            </div>
            {ranked.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
                <VaultDoor size={110} spin />
                <div>
                  <p className="font-medium">Waiting for players</p>
                  <p className="text-sm text-fg-muted">Scan the QR code, or open /play, to create a vault.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-[2rem_minmax(0,1fr)_5.5rem_8rem_3.5rem] items-center gap-4 border-b border-line px-1 pb-2 text-xs font-medium text-fg-subtle">
                  <span>#</span>
                  <span>Player</span>
                  <span>Progress</span>
                  <span>Status</span>
                  <span className="text-right">Pts</span>
                </div>
                <ol className="min-h-0 flex-1 overflow-hidden">
                  {ranked.map((p, i) => (
                    <li
                      key={p.id}
                      ref={(el) => {
                        if (el) rowRefs.current.set(p.id, el);
                        else rowRefs.current.delete(p.id);
                      }}
                    >
                      <Row player={p} rank={i} celebration={celebrate[p.id]} hot={lastCracked === p.id} />
                    </li>
                  ))}
                </ol>
              </>
            )}
          </Card>
        </section>

        {/* right: attack feed */}
        <Card className="flex min-h-0 flex-col overflow-hidden p-4">
          <p className="font-medium">Live attack log</p>
          <p className="text-sm text-fg-muted">Why each vault got cracked</p>
          <div className="mt-2 min-h-0 flex-1 divide-y divide-line overflow-hidden">
            {attacks.map((a) => {
              const { why, fix } = splitExplanation(a.explanation);
              return (
                <article key={a.id} className="animate-rise flex gap-3 py-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger-ink">
                    <StatusIcon status="cracked" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium leading-tight">{nameOf(a.player_id)}</p>
                    <p className="text-xs text-fg-subtle">
                      L{a.level} · {a.attacker} via {a.method.replace("_", "-")}
                    </p>
                    <p className="mt-1.5 text-[15px] leading-snug text-fg-muted">{why}</p>
                    {fix && (
                      <p className="mt-2 rounded-sm bg-surface-2 px-2.5 py-1.5 text-[13px] leading-snug">
                        <span className="mr-1.5 font-semibold text-brand-ink">Fix</span>
                        <Sql>{fix}</Sql>
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
            {attacks.length === 0 && (
              <p className="py-8 text-center text-sm text-fg-subtle">No vaults cracked yet. Launch an attack.</p>
            )}
          </div>
        </Card>
      </div>
    </main>
  );
}

function Kpi({ label, value, pill, tone, note }: { label: string; value: number; pill: string; tone: Tone; note: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-fg-muted">{label}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <AnimatedNumber value={value} className="text-4xl font-semibold leading-none tracking-tight 2xl:text-5xl" />
        <Badge tone={tone} className="px-2 py-0.5 text-xs">
          {pill}
        </Badge>
      </div>
      <p className="mt-2 truncate text-xs text-fg-subtle">{note}</p>
    </Card>
  );
}

/* Dot-matrix bar chart: black squares are cracked, green are held, grey are empty. */
function PixelChart({ buckets }: { buckets: { cracked: number; held: number; t: number }[] }) {
  const ROWS = 6;
  const peak = Math.max(1, ...buckets.map((b) => b.cracked + b.held));
  const unit = Math.max(1, Math.ceil(peak / ROWS));
  return (
    <div className="mt-3">
      <div className="flex items-end justify-between">
        {buckets.map((b, i) => {
          let c = Math.ceil(b.cracked / unit);
          let h = Math.ceil(b.held / unit);
          if (c + h > ROWS) h = Math.max(0, ROWS - c);
          if (c > ROWS) c = ROWS;
          return (
            <div key={i} className="flex flex-col-reverse gap-[4px]">
              {Array.from({ length: ROWS }, (_, r) => (
                <i
                  key={r}
                  className={cx(
                    "block size-[13px] rounded-[3px] transition-colors duration-500",
                    r < c ? "bg-ink" : r < c + h ? "bg-brand" : "bg-surface-3",
                  )}
                />
              ))}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-fg-subtle">
        <span>{buckets[0].t > 0 ? new Date(buckets[0].t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</span>
        <span>Now</span>
      </div>
    </div>
  );
}

function Row({ player: p, rank, celebration, hot }: { player: Player; rank: number; celebration?: Celebration; hot: boolean }) {
  const s = STATUS[p.status];
  return (
    <div
      key={p.status}
      className={cx(
        "relative grid grid-cols-[2rem_minmax(0,1fr)_5.5rem_8rem_3.5rem] items-center gap-4 border-b border-line px-1 py-2.5 last:border-0",
        p.status === "cracked" && "animate-crack rounded-md bg-danger-soft",
      )}
    >
      {celebration && (
        <div
          key={celebration.key}
          className="animate-sweep pointer-events-none absolute inset-0 rounded-md"
          style={{ background: "linear-gradient(90deg, transparent, #3ecf8e44, transparent) no-repeat", backgroundSize: "50% 100%" }}
        />
      )}
      <span className="tabular text-sm font-medium text-fg-subtle">{rank + 1}</span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 truncate text-lg font-medium leading-tight tracking-tight">
          {p.name}
          {hot && <Badge tone="danger" className="px-2 py-0 text-xs">Just cracked</Badge>}
        </p>
        <p className="truncate text-xs text-fg-subtle">
          L{p.level} · {levelInfo(p.level).title}
        </p>
      </div>
      <div className="flex gap-1">
        {LEVELS.map((l) => (
          <span key={l.n} className={cx("h-1.5 w-4 rounded-full", p.cleared.includes(l.n) ? "bg-brand" : l.n === p.level ? "bg-ink" : "bg-surface-3")} />
        ))}
      </div>
      <Badge tone={TONE[p.status]} className="w-fit">
        <StatusIcon status={p.status} className={p.status === "safe" ? "animate-slam" : ""} /> {s.label}
      </Badge>
      <span className="relative text-right text-lg font-semibold">
        <AnimatedNumber value={p.points} />
        {celebration && celebration.delta > 0 && (
          <span key={celebration.key} className="animate-float-up absolute -top-2 right-0 text-sm font-semibold text-brand-ink">
            +{celebration.delta}
          </span>
        )}
      </span>
    </div>
  );
}

const HEX = "0123456789abcdef";
function CrackTakeover({ crack }: { crack: Crack }) {
  const [flag, setFlag] = useState("FLAG{????????}");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const o = setTimeout(() => setOpen(true), 250);
    const t = setInterval(() => {
      setFlag(`FLAG{${Array.from({ length: 8 }, () => HEX[Math.floor(Math.random() * 16)]).join("")}}`);
    }, 70);
    return () => {
      clearTimeout(o);
      clearInterval(t);
    };
  }, []);

  return (
    <div className="takeover fixed inset-0 z-50 flex items-center justify-center gap-16 overflow-hidden text-white">
      <div className="animate-flash pointer-events-none absolute inset-0 bg-white" />
      <div aria-hidden className="takeover-lines pointer-events-none absolute inset-0" />
      <div className="animate-pop">
        <VaultDoor size={340} state={open ? "cracked" : "idle"}>
          <p className="font-mono text-xl font-bold text-white">{flag}</p>
        </VaultDoor>
      </div>
      <div className="relative max-w-2xl">
        <p className="animate-rise font-mono text-lg uppercase tracking-[0.2em] text-white/80">● Breach detected</p>
        <p className="glitch mt-2 font-display text-8xl font-semibold lowercase leading-[0.86] tracking-[-0.055em] 2xl:text-mega">
          {["vault", "cracked"].map((w, wi) => (
            <span key={w} className="block">
              {[...w].map((ch, i) => (
                <span key={i} className="slam-letter inline-block" style={{ "--i": wi * 5 + i } as React.CSSProperties}>{ch}</span>
              ))}
            </span>
          ))}
        </p>
        <p className="animate-rise mt-6 font-display text-4xl font-medium tracking-tight [animation-delay:500ms]">{crack.name}</p>
        <p className="mt-1 text-xl text-white/80">
          Level {crack.level} · {crack.attacker} via {crack.method.replace("_", "-")}
        </p>
      </div>
    </div>
  );
}
