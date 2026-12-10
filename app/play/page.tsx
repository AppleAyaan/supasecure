"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase, supabaseConfigured, visitor, type Attack, type Player } from "@/lib/supabase";
import { LEVELS, levelInfo, nextLevel } from "@/lib/levels";
import { STATUS, splitExplanation } from "@/lib/status";
import { Badge, Button, Caption, Card, Progress, Sql, StatusIcon, Wordmark, type Tone } from "@/components/ui";
import { Praise, CrackFlash } from "@/components/fx";
import { sfx, sound } from "@/lib/sfx";
import { VaultDoor, type VaultState } from "@/components/VaultDoor";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Tilt } from "@/components/Tilt";
import { Confetti } from "@/components/Confetti";

const COOLDOWN_MS = 5000;
const TONE: Record<Player["status"], Tone> = { pending: "neutral", safe: "brand", cracked: "danger", locked_out: "warning" };
const DOOR: Record<Player["status"], VaultState> = { pending: "idle", safe: "locked", cracked: "cracked", locked_out: "warning" };
const HELP: Record<Player["status"], string> = {
  pending: "Rule deployed. Launch Mallory to test it.",
  safe: "Mallory tried everything and bounced off.",
  cracked: "Mallory got your flag. Read why below and try again.",
  locked_out: "Attackers are out, but so are you. The owner must still read the flag.",
};

type Check = { ok: boolean; text: string };

