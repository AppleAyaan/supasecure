import Link from "next/link";

export default function NotFound() {
  return (
    <main className="ambient flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-[clamp(5rem,22vw,12rem)] font-display font-medium lowercase leading-none tracking-[-0.06em]"><span className="grain-text">404</span></h1>
      <p className="text-fg-muted">No vault here.</p>
      <Link href="/solo" className="mt-4 rounded-full bg-ink px-6 py-3.5 font-medium text-white">Play solo →</Link>
    </main>
  );
}
