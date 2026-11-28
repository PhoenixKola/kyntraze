import { useEffect, useRef } from 'react';

/** Gamepad as keys (D-pad / left stick to move, A confirm, B back, X parry / secondary, Y skip an animation, Start pause or begin): polled and edge-triggered. */
export function usePad(press: (key: string) => void, start = 'Escape') {
  const fn = useRef(press); fn.current = press;
  useEffect(() => {
    let raf = 0, primed = false; const prev: boolean[] = [];
    const map: [number, string][] = [[12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight'], [0, ' '], [1, 'Escape'], [2, 'f'], [3, 'Tab'], [9, start]];
    const loop = () => {
      const gp = navigator.getGamepads?.()[0];
      if (gp) {
        const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0, stick = [ay < -0.6, ay > 0.6, ax < -0.6, ax > 0.6];
        // a button already held when this screen opened belongs to the previous screen
        for (const [b, name] of map) { const d = !!gp.buttons[b]?.pressed; if (primed && d && !prev[b]) fn.current(name); prev[b] = d; }
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((n, i) => { const id = 100 + i; if (primed && stick[i] && !prev[id]) fn.current(n); prev[id] = stick[i]; });
        primed = true;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [start]);
}
