import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// Browser client: keeps the anonymous session in localStorage.
export const supabase = createClient(url || "http://localhost", anonKey || "missing");
export const supabaseConfigured = Boolean(url && anonKey);

// A logged-out client, to check what anonymous visitors can see.
export const visitor = createClient(url || "http://localhost", anonKey || "missing", {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "sb-visitor" },
});

export type Player = {
  id: string;
  owner: string;
  name: string;
  level: number;
  vault: string;
  members: string;
  select_policy: string | null;
  member_check: string | null;
  status: "pending" | "safe" | "cracked" | "locked_out";
  owner_ok: boolean | null;
  points: number;
  attempts: number;
  cleared: number[];
  created_at: string;
};

export type Attack = {
  id: number;
  player_id: string;
  level: number;
  attacker: "anon" | "mallory";
  method: "read" | "self_invite";
  cracked: boolean;
  explanation: string | null;
  created_at: string;
};
