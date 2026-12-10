import { ImageResponse } from "next/og";
import { fmtTime, parseCode } from "@/lib/solo";

export async function GET(req: Request) {
  const r = parseCode(new URL(req.url).searchParams.get("c") ?? "");
  const rank = r?.rank ?? "Script Kiddie";
  const levels = r?.levels ?? 0;
  const dark = "#0a0a0a";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: dark, color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 30, color: "#3ecf8e", fontWeight: 700 }}>SUPASECURE · {(r?.mode ?? "easy").toUpperCase()}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 40, color: "#8a8a8a" }}>Secured {levels} vault{levels === 1 ? "" : "s"} in {fmtTime(r?.secs ?? 0)}</div>
          <div style={{ display: "flex", fontSize: 128, fontWeight: 900, letterSpacing: -5, textTransform: "uppercase", lineHeight: 1 }}>{rank}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 88, fontWeight: 900, color: "#3ecf8e" }}>{r?.score ?? 0} pts</div>
          <div style={{ display: "flex", fontSize: 28, color: "#8a8a8a" }}>Can you beat it? supa-secure.vercel.app/solo</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
