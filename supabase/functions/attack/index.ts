// Supa Secure: the "attack" edge function.
//
// For every player vault it tries, in order:
//   1. anon read       – select the vault with only the anon key
//   2. mallory read    – sign in as mallory (a different user), select again
//   3. self-invite     – level 4 only: as mallory, insert herself into the
//                        vault's members table, then select again
// Any row containing "FLAG{" means the vault is cracked. Claude explains the
// first crack in one line. Results go to `attacks`; status/points are set by
// the record_result() RPC.
//
// Deploy:
//   supabase functions deploy attack
//   supabase secrets set ANTHROPIC_API_KEY=... MALLORY_EMAIL=... MALLORY_PASSWORD=...
// (SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are injected
//  automatically by Supabase.)

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MALLORY_EMAIL = Deno.env.get("MALLORY_EMAIL")!;
const MALLORY_PASSWORD = Deno.env.get("MALLORY_PASSWORD")!;

const MODEL = "claude-sonnet-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Attacker = "anon" | "mallory";
type Method = "read" | "self_invite";

type Player = {
  id: string;
  name: string;
  level: number;
  vault: string;
  members: string;
  select_policy: string | null;
  member_check: string | null;
  status: string;
};

type Attempt = { attacker: Attacker; method: Method; cracked: boolean };

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

function hasFlag(rows: unknown): boolean {
  return JSON.stringify(rows ?? []).includes("FLAG{");
}

// Thrown when a vault can't be queried yet (e.g. PostgREST hasn't reloaded
// its schema for a brand-new table). The vault is skipped this run, not
// marked safe.
class SkipVault extends Error {}

async function canRead(client: SupabaseClient, vault: string): Promise<boolean> {
  const { data, error } = await client.from(vault).select("*");
  // An RLS denial on select returns zero rows, not an error.
  if (error) throw new SkipVault(`read ${vault}: ${error.message}`);
  return hasFlag(data);
}

async function attackVault(
  p: Player,
  anon: SupabaseClient,
  mallory: SupabaseClient,
  malloryId: string,
  admin: SupabaseClient,
): Promise<Attempt[]> {
  const attempts: Attempt[] = [];

  const anonCracked = await canRead(anon, p.vault);
  attempts.push({ attacker: "anon", method: "read", cracked: anonCracked });
  if (anonCracked) return attempts;

  const malloryCracked = await canRead(mallory, p.vault);
  attempts.push({ attacker: "mallory", method: "read", cracked: malloryCracked });
  if (malloryCracked) return attempts;

  if (p.level === 4) {
    let cracked = false;
    // user_id is the primary key: clear any leftover invite first so it can't
    // conflict or cause a false crack.
    await admin.from(p.members).delete().eq("user_id", malloryId);
    try {
      // Policy denials on insert come back as an error; that's a failed attack.
      const { error } = await mallory.from(p.members).insert({ user_id: malloryId });
      if (!error) cracked = await canRead(mallory, p.vault);
    } finally {
      // Always undo the invite, whether or not it worked.
      await admin.from(p.members).delete().eq("user_id", malloryId);
    }
    attempts.push({ attacker: "mallory", method: "self_invite", cracked });
  }

  return attempts;
}

const hasKey = Boolean(Deno.env.get("ANTHROPIC_API_KEY"));
const anthropic = hasKey ? new Anthropic() : null; // reads ANTHROPIC_API_KEY

// Used when there is no API key or the Claude call fails.
function cannedExplanation(p: Player, a: Attempt): string {
  const who = a.attacker === "anon" ? "a logged-out visitor" : "mallory";
  if (a.method === "self_invite") {
    return "mallory added herself to the members table, and members can read the vault.\nfix: WITH CHECK (auth.uid() = (select owner from vault))";
  }
  switch (p.level) {
    case 2:
      return `the rule lets any logged-in user read the vault, not just the team, so ${who} got in.\nfix: USING (auth.uid() = owner or auth.uid() in (select user_id from members))`;
    case 3:
      return `the rule shows private rows too, not just public ones, so ${who} read the flag.\nfix: USING (is_public or auth.uid() = owner)`;
    case 4:
      return `the select rule let ${who} read rows they don't own.\nfix: USING (auth.uid() = owner or auth.uid() in (select user_id from members))`;
    default:
      return `the select rule let ${who} read rows they don't own.\nfix: USING (auth.uid() = owner)`;
  }
}

