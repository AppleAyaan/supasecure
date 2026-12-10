"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="ambient flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-[clamp(3rem,10vw,6rem)] font-display font-medium lowercase leading-none tracking-[-0.055em]"><span className="grain-text">vault jammed.</span></h1>
      <p className="text-fg-muted">Something broke. Try again.</p>
      <button onClick={reset} className="mt-4 rounded-full bg-ink px-6 py-3.5 font-medium text-white">Retry</button>
    </main>
  );
}
