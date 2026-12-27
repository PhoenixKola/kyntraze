/** Reading the opponent: who acts first, and what the techniques it has already shown would do to you. Nothing here uses a technique the player has not seen. */
import { MOVE } from '../content/moves';
import { activeOf, effSpeed, forecast, type BattleState } from './battle';
import type { MoveId } from './types';

/** Who acts first if you use the technique in `slot` (or any ordinary one) and the opponent answers with an ordinary one, or with what it is charging. */
export function firstToAct(s: BattleState, slot: number | null): 'you' | 'them' | 'even' {
  const me = activeOf(s, 0),
    foe = activeOf(s, 1),
    late = (f: typeof me) => ((f.st.daze ?? 0) > 0 ? 10 : 0),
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
/** The opponent's shown attacks against the creature at `to` in your team, hardest first. */
export function threats(s: BattleState, seen: readonly MoveId[], to = s.sides[0].active): Threat[] {
  const view: BattleState = { ...s, sides: [{ ...s.sides[0], active: to }, s.sides[1]] },
    foe = activeOf(view, 1),
    target = activeOf(view, 0);
  return seen
    .flatMap(id => {
      const slot = foe.moves.indexOf(id),
        f = slot < 0 ? null : forecast(view, 1, slot);
      if (!f || f.move.cat === 'status') return [];
      return [{ id, name: f.move.name, min: f.min, max: f.max, ko: f.min >= target.hp + target.wardAmt }];
    })
    .sort((a, b) => b.max - a.max);
}