async function explain(p: Player, a: Attempt): Promise<string> {
  if (!anthropic) return cannedExplanation(p, a);
  const who = a.attacker === "anon"
    ? "anon (not logged in)"
    : "mallory (a different logged-in user)";
  const how = a.method === "read"
    ? "a plain select on the vault"
    : "inserting her own user_id into the members table, then selecting the vault";
  const memberRule = p.level === 4
    ? ` members insert policy: WITH CHECK (${p.member_check ?? "none"}).`
    : "";

  const prompt =
    `you are the attacker in a supabase rls game. the vault table's rows have an owner column` +
    (p.level === 4 ? " and a separate members table (user_id) lists who may read it" : "") +
    `. vault select policy: USING (${p.select_policy ?? "none"}).${memberRule}` +
    ` the attacker ${who} got the secret using ${how}.` +
    ` in one short sentence explain why the rules let them in.` +
    ` then on a new line starting with 'fix:' give the corrected rule. no preamble.`;

  try {
    const res = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 1024,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason !== "refusal") {
      const text = res.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      if (text) return text;
    }
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      console.error(`claude ${err.status}:`, err.message);
    } else {
      console.error("claude call failed:", err);
    }
  }
  return cannedExplanation(p, a);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, noSession);
    const anon = createClient(SUPABASE_URL, ANON_KEY, noSession);
    const mallory = createClient(SUPABASE_URL, ANON_KEY, noSession);

    const { data: auth, error: authErr } = await mallory.auth.signInWithPassword({
      email: MALLORY_EMAIL,
      password: MALLORY_PASSWORD,
    });
    if (authErr || !auth.user) {
      return json({ error: `mallory could not sign in: ${authErr?.message}` }, 500);
    }
    const malloryId = auth.user.id;

    const { data: players, error: pErr } = await admin
      .from("players")
      .select("id, name, level, vault, members, select_policy, member_check, status");
    if (pErr) return json({ error: pErr.message }, 500);

    const summary = await Promise.all(
      (players as Player[]).map(async (p) => {
        try {
          const attempts = await attackVault(p, anon, mallory, malloryId, admin);
          const crack = attempts.find((a) => a.cracked);

          // Only log when the rules changed since the last run (set_policy and
          // set_level reset status to 'pending'). Re-attacking an unchanged
          // vault every 30s would spam the feed and Claude.
          if (p.status === "pending") {
            const explanation = crack ? await explain(p, crack) : null;
            const rows = attempts.map((a) => ({
              player_id: p.id,
              level: p.level,
              attacker: a.attacker,
              method: a.method,
              cracked: a.cracked,
              explanation: a === crack ? explanation : null,
            }));
            const { error } = await admin.from("attacks").insert(rows);
            if (error) console.error(`log attacks ${p.id}:`, error.message);
          }

          const { data: status, error } = await admin.rpc("record_result", {
            p_id: p.id,
            p_cracked: Boolean(crack),
          });
          if (error) throw error;

          return {
            id: p.id,
            name: p.name,
            level: p.level,
            status,
            cracked_by: crack ? `${crack.attacker}:${crack.method}` : null,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (err instanceof SkipVault) {
            return { id: p.id, name: p.name, level: p.level, skipped: message };
          }
          console.error(`attack ${p.id}:`, message);
          return { id: p.id, name: p.name, level: p.level, error: message };
        }
      }),
    );

    await mallory.auth.signOut();

    return json({
      attacked: summary.length,
      cracked: summary.filter((s) => "status" in s && s.status === "cracked").length,
      safe: summary.filter((s) => "status" in s && s.status === "safe").length,
      results: summary,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
