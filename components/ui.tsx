import Link from "next/link";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import type { Player } from "@/lib/supabase";

/* Design-system primitives. All styling comes from tokens in app/globals.css. */

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "danger" | "success" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "candy bg-ink text-white [--edge:#000] [--glow:#0a0a0a80] bg-[linear-gradient(180deg,#2a2a2a,#0a0a0a)]",
  secondary: "candy bg-white text-fg [--edge:#d6d6cf] [--glow:#0a0a0a30]",
  danger: "candy text-white [--edge:#b3262e] [--glow:#ef4b5380] bg-[linear-gradient(180deg,#ff747a,#ec3f48)]",
  success: "candy text-ink [--edge:#1a9460] [--glow:#3ecf8e90] bg-[linear-gradient(180deg,#6ae6ad,#33c47f)]",
  ghost: "text-fg-muted hover:text-fg active:scale-95 transition-transform duration-200 ease-spring",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={cx(
        "relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-full px-6 py-3.5 font-display font-medium tracking-tight",
        "disabled:pointer-events-none disabled:opacity-45 disabled:saturate-50",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

/* Segmented level progress: done segments fill green with a shine sweep,
   the current one breathes. */
export function Progress({ total, done, current }: { total: number; done: (i: number) => boolean; current: number }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const d = done(i);
        return (
          <span key={i} className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-3">
            <span
              className={cx(
                "absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-spring",
                d ? "shine w-full bg-[linear-gradient(90deg,#33c47f,#6ae6ad)]" : i === current ? "w-1/3 animate-pulse-soft bg-fg-subtle" : "w-0",
              )}
            />
          </span>
        );
      })}
    </div>
  );
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx("card rounded-lg", className)} />;
}

export function Caption({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} className={cx("text-caption font-semibold text-fg-subtle first-letter:uppercase", className)} />;
}

export type Tone = "neutral" | "brand" | "danger" | "warning";
const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-muted",
  brand: "bg-brand-soft text-brand-ink",
  danger: "bg-danger-soft text-danger-ink",
  warning: "bg-warning-soft text-warning-ink",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}

/* A die-cut sticker. Pass the tilt in degrees. */
export function Sticker({
  rotate = -4,
  tone = "light",
  className,
  children,
}: {
  rotate?: number;
  tone?: "light" | "ink" | "brand" | "danger";
  className?: string;
  children: ReactNode;
}) {
  const T = {
    light: "bg-surface-1 text-fg",
    ink: "bg-ink text-bg",
    brand: "bg-brand text-ink",
    danger: "bg-danger text-white",
  };
  return (
    <span
      className={cx("sticker inline-block rounded-md px-3.5 py-1.5 font-display font-semibold tracking-tight", T[tone], className)}
      style={{ ["--r" as string]: `${rotate}deg` }}
    >
      {children}
    </span>
  );
}

/* Minimal SQL highlighting for policy expressions. */
const SQL_TOKEN =
  /('(?:[^']|'')*')|\b(auth\.uid|auth\.role|auth\.jwt)\(\)|\b(select|from|where|and|or|not|in|is|null|true|false|exists|limit|using|with check)\b|\b(owner|user_id|is_public|secret|vault|members)\b|(\d+)/gi;

export function Sql({ children, className }: { children: string | null | undefined; className?: string }) {
  const text = children ?? "";
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(SQL_TOKEN)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const cls = m[1] ? "text-warning-ink" : m[2] ? "text-brand-ink" : m[3] ? "text-info" : m[4] ? "font-semibold text-fg" : "text-warning-ink";
    out.push(
      <span key={m.index} className={cls}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return <code className={cx("font-mono text-fg-muted", className)}>{out}</code>;
}

/* Tiny stroke icons, replacing emoji. */
const PATHS: Record<Player["status"], ReactNode> = {
  safe: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </>
  ),
  cracked: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7.5a4 4 0 0 1 7.6-1.7" />
    </>
  ),
  pending: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  locked_out: (
    <>
      <path d="M12 3.5 2.5 20h19L12 3.5Z" />
      <path d="M12 10v4.5M12 17.5h.01" />
    </>
  ),
};

export function StatusIcon({ status, className }: { status: Player["status"]; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("inline-block size-[1.1em] shrink-0", className)}
      aria-hidden
    >
      {PATHS[status]}
    </svg>
  );
}

/* The brand lockup: mark + lowercase wordmark, links home. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={cx("inline-flex items-center gap-2.5", className)} aria-label="SupaSecure home">
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden>
        <rect width="64" height="64" rx="18" fill="#0a0a0a" />
        <circle cx="32" cy="32" r="18" fill="none" stroke="#fff" strokeWidth="3.5" />
        <circle cx="32" cy="28.5" r="5" fill="#3ecf8e" />
        <path d="M29 31.5h6l1.6 9.5h-9.2z" fill="#3ecf8e" />
      </svg>
      <span className="font-display text-[19px] font-medium lowercase tracking-[-0.03em]">supasecure</span>
    </Link>
  );
}
