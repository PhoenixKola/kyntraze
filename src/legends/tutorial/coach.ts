/** Contextual hints while you play. One short line at most, chosen from the position, never from anything hidden. */
import { CARD } from '../content/cards';
import { championActions, costOf, playsFor, unitsOf } from '../core/board';
import type { View } from '../core/types';

export interface Hint {
  id: string;
  text: string;
}
export function coachHint(v: View, opts: { opponentPassed?: boolean } = {}): Hint | null {
  const me = v.players[0];
  if (v.phase === 'over') return null;
  if (v.phase === 'mulligan')
    return me.mulliganed
      ? null
      : me.hand.some(c => CARD[c.card].cost >= 4 && CARD[c.card].kind !== 'champion')
        ? { id: 'swap', text: 'Cards that cost 4 or more are slow in the first rounds: consider replacing them.' }
        : { id: 'keep', text: 'Your hand looks playable. Keep it, or replace anything you do not want once.' };
  if (v.priority !== 0) return null;
  if (v.phase === 'block')
    return { id: 'block', text: 'Pick an attacker, then one of your ready units to block it. The red numbers forecast each lane.' };
  if (v.phase === 'window')
    return me.hand.some(c => playsFor(v, 0, c.iid).length)
      ? { id: 'answer', text: 'You can answer with a Reactive Technique. The newest answer resolves first.' }
      : null;
  const grow = championActions(v, 0);
  if (grow.some(a => a.type === 'awaken'))
    return { id: 'awaken', text: 'Your champion has met its condition. Press W (or AWAKEN) to grow stronger.' };
  if (grow.some(a => a.type === 'fuse'))
    return { id: 'fuse', text: 'Fusion is ready: your champion and familiar can become an Overdrive that lasts three more rounds.' };
  const ready = unitsOf(v, 0).some(u => !u.exhausted),
    affordable = me.hand.filter(c => playsFor(v, 0, c.iid).length);
  if (opts.opponentPassed && v.phase === 'main') return { id: 'passed', text: 'The opponent passed. If you pass too, the round ends.' };
  if (affordable.length && me.energy >= Math.min(...affordable.map(c => costOf(v, 0, CARD[c.card]))))
    return { id: 'spend', text: `You have ${me.energy} energy. Playing a card is usually better than banking it.` };
  if (v.token === 0 && !v.tokenUsed && ready)
    return { id: 'attack', text: 'You hold the attack token. Press A to attack with ready units.' };
  return null;
}
