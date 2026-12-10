import type { Metadata } from "next";
import Link from "next/link";
import { Sandbox } from "@/components/landing/Sandbox";
import { Hero, Mark } from "@/components/landing/Hero";
import { Reveal } from "@/components/landing/Reveal";
import { DotOrb } from "@/components/landing/DotOrb";

const PITCH = "A live game that teaches Supabase row level security by attacking you.";

export const metadata: Metadata = {
  title: "SupaSecure",
  description: PITCH,
  metadataBase: new URL("https://supa-secure.vercel.app"),
  openGraph: {
    title: "SupaSecure",
    description: PITCH,
    url: "https://supa-secure.vercel.app",
    siteName: "Supa Secure",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "SupaSecure", description: PITCH },
};

const pill =
  "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-medium transition-[transform,background-color] duration-200 ease-spring active:scale-[0.96]";
const big = "font-display font-medium leading-[0.95] tracking-[-0.045em] text-[clamp(2.6rem,7vw,6rem)]";

function Eyebrow({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.14em] text-fg-subtle">
      <span className="text-ink">({n})</span>
      <span className="h-px w-8 bg-line-strong" />
      {children}
    </p>
  );
}

const STEPS = [
  { n: "01", t: "Break in", b: "You start as Mallory. The app ships with a sloppy policy, and you read a vault that isn't yours." },
  { n: "02", t: "Write the rule", b: "One using ( … ) condition. Real Postgres row level security, the same SQL you'd ship." },
  { n: "03", t: "Survive the attack", b: "A logged-out visitor and another user both try to read your flag. You're safe only if both fail and you still can." },
];

const MODES = [
  { href: "/solo", k: "Solo", t: "Play in your browser", b: "Classic, hard and a daily challenge. Copy the SQL when you win.", cta: "Play solo" },
  { href: "/play", k: "Live", t: "Join a room", b: "Scan the QR on the big screen. Your vault, live on the leaderboard.", cta: "Join game" },
  { href: "/host", k: "Host", t: "Run it on a projector", b: "Launch attacks on everyone at once. Auto-attack every 30 seconds.", cta: "Host a game" },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center overflow-x-clip bg-canvas">
      <Hero />

      {/* Statement */}
      <section className="w-full max-w-6xl px-6 pt-40 sm:px-10 sm:pt-56">
        <Reveal>
          <Eyebrow n="00">Why</Eyebrow>
          <p className="mt-10 max-w-[22ch] font-display text-[clamp(2rem,4.6vw,4rem)] font-normal leading-[1.04] tracking-[-0.035em]">
            <span className="grain-text">One missing policy has leaked real apps&apos; data.</span>{" "}
            <span className="text-fg-subtle">Feel it in sixty seconds, then never ship it again.</span>
          </p>
        </Reveal>
      </section>

      {/* How it works */}
      <section id="how" className="w-full max-w-6xl scroll-mt-24 px-6 pt-40 sm:px-10 sm:pt-56">
        <Reveal>
          <Eyebrow n="01">How it works</Eyebrow>
        </Reveal>
        <div className="mt-14 grid gap-x-10 gap-y-16 border-t border-line-strong/70 pt-12 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 120}>
              <span className="grain-text font-display text-[88px] font-light leading-none tracking-[-0.06em] [--grain-from:#0a7a50] [--grain-to:#3ecf8e]">
                {s.n}
              </span>
              <h3 className="mt-6 font-display text-[28px] font-medium tracking-[-0.025em]">{s.t}</h3>
              <p className="mt-3 max-w-[34ch] text-[17px] leading-relaxed text-fg-muted">{s.b}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Sandbox */}
      <section id="try" className="w-full min-w-0 max-w-6xl scroll-mt-24 px-4 pt-40 sm:px-10 sm:pt-56">
        <Reveal>
          <div className="px-2 sm:px-0">
            <Eyebrow n="02">Try it</Eyebrow>
            <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
              <h2 className={big}>
                <span className="grain-text">Break it yourself.</span>
              </h2>
              <p className="max-w-[30ch] pb-2 text-[17px] text-fg-muted">No signup. It plays itself until you touch it.</p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={150}>
          <div className="frost mt-12 rounded-[32px] p-2 sm:p-3">
            <Sandbox />
          </div>
        </Reveal>
      </section>

      {/* Modes */}
      <section id="modes" className="w-full max-w-6xl scroll-mt-24 px-6 pt-40 sm:px-10 sm:pt-56">
        <Reveal>
          <Eyebrow n="03">Modes</Eyebrow>
          <h2 className={`${big} mt-10`}>
            <span className="grain-text">On your own,</span>
            <br />
            <span className="text-fg-subtle">or with the whole room.</span>
          </h2>
        </Reveal>
        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {MODES.map((m, i) => (
            <Reveal key={m.k} delay={i * 110}>
              <Link
                href={m.href}
                className="group frost flex h-full min-h-[300px] flex-col rounded-[28px] p-7 transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-1.5"
              >
                <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-brand-ink">{m.k}</span>
                <h3 className="mt-auto font-display text-[30px] font-medium leading-[1.05] tracking-[-0.03em]">{m.t}</h3>
                <p className="mt-3 text-[16px] leading-relaxed text-fg-muted">{m.b}</p>
                <span className="mt-7 inline-flex items-center gap-2 text-[15px] font-medium">
                  {m.cta}
                  <span aria-hidden className="transition-transform duration-300 ease-spring group-hover:translate-x-1">→</span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Closer */}
      <section className="relative mt-40 flex w-full flex-col items-center overflow-hidden px-6 pb-10 pt-32 text-center sm:mt-56 sm:pt-44">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ background: "radial-gradient(55% 60% at 50% 55%, #c6f1dc 0%, #e4f6ec 40%, transparent 72%)" }}
        />
        <div aria-hidden className="absolute left-1/2 top-1/2 aspect-square w-[min(110vw,820px)] -translate-x-1/2 -translate-y-[46%] opacity-70">
          <DotOrb />
        </div>
        <div className="relative z-10 flex flex-col items-center">
          <Reveal>
            <h2 className="font-display font-semibold lowercase leading-[0.86] tracking-[-0.055em] [font-size:clamp(3.4rem,11vw,10rem)]">
              <span className="grain-text">one sloppy</span>
              <br />
              <span className="grain-text [--grain-from:#0a7a50] [--grain-to:#2bb87a]">policy.</span>
            </h2>
          </Reveal>
          <Reveal delay={120}>
            <p className="mt-8 text-[19px] text-fg-muted">That&apos;s all it takes. Five levels, every one starts broken.</p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href="/solo" className={`${pill} bg-ink text-white hover:bg-[#262626]`}>
                Play solo <span aria-hidden>→</span>
              </Link>
              <Link href="/play" className={`${pill} frost text-ink hover:bg-white`}>Join live game</Link>
            </div>
          </Reveal>
        </div>
        <footer className="relative z-10 mt-40 flex w-full max-w-6xl flex-col items-center justify-between gap-4 border-t border-line-strong/60 pt-8 text-[13px] text-fg-subtle sm:flex-row">
          <span className="flex items-center gap-2.5 text-ink">
            <Mark className="size-6" />
            <span className="font-display text-[15px] font-medium tracking-[-0.01em]">supasecure</span>
          </span>
          <span>Built for Supabase Builder Day · Not an official Supabase product.</span>
        </footer>
      </section>
    </main>
  );
}
