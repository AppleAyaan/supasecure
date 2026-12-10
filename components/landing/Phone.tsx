"use client";

import { useEffect, useState } from "react";
import { VaultDoor, type VaultState } from "@/components/VaultDoor";

/* The phone plays a tiny round of the game on a loop. */
const SCRIPT: { rule: string; state: VaultState; label: string; tone: string }[] = [
  { rule: "auth.uid() is not null", state: "idle", label: "Mallory is scanning…", tone: "bg-surface-2 text-fg-muted" },
  { rule: "auth.uid() is not null", state: "cracked", label: "Cracked by mallory", tone: "bg-danger-soft text-danger-ink" },
  { rule: "auth.uid() = owner", state: "warning", label: "Deploying rule…", tone: "bg-warning-soft text-warning-ink" },
  { rule: "auth.uid() = owner", state: "locked", label: "Safe  +100", tone: "bg-brand-soft text-brand-ink" },
];

export function Phone() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % SCRIPT.length), 2200);
    return () => clearInterval(t);
  }, []);
  const s = SCRIPT[i];

  return (
    <div
      className="relative h-[560px] w-[272px] rounded-[48px] bg-ink p-[9px]"
      style={{ boxShadow: "0 2px 4px #0000001a, 0 30px 60px -12px #0000004d, 0 60px 120px -30px #0000003d" }}
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[40px] bg-white">
        {/* status bar + island */}
        <div className="flex items-center justify-between px-7 pt-3.5 text-[12px] font-semibold">
          <span>9:41</span>
          <span className="absolute left-1/2 top-2.5 h-[26px] w-[86px] -translate-x-1/2 rounded-full bg-ink" />
          <span className="flex items-center gap-1"><span className="h-[9px] w-[16px] rounded-[3px] border-[1.5px] border-ink/80 p-[1px]"><span className="block h-full w-3/4 rounded-[1px] bg-ink" /></span></span>
        </div>
        <div className="px-5 pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">Level 1 · Lock it</p>
          <p className="mt-1 text-[22px] font-bold leading-tight tracking-tight">Your vault</p>
        </div>
        <div className="mt-4 flex justify-center">
          <VaultDoor size={168} state={s.state}>
            <span className="font-mono text-[10px] font-bold text-white">FLAG&#123;…&#125;</span>
          </VaultDoor>
        </div>
        <div className="mt-4 flex justify-center">
          <span key={i} className={`animate-slam rounded-full px-3.5 py-1.5 text-[13px] font-bold ${s.tone}`}>
            {s.label}
          </span>
        </div>
        <div className="mx-4 mt-4 rounded-2xl bg-surface-2 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">using (</p>
          <code className="block truncate font-mono text-[13px] font-semibold text-ink">{s.rule}</code>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">)</p>
        </div>
        <div className="mt-auto flex gap-2 p-4">
          <span className="flex-1 rounded-full bg-ink py-2.5 text-center text-[13px] font-semibold text-white">Deploy rule</span>
          <span className="flex-1 rounded-full border border-line-strong py-2.5 text-center text-[13px] font-semibold">Launch Mallory</span>
        </div>
      </div>
    </div>
  );
}

