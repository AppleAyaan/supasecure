import type { CSSProperties, ReactNode } from "react";

export type VaultState = "idle" | "locked" | "cracked" | "warning";

const RING: Record<VaultState, string> = {
  idle: "#c9c9c9",
  locked: "#3ecf8e",
  cracked: "#f2555a",
  warning: "#ffb224",
};

/**
 * A CSS-3D bank vault door. "cracked" swings it open on its hinge to reveal
 * what's inside; "locked" throws the bolts and glows green.
 */
export function VaultDoor({
  size = 220,
  state = "idle",
  spin = true,
  children,
}: {
  size?: number;
  state?: VaultState;
  spin?: boolean;
  children?: ReactNode; // shown inside the vault when the door is open
}) {
  const ring = RING[state];
  const open = state === "cracked";
  const bolts = Array.from({ length: 8 }, (_, i) => i * 45);

  return (
    <div className="relative" style={{ width: size, height: size, perspective: size * 5 }}>
      {/* vault interior */}
      <div
        className="absolute inset-[6%] flex items-center justify-center overflow-hidden rounded-full"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${ring}66, #111 72%)`,
          boxShadow: `inset 0 0 ${size / 6}px #000`,
        }}
      >
        <div className="px-[12%] text-center">{children}</div>
      </div>

      {/* the door */}
      <div
        className="preserve-3d absolute inset-0 rounded-full"
        style={{
          transformOrigin: "0% 50%",
          transform: open ? "rotateY(-112deg)" : "rotateY(0deg)",
          transition: "transform 1300ms var(--ease-spring)",
        }}
      >
        {/* door thickness */}
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="absolute inset-0 rounded-full"
            style={{ transform: `translateZ(${-i * (size / 60)}px)`, background: "#bdbdbd", border: "1px solid #a8a8a8" }}
          />
        ))}

        {/* face */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `
              radial-gradient(circle at 32% 26%, #ffffffcc, transparent 50%),
              repeating-radial-gradient(circle at 50% 50%, #f1f1f1 0 2px, #e6e6e6 2px 5px),
              #ececec`,
            boxShadow: `0 0 0 ${size / 40}px #d4d4d4, 0 0 0 ${size / 28}px ${ring}, 0 ${size / 8}px ${size / 5}px -${size / 12}px #0a0a0a55, inset 0 -${size / 30}px ${size / 12}px #00000014`,
            transition: "box-shadow 600ms var(--ease-out-expo)",
          }}
        />

        {/* bolts */}
        {bolts.map((deg) => (
          <div key={deg} className="absolute left-1/2 top-1/2" style={{ transform: `rotate(${deg}deg)` }}>
            <div
              style={
                {
                  width: size * 0.09,
                  height: size * 0.05,
                  marginTop: -(size * 0.025),
                  borderRadius: 4,
                  background: state === "locked" ? ring : "#9a9a9a",
                  boxShadow: "0 1px 2px #0003",
                  transform: `translateX(${state === "locked" ? size * 0.44 : size * 0.38}px)`,
                  transition: "transform 500ms var(--ease-spring), background 300ms",
                } as CSSProperties
              }
            />
          </div>
        ))}

        {/* dial */}
        <div
          className="absolute rounded-full"
          style={{
            inset: "30%",
            background: "radial-gradient(circle at 38% 32%, #ffffff, #cfcfcf 72%)",
            boxShadow: `0 ${size / 40}px ${size / 16}px #0a0a0a40, inset 0 0 0 2px #00000012`,
            transform: `translateZ(${size / 12}px)`,
          }}
        >
          <div className={`absolute inset-0 ${spin && !open ? "animate-dial" : ""}`}>
            {[0, 60, 120].map((deg) => (
              <div
                key={deg}
                className="absolute left-1/2 top-1/2 rounded-full"
                style={{
                  width: size * 0.6,
                  height: size * 0.035,
                  background: "linear-gradient(90deg, #a9a9a9, #f2f2f2 50%, #a9a9a9)",
                  transform: `translate(-50%, -50%) rotate(${deg}deg)`,
                  boxShadow: "0 2px 4px #0004",
                }}
              />
            ))}
            {/* tick marks */}
            {Array.from({ length: 24 }, (_, i) => (
              <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `rotate(${i * 15}deg)` }}>
                <div style={{ width: 2, height: size * 0.02, background: i % 6 ? "#9a9a9a" : ring, transform: `translateY(-${size * 0.18}px)` }} />
              </div>
            ))}
          </div>
          <div
            className="absolute rounded-full"
            style={{ inset: "38%", background: ring, boxShadow: "inset 0 -2px 4px #0003", transition: "background 400ms" }}
          />
        </div>
      </div>
    </div>
  );
}
