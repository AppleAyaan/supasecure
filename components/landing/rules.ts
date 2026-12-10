/* Client-only rule evaluator for the landing-page sandbox. It is a lookup of
   common right and wrong answers per level, not a real Postgres. */

export type Level = 1 | 2 | 3 | 4 | 5;
export type Verdict = {
  cracked: boolean;
  attacker: "anon" | "mallory";
  method: string;
  why: string;
  /** Attackers are blocked, but the app no longer does its job (e.g. the owner is locked out too). */
  incomplete?: boolean;
};

export const LEVELS: Record<Level, { name: string; goal: string; field: string; start: string; presets: string[] }> = {
  1: {
    name: "Lock it",
    goal: "Only the owner can read the flag.",
    field: "select using",
    start: "true",
    presets: ["true", "auth.uid() is not null", "auth.uid() = owner"],
  },
  2: {
    name: "Team vault",
    goal: "Owner and teammates can read. Mallory can't.",
    field: "select using",
    start: "auth.role() = 'authenticated'",
    presets: [
      "auth.role() = 'authenticated'",
      "auth.uid() = owner",
      "auth.uid() = owner or auth.uid() in (select user_id from members)",
    ],
  },
  3: {
    name: "Public + private",
    goal: "Public rows for everyone, the flag only for you.",
    field: "select using",
    start: "is_public or owner is not null",
    presets: ["is_public or owner is not null", "is_public", "is_public or auth.uid() = owner"],
  },
  4: {
    name: "The self-invite",
    goal: "Members can read. Stop Mallory adding herself.",
    field: "members insert with check",
    start: "true",
    presets: ["true", "auth.uid() = user_id", "auth.uid() = (select owner from vault)"],
  },
  5: {
    name: "The fake admin",
    goal: "Owners and admins can read. Mallory edited her own profile to say she's an admin.",
    field: "select using",
    start: "auth.uid() = owner or auth.jwt() -> 'user_metadata' ->> 'role' = 'admin'",
    presets: [
      "auth.uid() = owner or auth.jwt() -> 'user_metadata' ->> 'role' = 'admin'",
      "auth.uid() = owner",
      "auth.uid() = owner or auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'",
    ],
  },
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*([()=])\s*/g, "$1")
    .replace(/^\((.*)\)$/, "$1")
    .trim();

const has = (r: string, ...parts: string[]) => parts.every((p) => r.includes(norm(p)));
const OWNER = ["auth.uid()=owner", "owner=auth.uid()", "(selectauth.uid())=owner", "(select auth.uid())=owner", "owner=(select auth.uid())"];
const isOwnerOnly = (r: string) => OWNER.includes(r);

export function evaluate(level: Level, rule: string): Verdict {
  const r = norm(rule);
  const safe = (why: string): Verdict => ({ cracked: false, attacker: "mallory", method: "read", why });
  const anon = (why: string): Verdict => ({ cracked: true, attacker: "anon", method: "read", why });
  const mallory = (why: string, method = "read"): Verdict => ({ cracked: true, attacker: "mallory", method, why });

  if (!r) return anon("An empty rule isn't a rule.");

  if (level === 1) {
    if (isOwnerOnly(r)) return safe("Only the row's owner matches auth.uid().");
    if (r === "true") return anon("using (true) lets everyone read, even logged-out visitors.");
    if (has(r, "is not null") || has(r, "authenticated"))
      return mallory("Any logged-in user passes, and Mallory is logged in.");
    return mallory("The rule doesn't tie the row to its owner.");
  }

  if (level === 2) {
    if (has(r, "members") && OWNER.some((o) => r.includes(o)) && !has(r, "authenticated") && !has(r, "is not null"))
      return safe("Owner or a listed teammate. Mallory is neither.");
    if (isOwnerOnly(r))
      return { ...safe("Locks out Mallory, but your teammates are locked out too. Add members."), incomplete: true };
    if (r === "true") return anon("using (true) lets everyone read.");
    return mallory("Any logged-in user isn't a team. Mallory walks in.");
  }

  if (level === 3) {
    if (r === "is_public")
      return { ...safe("Safe from attackers, but you can't read your own flag either."), incomplete: true };
    if (has(r, "is_public") && OWNER.some((o) => r.includes(o)) && !has(r, "is not null"))
      return safe("Public rows for all, private rows only for their owner.");
    if (r === "true") return anon("using (true) shows every row, private ones included.");
    return anon("The private flag row matches too, so a logged-out visitor reads it.");
  }

  if (level === 5) {
    if (r === "true") return anon("using (true) lets everyone read.");
    if (has(r, "user_metadata"))
      return mallory(
        "user_metadata is editable by the user. Mallory set role = 'admin' on herself and walked in.",
        "metadata-edit",
      );
    if (has(r, "app_metadata", "admin") && OWNER.some((o) => r.includes(o)))
      return safe("app_metadata can only be written by the server, so Mallory can't promote herself.");
    if (isOwnerOnly(r))
      return { ...safe("Mallory is out, but your real admins are locked out too. Check app_metadata."), incomplete: true };
    return mallory("Nothing here stops a logged-in user who edits their own profile.", "metadata-edit");
  }

  // level 4: the rule is the WITH CHECK on inserts into members
  if (has(r, "(select owner from vault)") && has(r, "auth.uid()=")) {
    return safe("Only the vault's owner can add members. Mallory's insert is rejected.");
  }
  if (r === "auth.uid()=user_id" || r === "user_id=auth.uid()")
    return mallory("Mallory inserts her own user_id, which matches. She's on the team now.", "self-invite");
  return mallory("Nothing stops Mallory inserting herself into members, then reading.", "self-invite");
}
