/** The painted transformation moment, callable from any game: `show` puts it on screen, `leave` cuts away from it, `clear` drops it. FormReveal.tsx draws it; whoever owns the clock (a sim, a battle script) decides when. */
import { formArtUrl, formsOf, fusionIdOf, type PaintedId } from '../presentation/forms/forms';

export type RevealMode =
  /** the whole screen */
  'full' | /** a wide band across the middle, for repeats */ 'band' | /** a slim band above the fight, while play goes on */ 'slim';
export interface RevealShot {
  n: number;
  id: PaintedId;
  mode: RevealMode;
  calm: boolean;
  leaving: boolean;
}
let shot: RevealShot | null = null,
  n = 0,
  timer = 0;
const listeners = new Set<() => void>(),
  set = (s: RevealShot | null) => {
    shot = s;
    listeners.forEach(l => l());
  };
export const formReveal = {
  get: () => shot,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  /** `ms`: leave by itself after this long (owners without a clock of their own) */
  show(id: PaintedId, mode: RevealMode, calm: boolean, ms = 0) {
    window.clearTimeout(timer);
    set({ n: ++n, id, mode, calm, leaving: false });
    if (ms) timer = window.setTimeout(() => formReveal.leave(), ms);
  },
  leave() {
    if (!shot || shot.leaving) return;
    window.clearTimeout(timer);
    const k = shot.n;
    set({ ...shot, leaving: true });
    timer = window.setTimeout(
      () => {
        if (shot?.n === k) set(null);
      },
      shot.calm ? 260 : 240,
    );
  },
  clear() {
    window.clearTimeout(timer);
    if (shot) set(null);
  },
};
const warm = new Map<string, HTMLImageElement>();
/** Loads and decodes a hero's paintings ahead of time, so the first reveal never opens on an empty screen. */
export function warmForms(hero: string, fusion = false) {
  const od = fusion ? fusionIdOf(hero) : null;
  for (const id of [...formsOf(hero), ...(od ? [od] : [])] as PaintedId[])
    for (const p of ['hero', 'back'] as const) {
      const u = formArtUrl(id, p);
      if (warm.has(u)) continue;
      const im = new Image();
      im.src = u;
      warm.set(u, im);
      im.decode?.().catch(() => undefined);
    }
}
