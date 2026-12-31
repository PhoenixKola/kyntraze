import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ev, Grade, GuardRule } from '../../core/battle';
import { browserPads } from '../../../game/input/gamepadMap';
import { sfx } from '../../presentation/audio';

export type BeatEv = Extract<Ev, { k: 'beat' }>;
export interface Beat {
  id: number;
  ev: BeatEv;
  /** when it began and when the ring closes, in ms of performance.now */ from: number;
  at: number;
  result: null | 'late' | 'early' | 'none' | Grade;
}
/** how far from the exact moment a press still counts */
export const WINDOW = { perfect: 70, good: 160, dodge: 95 } as const;
const LEAD = 820,
  /** the blow lands at once; the word stays a little longer */ GO = 60,
  SHOWN = 380;
/** The grade a press earns. `off` is its distance to the moment of impact in ms, `dodge` the choice to get out of the way. */
export function gradeOf(kind: 'strike' | 'guard', rule: GuardRule, off: number, dodge: boolean): Grade {
  const d = Math.abs(off);
  if (kind === 'strike') return d <= WINDOW.perfect ? 2 : d <= WINDOW.good ? 1 : 0;
  if (dodge) return rule !== 'block' && d <= WINDOW.dodge ? 3 : 0;
  return d <= WINDOW.perfect ? 2 : d <= WINDOW.good ? 1 : 0;
}
/** The press at the moment of impact: `ask` shows a closing ring and settles with the grade once. */
export function useBeat() {
  const [beat, setBeat] = useState<Beat | null>(null),
    live = useRef<{ beat: Beat; done: (g: Grade) => void } | null>(null),
    seq = useRef(1);
  const settle = useCallback((result: Beat['result'], grade: Grade) => {
    const l = live.current;
    if (!l) return;
    live.current = null;
    setBeat({ ...l.beat, result });
    if (grade >= 2) sfx('perfect');
    else if (grade === 1) sfx('good');
    setTimeout(() => l.done(grade), GO);
    setTimeout(() => setBeat(b => (b?.id === l.beat.id ? null : b)), SHOWN);
  }, []);
  const press = useCallback(
    (dodge: boolean) => {
      const l = live.current;
      if (!l) return false;
      const off = performance.now() - l.beat.at,
        g = gradeOf(l.beat.ev.kind, l.beat.ev.rule, off, dodge);
      settle(g || (off < 0 ? 'early' : 'late'), g);
      return true;
    },
    [settle],
  );
  const ask = useCallback(
    (ev: BeatEv) =>
      new Promise<Grade>(done => {
        const from = performance.now(),
          b: Beat = { id: seq.current++, ev, from, at: from + LEAD, result: null };
        live.current = { beat: b, done };
        setBeat(b);
        setTimeout(
          () => {
            if (live.current?.beat.id === b.id) settle('none', 0);
          },
          LEAD + WINDOW.good + 20,
        );
      }),
    [settle],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!live.current || e.repeat) return;
      const dodge = e.key === 'Shift' || e.key.toLowerCase() === 'x',
        hit = e.key === ' ' || e.key === 'Enter';
      if (!dodge && !hit) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      press(dodge && live.current.beat.ev.kind === 'guard');
    };
    const down = (e: PointerEvent) => {
      if (!live.current || (e.target as Element | null)?.closest?.('[data-beat-btn], .bs-btop, .bs-log')) return;
      e.preventDefault();
      press(e.button === 2 && live.current.beat.ev.kind === 'guard');
    };
    const menu = (e: Event) => {
      if (live.current) e.preventDefault();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('contextmenu', menu);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('contextmenu', menu);
      live.current = null;
    };
  }, [press]);
  // the controller: A strikes or blocks, B dodges
  useEffect(() => {
    if (!beat || beat.result !== null) return;
    let raf = 0,
      held = true;
    const loop = () => {
      const pads = browserPads(),
        on = (n: number) => [...Array.from(pads)].some(p => p?.buttons[n]?.pressed),
        a = on(0),
        b = on(1);
      if (!held && (a || b) && press(b && beat.ev.kind === 'guard')) return;
      held = a || b;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [beat, press]);
  return { beat, ask, press, lead: LEAD };
}
export type BeatApi = ReturnType<typeof useBeat>;
