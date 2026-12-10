import type { Player } from "./supabase";

export const STATUS: Record<Player["status"], { label: string; text: string; ring: string }> = {
  pending: { label: "waiting", text: "text-fg-muted", ring: "border-line" },
  safe: { label: "safe", text: "text-brand-ink", ring: "border-brand/50" },
  cracked: { label: "cracked", text: "text-danger-ink", ring: "border-danger/50" },
  locked_out: { label: "locked out", text: "text-warning-ink", ring: "border-warning/60" },
};

// The attacker answers "<why>\nfix: <rule>". Split it for display.
export function splitExplanation(text: string | null) {
  const [why, ...rest] = (text ?? "").split(/\n\s*fix:\s*/i);
  return { why: why.trim(), fix: rest.join(" ").trim() || null };
}
