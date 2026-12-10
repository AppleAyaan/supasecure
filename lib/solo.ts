import { evaluate, LEVELS as RULES, type Level, type Verdict } from "@/components/landing/rules";

/* Content + scoring for solo mode. Everything here is pure and client-safe. */

export const ALL_LEVELS: Level[] = [1, 2, 3, 4, 5];
export const FLAG = "FLAG{7f3a9c1e}";

export type Mode = "easy" | "hard" | "daily";

export type SoloLevel = {
  n: Level;
  story: string;
  hint: string;
  solution: string;
  lesson: string;
  table: "vault" | "members";
  policyName: string;
  command: "select" | "insert";
};

export const SOLO: Record<Level, SoloLevel> = {
  1: {
    n: 1,
    story: "Your notes app keeps every user's secrets in one table. The policy says `true`, so the whole internet can read it.",
    hint: "Each row has an owner column. auth.uid() is the logged-in user's id. Compare them.",
    solution: "auth.uid() = owner",
    lesson: "`using (true)` is an open door. Tie every row to the user who owns it.",
    table: "vault",
    policyName: "owners read their own rows",
    command: "select",
  },
  2: {
    n: 2,
    story: "You added teammates. Someone 'fixed' the policy to allow any logged-in user, and Mallory is logged in.",
    hint: "'authenticated' means anyone with an account, not your team. Check the members table.",
    solution: "auth.uid() = owner or auth.uid() in (select user_id from members)",
    lesson: "`authenticated` is not a team. Check membership, not just that someone is signed in.",
    table: "vault",
    policyName: "owner and team read",
    command: "select",
  },
  3: {
    n: 3,
    story: "The vault now holds a public notice and a private flag. The policy treats any row with an owner as readable.",
    hint: "Keep public rows open, lock the rest to their owner. is_public is a column.",
    solution: "is_public or auth.uid() = owner",
    lesson: "Mixed tables need both halves: what everyone may see, and what only the owner may.",
    table: "vault",
    policyName: "public or owner",
    command: "select",
  },
  4: {
    n: 4,
    story: "Members can read the vault, but anybody can add themselves as a member. Mallory just invites herself.",
    hint: "This rule guards INSERT on members. Only the vault's owner should pass: (select owner from vault).",
    solution: "auth.uid() = (select owner from vault)",
    lesson: "Read rules are not enough. Whoever can write the membership table controls the vault.",
    table: "members",
    policyName: "only the owner invites",
    command: "insert",
  },
  5: {
    n: 5,
    story: "Admins can read everything, decided by a role in the login token. But that role lives where users can edit it.",
    hint: "Two metadata bags live in the JWT. One is editable by the user. The other only by your server.",
    solution: "auth.uid() = owner or auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'",
    lesson: "`user_metadata` is user-controlled. Put roles in `app_metadata`, which only the server can write.",
    table: "vault",
    policyName: "owner or real admin",
    command: "select",
  },
};

export const rulesFor = (n: Level) => RULES[n];
export const check = (n: Level, rule: string): Verdict => evaluate(n, rule);

/** The SQL a developer would actually paste into their project. */
export function shipSql(n: Level, rule: string): string {
  const s = SOLO[n];
  const r = rule.trim().replace(/\s+/g, " ");
  const clause = s.command === "insert" ? "with check" : "using";
  return [
    `alter table public.${s.table} enable row level security;`,
    ``,
    `create policy "${s.policyName}"`,
    `  on public.${s.table} for ${s.command}`,
    `  ${clause} (${r});`,
  ].join("\n");
}

/* ── terminal script ── */

export type Tone = "cmd" | "dim" | "ok" | "bad" | "data" | "warn";
export type Line = { t: string; tone: Tone; wait: number };

const LOOT: [string, string][] = [
  ["ada@example.com", FLAG],
  ["linus@example.com", "sk_test_4eC39HqLyjWDarjt"],
  ["grace@example.com", "pw: hunter2-but-longer"],
  ["alan@example.com", "ssn: 078-05-1120"],
];

