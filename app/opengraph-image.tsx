import { ImageResponse } from "next/og";

export const alt = "Supa Secure: a live game that teaches Supabase row level security by attacking you.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Colors mirror the design tokens in app/globals.css (ImageResponse can't read CSS variables).
const INK = "#0a0a0a";
const MUTED = "#5c5c5c";
const BRAND = "#3ecf8e";
const DANGER = "#ef4b53";
const LINE = "#e8e8e8";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#ffffff",
          color: INK,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            alignSelf: "flex-start",
            border: `2px solid ${LINE}`,
            borderRadius: 999,
            padding: "10px 22px",
            fontSize: 26,
            color: MUTED,
          }}
        >
          <div style={{ width: 14, height: 14, borderRadius: 999, background: BRAND }} />
          Built for Supabase Builder Day
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 112, lineHeight: 1, letterSpacing: -5, fontFamily: "serif", fontWeight: 500 }}>
            Supa Secure
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 40, color: MUTED }}>
            A live game that teaches row level security&nbsp;
            <span style={{ color: DANGER }}>by attacking you.</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {["true", "auth.uid() = owner"].map((r, i) => (
            <div
              key={r}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                borderRadius: 999,
                padding: "12px 26px",
                fontSize: 28,
                fontFamily: "monospace",
                background: i === 0 ? "#fdecec" : "#e3f7ee",
                color: i === 0 ? "#c4262e" : "#0a7a50",
              }}
            >
              {i === 0 ? "cracked" : "safe"} · {r}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
