/** B68: the sim's bond bookkeeping that must live beside combat: who stood when a boss fell, and the Rift Guard ward. Both are no-ops for a run that never opted in. */
import type { GameState } from './GameState';
import { eachTarget } from './CoopSystem';

/** a boss fell: every fighter still standing records it in their OWN slot (a downed or absent partner earns nothing) */
export function bondBossDown(s: GameState, kind: string) {
  const mark = () => {
    const b = s.run.bond;
    if (!b.bosses.includes(kind) && b.bosses.length < 16) b.bosses.push(kind);
  };
  if (s.party) eachTarget(s, mark);
  else mark();
}
/** Rift Guard: the next hit on a warded fighter is softened (half, but never more than `extra` of max HP saved); one use, then the ward is spent. 1 (and no side effect) without a ward. */
export function wardFactor(s: GameState, damage: number): number {
  const f = s.fam;
  if (!f || f.bw === undefined || damage <= 0) return 1;
  if (s.time >= f.bw || f.mode === 'merge' || f.mode === 'gone') {
    f.bw = undefined;
    return 1;
  }
  const cap = s.player.maxHp * 0.12,
    saved = Math.min(damage * 0.5, cap);
  f.bw = undefined;
  return (damage - saved) / damage;
}
