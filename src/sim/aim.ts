/** What the player's pointer and movement ask for, shared by every kit. */
import type { InputState, GameState } from './GameState';
import { RIFT } from '../content/stillfire';

/** Called every tick with the raw input: remembers the last pointer / stick direction. */
/** The free aim only while it is fresh (pointer / right stick), else null: Lance, Dragonfang, Nova, Cannon and the Rift all aim with this. */
export function freeAim(s: GameState): { x: number; y: number; d?: number } | null {
  const a = s.aim;
  return a.src !== 'none' && s.time - a.at <= RIFT.aimHold ? { x: a.x, y: a.y, d: a.src === 'pointer' ? a.d : undefined } : null;
}
/** One press toggles flight; a second press lands (with the dive slam once it has been airborne long enough). Flight that cannot start (cooldown, no Drive) or has ended drops the toggle. Plain flyHeld still works as a hold. */
export function flyIntent(s: GameState, input: InputState): boolean {
  const p = s.player;
  if (input.flyToggle) p.flyOn = !p.flyOn;
  if (p.flyOn && p.flyT === 0 && (p.flyCd > 0 || p.drive < 12 || p.form < 1)) p.flyOn = false;
  return !!input.flyHeld || p.flyOn;
}
