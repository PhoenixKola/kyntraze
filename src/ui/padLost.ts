import { useEffect, useRef } from 'react';

const PAD_LOST = 'kz-pad-lost',
  /** a controller lying unused may fall asleep without stopping a keyboard player */
  RECENT = 60_000;
let used = Number.NEGATIVE_INFINITY;
export const padUsed = () => {
  used = performance.now();
};
export const padGone = () => {
  if (performance.now() - used < RECENT) window.dispatchEvent(new Event(PAD_LOST));
};
/** Runs when the controller that is being played with disappears: flat battery, pulled cable. */
export function usePadLost(cb: () => void) {
  const now = useRef(cb);
  now.current = cb;
  useEffect(() => {
    const h = () => now.current();
    window.addEventListener(PAD_LOST, h);
    return () => window.removeEventListener(PAD_LOST, h);
  }, []);
}
