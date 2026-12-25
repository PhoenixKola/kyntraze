import type { GameState } from './GameState';
import { policyOf } from './FormSystem';
export function updateDrive(state: GameState, dt: number) {
  const p = state.player;
  p.formCooldown = Math.max(0, p.formCooldown - dt);
  if (p.form < 1) return;
  const pol = policyOf(state.hero);
  p.drive = Math.max(0, p.drive - pol.drain(p.form) * state.mods.formDrain * dt);
  if (p.drive <= 0) pol.end(state);
}
