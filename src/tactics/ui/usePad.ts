import { useEffect, useRef } from 'react';

const KEYS: Record<number, string> = {
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
  0: ' ',
  1: 'Escape',
  2: 'f',
  3: 'Tab',
};
/** A battle gives every button its own command, so they keep their own names there. */
export const BATTLE_PAD: Record<number, string> = {
  1: 'pad:b',
  2: 'pad:x',
  3: 'pad:y',
  4: 'pad:lb',
  5: 'pad:rb',
  6: 'pad:lt',
  7: 'pad:rt',
  8: 'pad:view',
  11: 'pad:rs',
};
/** Gamepad as keys (D-pad / left stick to move, A confirm, B back, X parry / secondary, Y skip an animation, Start pause or begin): polled and edge-triggered. */
export function usePad(
  press: (key: string) => void,
  start = 'Escape',
  o: { names?: Record<number, string>; release?: (key: string) => void } = {},
) {
  const fn = useRef(press);
  fn.current = press;
  const up = useRef(o.release);
  up.current = o.release;
  const { names } = o;
  useEffect(() => {
    let raf = 0,
      primed = false;
    const prev: boolean[] = [];
    const map = Object.entries({ ...KEYS, ...names, 9: start }).map(([b, n]) => [Number(b), n] as const);
    const loop = () => {
      const gp = navigator.getGamepads?.()[0];
      if (gp) {
        const ax = gp.axes[0] ?? 0,
          ay = gp.axes[1] ?? 0,
          stick = [ay < -0.6, ay > 0.6, ax < -0.6, ax > 0.6];
        // a button already held when this screen opened belongs to the previous screen
        for (const [b, name] of map) {
          const d = !!gp.buttons[b]?.pressed;
          if (primed && d && !prev[b]) fn.current(name);
          if (primed && !d && prev[b]) up.current?.(name);
          prev[b] = d;
        }
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((n, i) => {
          const id = 100 + i;
          if (primed && stick[i] && !prev[id]) fn.current(n);
          prev[id] = stick[i];
        });
        primed = true;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start, names]);
}
