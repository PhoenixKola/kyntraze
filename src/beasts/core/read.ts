/** Reading the battle for the player: who acts first, what each foe is about to do, and what the techniques it has shown would do to you. */
import { MOVE } from '../content/moves';
import {
  activeOf,
  aimed,
  at,
  effSpeed,
  forecast,
  isSelfOnly,
  jointOf,
  perksOf,
  standing,
  type BattleState,
  type Command,
  type Fighter,
  type Slot,
} from './battle';
import type { MoveAffinity, MoveId } from './types';

/** Who acts first if you use the technique in `slot` (or any ordinary one) and the opponent answers with an ordinary one, or with what it is charging. */
export function firstToAct(s: BattleState, slot: number | null, from = 0, to?: Slot): 'you' | 'them' | 'even' {
  const me = at(s, 0, from),
    foe = to === undefined ? activeOf(s, 1) : at(s, 1, to),
    late = (f: Fighter) => ((f.st.daze ?? 0) > 0 ? 10 : 0),
    mine = (slot === null ? 0 : (MOVE[me.moves[slot]]?.prio ?? 0)) - late(me),
    theirs = (foe.charging ? MOVE[foe.charging].prio : 0) - late(foe);
  const d = mine - theirs || effSpeed(me) - effSpeed(foe);
  return d > 0 ? 'you' : d < 0 ? 'them' : 'even';
}
export interface Threat {
  id: MoveId;
  name: string;
  min: number;
  max: number;
  /** a plain hit is certain to end it */ ko: boolean;
}
/** What the shown attacks of the creature in place `from` would do to the creature at `to` in your team, hardest first. */
export function threats(s: BattleState, seen: readonly MoveId[], to = s.sides[0].active[0], from = 0): Threat[] {
  const place = Math.max(0, s.sides[0].active.indexOf(to)) as Slot,
    active = s.sides[0].active.map((n, k) => (k === place ? to : n)),
    view: BattleState = { ...s, sides: [{ ...s.sides[0], active }, s.sides[1]] },
    foe = at(view, 1, from),
    target = s.sides[0].fighters[to];
  return seen
    .flatMap(id => {
      const slot = foe.moves.indexOf(id),
        f = slot < 0 ? null : forecast(view, 1, slot, from, place);
      if (!f || f.move.cat === 'status') return [];
      return [{ id, name: f.move.name, min: f.min, max: f.max, ko: f.min >= target.hp + target.wardAmt }];
    })
    .sort((a, b) => b.max - a.max);
}
export type IntentKind =
  'strike' | 'heavy' | 'spread' | 'gather' | 'hex' | 'care' | 'brace' | 'cover' | 'switch' | 'item' | 'joint' | 'stunned' | 'veiled';
export interface Intent {
  /** place of the foe */ from: number;
  kind: IntentKind;
  move?: MoveId;
  aff?: MoveAffinity;
  /** your places it is aimed at */ to: Slot[];
  /** most it would do to one creature without a critical hit */ min?: number;
  max?: number;
  ko?: boolean;
  /** it gathers now and lands next turn */ next?: boolean;
}
/** What the foes are about to do, from the orders they already gave. A veiled boss shows nothing but that it acts. */
export function intents(s: BattleState, orders: readonly Command[]): Intent[] {
  const n = s.sides[1].active.length;
  return orders.flatMap((c, k): Intent[] => {
    const from = k < n ? k : s.sides[1].active.findIndex((_, x) => (at(s, 1, x).boss?.acts ?? 1) > 1),
      f = at(s, 1, from);
    if (!f || f.fainted || c.t === 'assist') return [];
    if (c.t === 'wait') return [{ from, kind: 'stunned', to: [] }];
    if (!f.charging && perksOf(f).some(p => p.veil)) return [{ from, kind: 'veiled', to: [] }];
    if (c.t === 'move') {
      const mv = MOVE[f.moves[c.slot]],
        base = { from, move: mv.id, aff: mv.aff };
      if (isSelfOnly(mv)) return [{ ...base, kind: 'care', to: [] }];
      const to = mv.spread ? standing(s, 0) : [aimed(s, 1, c.at)];
      if (mv.cat === 'status') return [{ ...base, kind: 'hex', to }];
      const rows = to.map(t => ({ t, f: forecast(s, 1, c.slot, from, t)! })),
        worst = rows.reduce((a, b) => (b.f.max > a.f.max ? b : a)),
        gathers = !!mv.charge && f.charging !== mv.id;
      return [
        {
          ...base,
          kind: gathers
            ? 'gather'
            : mv.spread && to.length > 1
              ? 'spread'
              : mv.charge || worst.f.max >= at(s, 0, worst.t).max.hp * 0.4
                ? 'heavy'
                : 'strike',
          to,
          min: worst.f.min,
          max: worst.f.max,
          ko: rows.some(r => r.f.min >= at(s, 0, r.t).hp + at(s, 0, r.t).wardAmt),
          ...(gathers ? { next: true } : {}),
        },
      ];
    }
    if (c.t === 'joint') {
      const j = jointOf(s, 1, from, c.at);
      return [{ from, kind: 'joint', aff: j.aff, to: standing(s, 0), min: j.min, max: j.max, ko: j.min >= j.foe.hp + j.foe.wardAmt }];
    }
    if (c.t === 'brace' || c.t === 'cover' || c.t === 'switch' || c.t === 'item') return [{ from, kind: c.t, to: [] }];
    return [];
  });
}
