"use client";

import { useEffect, useRef } from "react";

/*
 * Physics confetti on one fixed canvas: two cannons fire from the bottom
 * corners, pieces tumble (ribbons flip, stars spin), feel gravity and air
 * drag, then fade. Plus a ring of sparkles from the centre. Removes itself.
 * Reduced motion: renders nothing.
 */

const COLORS = ["#3ecf8e", "#2bb87a", "#7be3b4", "#0a0a0a", "#ffc94d", "#ffffff", "#a8b8ff"];
type Shape = 0 | 1 | 2; // ribbon, dot, star
type Bit = { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; shape: Shape; flip: number; life: number };

function star(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 ? s * 0.42 : s;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

export function Confetti({ count = 90 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bits: Bit[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const fire = (x: number, dir: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const ang = rnd(-Math.PI / 2 - 0.55, -Math.PI / 2 + 0.15) * 1 + dir * rnd(0.15, 0.55);
        const sp = rnd(13, 24) * Math.min(1.15, H / 800);
        bits.push({
          x, y: H + 10, vx: Math.cos(ang) * sp * 0.9, vy: Math.sin(ang) * sp,
          r: rnd(0, 6.28), vr: rnd(-0.25, 0.25), s: rnd(5, 9),
          c: COLORS[(Math.random() * COLORS.length) | 0],
          shape: (Math.random() < 0.6 ? 0 : Math.random() < 0.6 ? 1 : 2) as Shape,
          flip: rnd(0, 6.28), life: 1,
        });
      }
    };
    fire(W * 0.08, 1, Math.ceil(count / 2));
    fire(W * 0.92, -1, Math.floor(count / 2));
    // sparkle ring from the centre
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.28;
      bits.push({ x: W / 2, y: H * 0.42, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9 - 2, r: 0, vr: 0.2, s: 7, c: i % 2 ? "#ffc94d" : "#3ecf8e", shape: 2, flip: 0, life: 1 });
    }

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const b of bits) {
        if (b.life <= 0) continue;
        b.vy += 0.38;
        b.vx *= 0.985;
        b.vy *= 0.985;
        if (b.shape === 0) { b.vx += Math.sin(b.flip) * 0.12; }
        b.x += b.vx;
        b.y += b.vy;
        b.r += b.vr;
        b.flip += 0.18;
        if (b.vy > 0) b.life -= 0.006;
        if (b.y > H + 40) b.life = 0;
        if (b.life <= 0) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.min(1, b.life * 1.6);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        ctx.fillStyle = b.c;
        if (b.shape === 0) {
          ctx.scale(1, Math.cos(b.flip)); // the tumble
          ctx.fillRect(-b.s / 2, -b.s, b.s, b.s * 2);
        } else if (b.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, b.s / 2, 0, 6.28);
          ctx.fill();
        } else star(ctx, b.s);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}