export default function Play() {
  const [player, setPlayerState] = useState<Player | null>(null);
  const [attack, setAttack] = useState<Attack | null>(null);
  const [name, setName] = useState("");
  const [rule, setRule] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [boot, setBoot] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [justJoined, setJustJoined] = useState(false);
  const [attacking, setAttacking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [fx, setFx] = useState<{ kind: "cracked" | "safe"; key: number } | null>(null);
  const playerRef = useRef<Player | null>(null);

  // Every player update goes through here so status changes trigger feedback.
  const setPlayer = useCallback((p: Player | null) => {
    const prev = playerRef.current;
    playerRef.current = p;
    setPlayerState(p);
    if (!p || !prev || prev.id !== p.id || prev.status === p.status) return;
    if (p.status === "cracked") {
      navigator.vibrate?.([80, 40, 140]);
      sfx.crack();
      setFx({ kind: "cracked", key: Date.now() });
    } else if (p.status === "safe") {
      navigator.vibrate?.([30, 40, 60]);
      sfx.win();
      setFx({ kind: "safe", key: Date.now() });
    }
  }, []);

  // 1. sign in anonymously, then load my player row if it exists
  useEffect(() => {
    if (!supabaseConfigured) return;
    (async () => {
      setBoot(["› establishing anonymous session"]);
      let { data } = await supabase.auth.getSession();
      if (!data.session) {
        const res = await supabase.auth.signInAnonymously();
        if (res.error) return setError(res.error.message);
        data = { session: res.data.session };
      }
      setBoot((b) => [...b, "✓ session", "› locating your vault"]);
      const { data: p } = await supabase.from("players").select("*").eq("owner", data.session!.user.id).maybeSingle();
      setPlayer(p);
      setLoading(false);
    })();
  }, [setPlayer]);

  const playerId = player?.id;

  // 2. live updates for my row and my attacks
  useEffect(() => {
    if (!playerId) return;
    supabase
      .from("attacks")
      .select("*")
      .eq("player_id", playerId)
      .not("explanation", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setAttack(data));

    const channel = supabase
      .channel(`player-${playerId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "players", filter: `id=eq.${playerId}` },
        (msg) => setPlayer(msg.new as Player),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "attacks", filter: `player_id=eq.${playerId}` },
        (msg) => {
          const a = msg.new as Attack;
          if (a.explanation) setAttack(a);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [playerId, setPlayer]);

  // cooldown ticker for Launch Mallory
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1000)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const refresh = useCallback(
    async (id: string) => {
      const { data } = await supabase.from("players").select("*").eq("id", id).single();
      if (data) setPlayer(data);
    },
    [setPlayer],
  );

  // Read my own vault. If I can't see my flag, I've locked myself out.
  const readFlag = async (p: Player): Promise<Check> => {
    const { data, error } = await supabase.from(p.vault).select("secret");
    const flag = data?.find((r) => String(r.secret).includes("FLAG{"))?.secret as string | undefined;
    if (error || !flag) return { ok: false, text: "You locked yourself out too That doesn't count as safe." };
    // Level 3: logged-out visitors must still see the public notice.
    if (p.level === 3) {
      // select * (no column filter) so a stale API schema cache can't break this
      const { data: rows } = await visitor.from(p.vault).select("*");
      if (!rows?.some((r) => r.is_public)) {
        return { ok: false, text: "Your public notice is hidden from visitors too Public rows must stay readable by anyone." };
      }
    }
    return { ok: true, text: flag };
  };

  const checkVault = async (p: Player) => {
    const result = await readFlag(p);
    setCheck(result);
    await supabase.rpc("mark_owner_ok", { p_id: p.id, ok: result.ok });
    await refresh(p.id);
  };

  const join = () =>
    run(async () => {
      const { data: id, error } = await supabase.rpc("create_vault", { p_name: name });
      if (error) throw error;
      const { data } = await supabase.from("players").select("*").eq("id", id).single();
      if (data) {
        setPlayer(data);
        setJustJoined(true);
        // the API may need a moment to see the brand-new table
        for (let i = 0; i < 5; i++) {
          const r = await readFlag(data);
          if (r.ok) return setCheck(r);
          await new Promise((res) => setTimeout(res, 600));
        }
      }
    });

  const deploy = () =>
    run(async () => {
      if (!player) return;
      const lvl = levelInfo(player.level);
      const { error } = await supabase.rpc("set_policy", {
        p_id: player.id,
        p_kind: lvl.kind,
        p_using: lvl.kind === "select" ? rule : null,
        p_check: lvl.kind === "member_insert" ? rule : null,
      });
      if (error) throw error;
      setJustJoined(false);
      await checkVault(player);
    });

  // Solo mode: anyone can trigger Mallory from their phone.
  const launchMallory = async () => {
    if (!player || attacking || cooldown > 0) return;
    setAttacking(true);
    setCooldown(COOLDOWN_MS);
    setError(null);
    const { error } = await supabase.functions.invoke("attack", { method: "POST" });
    if (error) setError(`attack failed: ${error.message}`);
    await refresh(player.id);
    setAttacking(false);
  };

  const goNext = () =>
    run(async () => {
      if (!player) return;
      const next = nextLevel(player.level);
      if (!next) return;
      const { error } = await supabase.rpc("set_level", { p_id: player.id, p_level: next.n });
      if (error) throw error;
      setCheck(null);
      setAttack(null);
      setRule("");
      await refresh(player.id);
    });

  /* ─────────────────────────── screens ─────────────────────────── */

  if (!supabaseConfigured) {
    return (
      <Shell>
        <p className="font-mono text-warning-ink">Supabase env vars are missing.</p>
      </Shell>
    );
  }

  if (loading) {
    return (
      <Shell>
        <div className="mt-24 flex flex-col items-center gap-8">
          <VaultDoor size={140} />
          <div className="w-full max-w-64 font-mono text-sm">
            {boot.map((l, i) => (
              <p key={i} className={`animate-rise ${l.startsWith("✓") ? "text-brand-ink" : "text-fg-muted"}`}>
                {l}
              </p>
            ))}
            {error ? <p className="text-danger-ink">{error}</p> : <p className="cursor-blink text-fg-subtle" />}
          </div>
        </div>
      </Shell>
    );
  }

  // join
  if (!player) {
    return (
      <Shell>
        <div className="mt-2 flex flex-col">
          <p className="animate-rise text-sm font-medium text-fg-muted">A game about row level security</p>
          <h1 className="animate-rise mt-2 text-[3.8rem] font-display font-medium lowercase leading-[0.86] tracking-[-0.06em]">
            <span className="grain-text">lock your</span>
            <br />
            <span className="grain-text">vault.</span>
          </h1>
          <div className="-mx-5 mt-1 flex justify-center">
            <Tilt className="rounded-full" max={14}>
              <div className="animate-rise">
                <VaultDoor size={230} />
              </div>
            </Tilt>
          </div>
          <p className="text-fg-muted">
            Mallory, an AI attacker, wants the flag inside. Write the Postgres rules that keep her out.
          </p>
        </div>
        <Card className="animate-rise flex flex-col gap-3 p-4">
          <label htmlFor="name" className="text-sm font-medium">
            Your hacker name
          </label>
          <input
            id="name"
            className="rounded-md border border-line bg-surface-2 px-4 py-3.5 font-mono text-lg outline-none transition focus:border-ink focus:bg-white focus:ring-4 focus:ring-ink/5"
            placeholder="zero_cool"
            maxLength={24}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && name.trim() && !busy && join()}
          />
          <Button variant="success" onClick={join} disabled={busy || !name.trim()}>
            {busy ? "Provisioning vault…" : "Create my vault"}
          </Button>
        </Card>
        <ol className="grid gap-2.5 text-[15px]">
          {["Write a rule for your vault", "Launch Mallory to attack it", "Stay uncracked, level up"].map((t, i) => (
            <li key={t} className="flex items-center gap-3 text-fg-muted">
              <span className="tabular flex size-6 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white shadow-[0_2px_0_#000]">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
        {error && <ErrorBox>{error}</ErrorBox>}
      </Shell>
    );
  }

  const lvl = levelInfo(player.level);
  const s = STATUS[player.status];
  const next = nextLevel(player.level);
  const isSelect = lvl.kind === "select";
  const current = isSelect ? player.select_policy : player.member_check;
  const { why, fix } = splitExplanation(attack?.explanation ?? null);
  const step = LEVELS.findIndex((l) => l.n === lvl.n);
  const cleared = player.status === "safe" && player.owner_ok;

  return (
    <Shell>
      {/* feedback layers */}
      {fx?.kind === "cracked" && (
        <CrackFlash key={fx.key} />
      )}
      {fx?.kind === "safe" && <Confetti key={fx.key} />}
      {fx?.kind === "safe" && <Praise key={`p${fx.key}`} word="held!" sub="Mallory bounced" />}

      {/* top bar */}
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-fg-muted">
          <span className="size-2 rounded-full bg-brand" /> {player.name}
        </span>
        <span key={player.points} className="animate-bump inline-flex items-center rounded-full bg-ink px-3.5 py-1.5 font-display font-medium text-brand shadow-[0_3px_0_#000]">
          <AnimatedNumber value={player.points} />&nbsp;pts
        </span>
      </div>

      {/* level */}
      <div className="animate-rise">
        <Progress total={LEVELS.length} current={step} done={(i) => player.cleared.includes(LEVELS[i].n)} />
        <Caption className="mt-5">
          level {lvl.n} of {LEVELS.length}
        </Caption>
        <h2 className="mt-1 font-display text-headline font-medium">{lvl.title}</h2>
        <p className="mt-2 leading-relaxed text-fg-muted">{lvl.goal}</p>
      </div>

      {/* status hero */}
      <Card
        key={player.status}
        className={`relative flex items-center gap-4 overflow-hidden p-4 ${player.status === "cracked" ? "animate-crack border-danger/40" : ""}`}
      >
        <VaultDoor size={84} state={DOOR[player.status]} spin={attacking} />
        <div className="min-w-0">
          <Badge tone={TONE[player.status]} className="text-lg font-semibold">
            <StatusIcon status={player.status} className={player.status === "safe" ? "animate-slam" : ""} /> {s.label}
          </Badge>
          <p className="mt-2 text-sm text-fg-muted">{attacking ? "Mallory is probing your vault…" : HELP[player.status]}</p>
        </div>
        {attacking && <span className="animate-scan absolute inset-y-0 left-0 w-1/3 bg-danger/15 blur-xl" />}
      </Card>

      {/* the flag reveal after joining */}
      {justJoined && check?.ok && (
        <Card className="animate-rise border-brand/30 p-4">
          <Caption className="text-brand-ink">your vault is live · this is what Mallory wants</Caption>
          <p className="mt-2 font-mono text-2xl font-bold text-brand-ink">{check.text}</p>
          <p className="mt-2 text-sm text-fg-muted">Right now anyone can read it. Write a rule below, deploy, then launch Mallory.</p>
        </Card>
      )}

      {/* explanation */}
      {player.status === "cracked" && why && (
        <Card className="animate-rise border-danger/30 p-4">
          <Caption className="text-danger-ink">Cracked by {attack?.attacker} · here&apos;s how</Caption>
          <p className="mt-2 leading-snug">{why}</p>
          {fix && (
            <details className="group mt-3">
              <summary className="cursor-pointer list-none font-mono text-sm text-fg-subtle">
                <span className="inline-block transition-transform group-open:rotate-90">›</span> show the fix
              </summary>
              <p className="mt-2 rounded-sm bg-surface-2 px-3 py-2 text-sm">
                <Sql>{fix}</Sql>
              </p>
            </details>
          )}
        </Card>
      )}

      {/* policies */}
      {!isSelect && <Policy label="vault select policy · fixed" kw="USING" text={player.select_policy} />}
      <Policy label={isSelect ? "vault select policy · live" : "members insert policy · live"} kw={isSelect ? "USING" : "WITH CHECK"} text={current} />

      {/* editor */}
      <Card className="p-4">
        <label htmlFor="rule">
          <Caption>your new rule</Caption>
        </label>
        <div className="mt-2 rounded-md border border-line bg-surface-2 p-3 font-mono transition focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/5">
          <span className="text-info">{isSelect ? "USING" : "WITH CHECK"}</span> <span className="text-fg-subtle">(</span>
          <textarea
            id="rule"
            className="block w-full resize-none bg-transparent py-1 pl-4 text-brand-ink outline-none placeholder:text-fg-subtle"
            rows={3}
            maxLength={200}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="write a condition…"
            value={rule}
            onChange={(e) => setRule(e.target.value)}
          />
          <span className="text-fg-subtle">)</span>
          <span className="tabular float-right text-xs text-fg-subtle">{rule.length}/200</span>
        </div>
        <p className="mt-3 text-sm text-fg-muted">Hint: {lvl.hint}</p>
        <button
          onClick={() => run(() => checkVault(player))}
          disabled={busy}
          className="mt-3 font-mono text-sm text-fg-muted underline decoration-line-strong underline-offset-4 transition hover:text-fg disabled:opacity-40"
        >
          check I can still read my vault →
        </button>
      </Card>

      {error && <ErrorBox>{error}</ErrorBox>}
      {check && !justJoined && (
        <Card className={`animate-rise p-4 font-mono ${check.ok ? "border-brand/30 text-brand-ink" : "border-warning/40 text-warning-ink"}`}>
          {check.ok ? (
            <>
              <Caption className="text-brand-ink">you can still read your flag</Caption>
              <p className="mt-1 text-xl font-bold">{check.text}</p>
            </>
          ) : (
            <p>{check.text}</p>
          )}
        </Card>
      )}

      {cleared &&
        (next ? (
          <Button variant="success" onClick={goNext} disabled={busy} className="animate-rise text-lg">
            Level {next.n}: {next.title} →
          </Button>
        ) : (
          <Card className="animate-rise border-brand/30 p-6 text-center">
            <p className="text-title font-bold text-brand-ink">All levels cleared</p>
            <p className="text-fg-muted">Mallory is filing a complaint.</p>
          </Card>
        ))}

      {/* sticky action bar */}
      <div className="sticky bottom-0 z-30 -mx-5 mt-auto border-t border-line bg-bg/80 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={deploy} disabled={busy || !rule.trim()} className="whitespace-nowrap px-3 text-[15px]">
            {busy ? "Deploying…" : "Deploy rule"}
          </Button>
          <Button variant="danger" onClick={launchMallory} disabled={attacking || cooldown > 0} className="whitespace-nowrap px-3 text-[15px]">
            {attacking ? "Attacking…" : cooldown > 0 ? `Reloading ${Math.ceil(cooldown / 1000)}s` : "Launch Mallory"}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-fg-subtle">Playing solo? Deploy a rule, then hit Launch Mallory.</p>
      </div>
    </Shell>
  );
}

function SoundToggle() {
  const muted = useSyncExternalStore(sound.subscribe, sound.get, () => false);
  return (
    <button
      onClick={() => {
        const m = !muted;
        sound.set(m);
        if (!m) sfx.pop();
      }}
      aria-pressed={!muted}
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      className="card flex size-9 items-center justify-center rounded-full transition-transform duration-200 ease-spring active:scale-90"
    >
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
        {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>}
      </svg>
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="ambient flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 pt-5">
        <header className="flex items-center justify-between">
          <Wordmark />
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-[0.14em] text-fg-subtle">
              <span className="animate-pulse-soft size-1.5 rounded-full bg-brand" /> Live
            </span>
            <SoundToggle />
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}

function Policy({ label, kw, text }: { label: string; kw: string; text: string | null }) {
  return (
    <div>
      <Caption className="mb-1.5">{label}</Caption>
      <pre className="whitespace-pre-wrap rounded-md border border-line bg-surface-2 p-3 text-sm">
        <span className="font-mono text-info">{kw}</span> <span className="font-mono text-fg-subtle">(</span>
        <Sql>{text}</Sql>
        <span className="font-mono text-fg-subtle">)</span>
      </pre>
    </div>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return <p className="animate-rise rounded-md border border-danger/40 bg-danger-soft p-3 font-mono text-sm text-danger-ink">{children}</p>;
}
