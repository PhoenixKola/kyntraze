/** Ending a cast early, for whatever reason. */
import type { GameState } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { cancelHero, interruptHero } from './HeroSystem';
import { REVERSAL, RIFT } from '../content/stillfire';

export const EVENT_CAP = 24;
export function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n });
  if (s.abilityEvents.length > EVENT_CAP) s.abilityEvents.splice(0, s.abilityEvents.length - EVENT_CAP);
}
/** End the cast now (dash, or a hit before release). The cooldown stays spent. */
export function cancelCast(s: GameState) {
  if (s.hero !== 'kai') {
    cancelHero(s);
    return;
  }
  if (!s.cast) return;
  if (s.cast.kind === 'reversal') s.player.reversalCooldown = Math.max(s.player.reversalCooldown, REVERSAL.cooldown * s.mods.sphereCd); // an escaped chain pays the full cooldown
  if (s.cast.kind === 'rift' && !s.cast.released)
    s.player.riftCooldown = Math.max(s.player.riftCooldown, RIFT.cancelCooldown * s.mods.beamCd); // a cancelled charge is never free
  emit(s, 'cast_cancel', s.player.x, s.player.y);
  s.cast = null;
}
/** A hit interrupts only the wind-up; once released the attack always completes. */
export function interruptOnHit(s: GameState) {
  if (s.hero !== 'kai') {
    interruptHero(s);
    return;
  }
  if (s.cast && !s.cast.released) cancelCast(s);
}
