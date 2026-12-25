/** The duel table's geometry and drop rules, free of React so they can be tested: the fan of the hand, where a dragged card lands, and the shape of an arrow. */
import { HAND, MID, cardAt } from '../presentation/layout';

export interface Pt {
  x: number;
  y: number;
}

/** Card `i` of `n` in the hand: its top-left corner in stage units and its tilt. Outer cards sit lower, like cards held in a hand. */
export function fan(i: number, n: number) {
  const mid = i - (n - 1) / 2,
    gap = Math.min(HAND.gap, HAND.span / Math.max(1, n - 1)),
    bend = (mid * gap) / 306;
  return { x: HAND.x + mid * gap - HAND.w / 2, y: HAND.top + bend * bend * 26, tilt: bend * 8 };
}

export interface DropAsk {
  /** the slot or target under the pointer, as written in data-drop */ over: string | null;
  at: Pt;
  slots: ReadonlySet<number>;
  targets: readonly string[];
  needSlot: boolean;
  needTarget: boolean;
}
export type Drop = { kind: 'slot'; slot: number } | { kind: 'target'; ref: string } | { kind: 'cast' } | { kind: 'aim' } | { kind: 'back' };
/** What letting go of a dragged hand card means. A unit snaps to the nearest free slot, a Technique hits what it is dropped on or is cast by leaving the hand. */
export function dropCard(a: DropAsk): Drop {
  if (a.needSlot) {
    const direct = a.over?.startsWith('slot:') ? Number(a.over.slice(5)) : -1;
    if (a.slots.has(direct)) return { kind: 'slot', slot: direct };
    if (a.at.y > HAND.line || a.at.y < MID - 40) return { kind: 'back' };
    let best = -1,
      d = 120;
    for (const s of a.slots) {
      const far = Math.abs(cardAt(0, s).x - a.at.x);
      if (far < d) {
        d = far;
        best = s;
      }
    }
    return best < 0 ? { kind: 'back' } : { kind: 'slot', slot: best };
  }
  if (a.over && a.targets.includes(a.over)) return { kind: 'target', ref: a.over };
  if (a.at.y > HAND.line) return { kind: 'back' };
  return a.needTarget ? { kind: 'aim' } : { kind: 'cast' };
}

/** A tapered, curved arrow as one filled outline: thin at the start, full at the head, its tip exactly on `to`. */
export function arrow(from: Pt, to: Pt, width = 13, lift = 0.22): string {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  if (len < 24) return '';
  const head = Math.min(34, len * 0.42),
    side = to.x === from.x ? 0 : Math.sign(to.x - from.x),
    c = { x: (from.x + to.x) / 2 - side * len * 0.05, y: (from.y + to.y) / 2 - len * lift };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * c.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * c.y + t * t * to.y,
  });
  const dir = (t: number) => {
    const x = 2 * (1 - t) * (c.x - from.x) + 2 * t * (to.x - c.x),
      y = 2 * (1 - t) * (c.y - from.y) + 2 * t * (to.y - c.y),
      l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  };
  const stop = 1 - head / len,
    L: string[] = [],
    R: string[] = [],
    p = (q: Pt) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  for (let i = 0; i <= 14; i++) {
    const t = (i / 14) * stop,
      q = at(t),
      v = dir(t),
      w = width * (0.16 + 0.34 * (i / 14));
    L.push(p({ x: q.x - v.y * w, y: q.y + v.x * w }));
    R.push(p({ x: q.x + v.y * w, y: q.y - v.x * w }));
  }
  const q = at(stop),
    v = dir(1),
    b = width * 1.25,
    back = { x: q.x - v.x * head * 0.18, y: q.y - v.y * head * 0.18 };
  return `M ${L.join(' L ')} L ${p({ x: back.x - v.y * b, y: back.y + v.x * b })} L ${p(to)} L ${p({ x: back.x + v.y * b, y: back.y - v.x * b })} L ${R.reverse().join(' L ')} Z`;
}
