import { useEffect, useRef, useState } from 'react';
/** a number that eases toward its target (currency counters); with reduced motion it just snaps */
export function useEased(target: number, reduced: boolean, ms = 320): number {
  const [v, setV] = useState(target),
    from = useRef(target),
    cur = useRef(target);
  useEffect(() => {
    if (reduced || cur.current === target) {
      cur.current = target;
      setV(target);
      return;
    }
    from.current = cur.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms),
        e = 1 - (1 - k) ** 3;
      cur.current = from.current + (target - from.current) * e;
      setV(Math.round(cur.current));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, ms]);
  return v;
}
