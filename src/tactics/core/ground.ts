/** What the ground of a battle changes. Shared by the resolver and every preview, so a forecast never lies. */
import type { AbilityDef, Actor, BattleState } from './types';
import { RULES } from './rules';
import { clampRes } from './actors';

/** The multiplier the ground puts on one hit. `weak` is the target's weakness to it; `answered` says whether a dodge or parry blunted it. */
export function groundFactor(s: BattleState, tgt: Actor, ab: AbilityDef, weak: number, answered = false): number {
  const f = RULES.field;
  if (s.field === 'resonant') return weak > 1 ? f.resonant : 1;
  if (s.field === 'hardened' && tgt.side === 'enemy') return tgt.brk ? (tgt.brk.exposed ? f.opened : f.hardened) : 1;
  if (s.field === 'duel' && tgt.side === 'hero' && ab.reaction?.length && !answered) return f.unanswered;
  return 1;
}
export const driveGain = (s: BattleState, v: number) => (s.field === 'eclipse' ? Math.round(v * RULES.field.eclipse) : v);
export function perfectGift(s: BattleState, a: Actor) {
  if (s.field === 'duel') a.energy = clampRes(a.energy + RULES.field.perfectEnergy, RULES.energyMax);
}
