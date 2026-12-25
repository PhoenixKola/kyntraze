import { useLayoutEffect, useRef } from 'react';
import { still } from './feel';
const plain = (v: number) => Math.round(v).toLocaleString();
/** A number that counts from its last value to the new one (the first time from `from`), longer for bigger jumps. `data-n` always holds the true value. */
export function Num({ value, from, format = plain }: { value: number; from?: number; format?: (v: number) => string }) {
  const el = useRef<HTMLSpanElement>(null),
    last = useRef(from ?? value),
    fmt = useRef(format);
  fmt.current = format;
  useLayoutEffect(() => {
    const node = el.current,
      a = last.current;
    if (!node || a === value) return;
    if (still()) {
      last.current = value;
      return;
    }
    const ms = Math.min(900, 260 + Math.log10(1 + Math.abs(value - a)) * 200),
      t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      last.current = k === 1 ? value : a + (value - a) * (1 - (1 - k) ** 3);
      node.textContent = fmt.current(last.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    step(t0);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span ref={el} data-n={value}>
      {format(value)}
    </span>
  );
}
