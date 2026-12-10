"use client";

import { useEffect, useRef, useState } from "react";

/** Counts smoothly to `value` (ease-out), Apple-style. */
export function AnimatedNumber({ value, duration = 700, className, from: start0 }: { value: number; duration?: number; className?: string; from?: number }) {
  const [shown, setShown] = useState(start0 ?? value);
  const from = useRef(start0 ?? value);

  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 4);
      const v = Math.round(a + (value - a) * eased);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span className={`tabular ${className ?? ""}`}>{shown}</span>;
}
