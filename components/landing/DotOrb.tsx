"use client";

import { useEffect, useRef } from "react";

/*
 * A slowly morphing blob drawn as a shell of halftone dots: points on a
 * Fibonacci sphere, pushed in and out by layered sines, rotated, lit from the
 * top left and projected. Dots grow and darken with light and depth, so it
 * reads as a perforated object rather than a flat pattern. The pointer tilts
 * it. Pauses offscreen; one still frame for reduced motion.
 */

const N = 4200;
const GOLD = Math.PI * (3 - Math.sqrt(5));
const PTS = Array.from({ length: N }, (_, i) => {
  const y = 1 - (i / (N - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * GOLD;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});
// light direction (top-left, toward viewer), normalised
const L = (() => {
  const v = [-0.55, -0.65, 0.75];
  const m = Math.hypot(...v);
  return v.map((n) => n / m);
})();

export function DotOrb({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    let w = 0, h = 0, raf = 0, last = 0, visible = true;

    const fit = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t: number) => {
      tilt.x += (tilt.tx - tilt.x) * 0.06;
      tilt.y += (tilt.ty - tilt.y) * 0.06;
      ctx.clearRect(0, 0, w, h);
      const R = Math.min(w, h) * 0.36;
      const cx = w / 2, cy = h / 2;
      const yaw = t * 0.12 + tilt.x * 0.5;
      const pitch = 0.35 + tilt.y * 0.35;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const base = Math.max(0.9, R / 190);

      for (const [px, py, pz] of PTS) {
        // blobby displacement in object space so the shape travels with rotation
        const d =
          1 +
          0.13 * Math.sin(px * 2.6 + t * 0.55) * Math.cos(py * 2.2 - t * 0.4) +
          0.09 * Math.sin(pz * 3.4 + py * 1.3 - t * 0.5) +
          0.06 * Math.cos((px + pz) * 4.1 + t * 0.3);
        // rotate: yaw around Y, then pitch around X
        const x1 = px * cyw + pz * syw;
        const z1 = -px * syw + pz * cyw;
        const y2 = py * cp - z1 * sp;
        const z2 = py * sp + z1 * cp;
        if (z2 < -0.05) continue; // back of the shell stays hidden
        const lum = Math.max(0, x1 * L[0] + y2 * L[1] + z2 * L[2]);
        const rim = 1 - z2; // edges catch less light, read as falloff
        const size = base * (0.5 + lum * 1.05) * (0.7 + z2 * 0.4);
        // ink green in shadow, mint where lit
        const g = Math.round(122 + lum * 100);
        const a = 0.3 + lum * 0.55 - rim * 0.14;
        ctx.fillStyle = `rgba(${Math.round(10 + lum * 90)},${g},${Math.round(80 + lum * 80)},${Math.max(0.06, a)})`;
        ctx.beginPath();
        ctx.arc(cx + x1 * R * d, cy + y2 * R * d, size, 0, 6.2832);
        ctx.fill();
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || now - last < 30) return;
      last = now;
      draw(now / 1000);
    };
    const move = (e: PointerEvent) => {
      tilt.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      tilt.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const ro = new ResizeObserver(() => { fit(); if (reduce) draw(8); });
    const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
    fit();
    ro.observe(canvas);
    io.observe(canvas);
    if (reduce) draw(8);
    else {
      raf = requestAnimationFrame(frame);
      window.addEventListener("pointermove", move);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none size-full ${className}`} />;
}
