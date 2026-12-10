import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { DotOrb } from "./DotOrb";
import { Phone } from "./Phone";

/*
 * Cover shot. Warm paper, a halftone orb breathing behind a giant lowercase
 * wordmark, and the phone tilted in front of both, cropped by the fold.
 * Floating frost nav on top, a frost "join" card bottom right (doubles as the
 * projector QR). Entrance is CSS only; the phone settles flat on scroll.
 */

const d = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="18" fill="#0a0a0a" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#fff" strokeWidth="3.5" />
      <circle cx="32" cy="28.5" r="5" fill="#3ecf8e" />
      <path d="M29 31.5h6l1.6 9.5h-9.2z" fill="#3ecf8e" />
    </svg>
  );
}

export function Nav() {
  const link = "rounded-full px-4 py-2 text-[15px] font-medium text-fg-muted transition-colors hover:bg-white/70 hover:text-ink";
  return (
    <nav
      className="hero-in frost fixed left-1/2 top-4 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5 sm:top-5"
      style={d(0)}
      aria-label="Main"
    >
      <Link href="/" aria-label="SupaSecure home" className="mr-1 rounded-full p-0.5">
        <Mark className="size-9" />
      </Link>
      <a href="#how" className={`${link} hidden sm:block`}>How it works</a>
      <a href="#try" className={`${link} hidden sm:block`}>Try it</a>
      <a href="#modes" className={`${link} hidden md:block`}>Modes</a>
      <Link
        href="/solo"
        className="ml-1 rounded-full bg-ink px-4 py-2 text-[15px] font-medium text-white transition-[transform,background-color] duration-200 ease-spring hover:bg-[#262626] active:scale-95"
      >
        Play solo
      </Link>
    </nav>
  );
}

export function Hero() {
  return (
    <section className="relative flex h-[100svh] min-h-[720px] w-full flex-col items-center overflow-hidden bg-canvas">
      {/* atmosphere: mint bloom + cool haze, then the orb */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 55% at 50% 58%, #c6f1dc 0%, #e4f6ec 38%, transparent 70%), radial-gradient(40% 40% at 82% 18%, #e7ecf7 0%, transparent 70%), radial-gradient(35% 35% at 12% 80%, #eef3e6 0%, transparent 70%)",
        }}
      />
      <div aria-hidden className="hero-in absolute left-1/2 top-[48%] sm:top-[54%] aspect-square w-[min(115vw,900px)] -translate-x-1/2 -translate-y-1/2" style={d(250)}>
        <DotOrb />
      </div>

      <Nav />

      {/* wordmark */}
      <div className="scroll-away relative z-10 mt-[14svh] flex flex-col items-center text-center sm:mt-[13svh]">
        <h1
          aria-label="SupaSecure"
          className="font-display font-medium lowercase leading-[0.85] tracking-[-0.06em] [font-size:clamp(4.2rem,17.5vw,15.5rem)]"
        >
          <span className="block overflow-hidden px-[0.06em] pb-[0.1em]">
            <span className="hero-word grain-text block" style={d(0)}>supasecure</span>
          </span>
        </h1>
        <p className="hero-in -mt-[0.6em] font-display text-[clamp(1.05rem,2vw,1.6rem)] font-normal tracking-[-0.01em] text-ink/80" style={d(450)}>
          The row level security game
        </p>
      </div>

      {/* phone: tilted into the scene, cropped by the fold */}
      <div className="hero-phone absolute left-1/2 top-[36svh] z-20 -translate-x-1/2 sm:top-[47svh]">
        <div
          className="scroll-settle origin-top scale-[0.86] sm:scale-100"
          style={{ transform: "perspective(1400px) rotateX(22deg) rotateY(-12deg) rotateZ(-11deg)" }}
        >
          <Phone />
        </div>
      </div>

      {/* bottom left: the one-liner */}
      <p
        className="hero-in absolute bottom-8 left-8 z-30 hidden max-w-[16ch] font-display text-[22px] font-medium leading-[1.1] tracking-[-0.02em] lg:block"
        style={d(700)}
      >
        Hack it.
        <br />
        <span className="text-brand-ink">Then fix it.</span>
      </p>

      {/* bottom right: frost card */}
      <div className="hero-in frost absolute bottom-4 left-4 right-4 z-30 flex items-center gap-4 rounded-[26px] p-2.5 pl-5 sm:bottom-6 sm:left-auto sm:right-6 sm:w-auto" style={d(800)}>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[17px] font-medium leading-tight tracking-[-0.01em]">Five levels. All broken.</p>
          <p className="text-[13px] text-fg-muted">No signup · 60 seconds</p>
        </div>
        <span className="hidden rounded-2xl bg-white p-1.5 sm:block">
          <QRCodeSVG value="https://supa-secure.vercel.app/play" size={52} bgColor="#ffffff" fgColor="#0a0a0a" />
        </span>
        <Link
          href="/solo"
          className="shrink-0 rounded-[18px] bg-ink px-5 py-3.5 text-[15px] font-medium text-white transition-[transform,background-color] duration-200 ease-spring hover:bg-[#262626] active:scale-95"
        >
          Play now
        </Link>
      </div>
    </section>
  );
}