const cmd = (t: string, wait = 520): Line => ({ t: `$ ${t}`, tone: "cmd", wait });
const dim = (t: string, wait = 380): Line => ({ t, tone: "dim", wait });
const ok = (t: string, wait = 420): Line => ({ t, tone: "ok", wait });
const bad = (t: string, wait = 420): Line => ({ t, tone: "bad", wait });
const warn = (t: string, wait = 420): Line => ({ t, tone: "warn", wait });
const loot = (): Line[] => [
  ...LOOT.map(([who, secret], i) => ({ t: `  ${who.padEnd(20)} ${secret}`, tone: "data" as const, wait: i === 0 ? 300 : 170 })),
  { t: "  … +1,284 more rows", tone: "dim" as const, wait: 200 },
];

const READ = (who: "anon" | "mallory") =>
  cmd(`curl "$URL/rest/v1/vault?select=*" ${who === "anon" ? '-H "apikey: $ANON_KEY"' : '-H "Authorization: Bearer $MALLORY_JWT"'}`);

export function buildScript(level: Level, v: Verdict): Line[] {
  const out: Line[] = [READ("anon")];
  if (v.cracked && v.attacker === "anon") {
    out.push(bad("200 OK · 1,288 rows"), ...loot(), bad("ACCESS GRANTED", 500));
    return out;
  }
  out.push(dim("200 OK · []"), cmd(`supabase.auth.signInWithPassword("mallory@evil.test")`), dim("✓ session acquired as mallory"));

  if (level === 4) {
    out.push(cmd(`curl -X POST "$URL/rest/v1/members" -d '{"user_id":"mallory"}'`));
    out.push(v.cracked ? bad("201 Created · mallory is now a member") : ok("403 · new row violates row-level security policy"));
  }
  if (level === 5) {
    out.push(cmd(`supabase.auth.updateUser({ data: { role: "admin" } })`), dim("✓ user_metadata.role = admin"));
  }
  out.push(READ("mallory"));
  if (v.cracked) {
    out.push(bad("200 OK · 1,288 rows"), ...loot(), bad("ACCESS GRANTED", 500));
  } else {
    out.push(ok("200 OK · []"));
    if (v.incomplete) out.push(warn("✗ but the owner can't read their own flag either", 500), warn("LOCKED OUT", 450));
    else out.push(ok("ACCESS DENIED", 500));
  }
  return out;
}

/* ── scoring ── */

export function levelScore(o: { attempts: number; hints: number; usedSolution: boolean; secs: number; hard: boolean }): number {
  if (o.usedSolution) return 200;
  const base = 1000;
  const penalty = Math.min(o.attempts * 100, 500) + o.hints * (o.hard ? 200 : 100);
  const bonus = Math.max(0, 300 - o.secs * 3);
  const raw = Math.max(100, base - penalty + bonus);
  return Math.round(raw * (o.hard ? 1.5 : 1));
}

export function rankFor(score: number, levels: number): string {
  const avg = levels ? score / levels : 0;
  if (avg >= 1250) return "RLS Wizard";
  if (avg >= 1000) return "Security Engineer";
  if (avg >= 700) return "Bug Hunter";
  return "Script Kiddie";
}

export const fmtTime = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

/* ── share codes: <levels>-<score>-<secs>-<mode> ── */

export function makeCode(levels: number, score: number, secs: number, mode: Mode): string {
  return `${levels}-${score}-${secs}-${mode[0]}`;
}

export function parseCode(code: string) {
  const m = /^(\d)-(\d{1,5})-(\d{1,5})-([ehd])$/.exec(code);
  if (!m) return null;
  const levels = Math.min(5, Math.max(1, Number(m[1])));
  const score = Math.min(20000, Number(m[2]));
  const secs = Math.min(5999, Number(m[3]));
  const mode: Mode = m[4] === "h" ? "hard" : m[4] === "d" ? "daily" : "easy";
  return { levels, score, secs, mode, rank: rankFor(score, levels) };
}

/* ── daily challenge: same 3 levels for everyone on a given UTC date ── */

export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

export function dailyLevels(day: string): Level[] {
  let h = 0;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...ALL_LEVELS];
  const picked: Level[] = [];
  while (picked.length < 3) {
    h = (h * 1664525 + 1013904223) >>> 0;
    picked.push(pool.splice(h % pool.length, 1)[0]);
  }
  return picked.sort((a, b) => a - b);
}
