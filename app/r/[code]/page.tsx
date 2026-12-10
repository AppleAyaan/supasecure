import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { fmtTime, parseCode } from "@/lib/solo";

type Params = Promise<{ code: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { code } = await params;
  const r = parseCode(code);
  const title = r ? `${r.rank}: ${r.score} pts on SupaSecure` : "SupaSecure";
  const images = [`/api/card?c=${encodeURIComponent(code)}`];
  return { title, openGraph: { title, images }, twitter: { card: "summary_large_image", title, images } };
}

async function Body({ params }: { params: Params }) {
  const { code } = await params;
  const r = parseCode(code);
  return (
    <>
      {r ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/card?c=${code}`} alt="Result card" className="w-full max-w-2xl rounded-xl border border-line" />
          <p className="text-lg text-fg-muted">{r.rank} · {r.score} pts · {fmtTime(r.secs)}</p>
        </>
      ) : (
        <p className="text-lg text-fg-muted">That result link is not valid.</p>
      )}
      <Link href="/solo" className="rounded-full bg-ink px-6 py-3.5 font-medium text-white">Beat it →</Link>
    </>
  );
}

export default function Page(props: { params: Params }) {
  return (
    <main className="ambient flex flex-1 flex-col items-center justify-center gap-6 px-5 py-10 text-center">
      <Suspense fallback={<p className="text-fg-muted">Loading…</p>}>
        <Body params={props.params} />
      </Suspense>
    </main>
  );
}
