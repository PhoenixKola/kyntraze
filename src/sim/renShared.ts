/** Helpers shared by Ren's two forms. */
import type { Enemy, GameState, HeroCast } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { REN_OD } from '../content/renCombat';
import { isBoss } from '../content/enemies';

export const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
export const byDistId = (x: number, y: number) => (a: Enemy, b: Enemy) =>
  (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2) || a.id - b.id;
export const odBit = (s: GameState) => (s.player.odT > 0 ? REN_OD.bit : 0);
export const renForm = (s: GameState) => s.hero === 'ren' && s.player.form >= 1;
export const fm = (s: GameState) => s.mods.formPower;
/** Boss bodies, boss parts, shielded or invulnerable enemies are never grabbed, pulled or displaced. */
export const fixed = (e: Enemy) => isBoss(e.kind) || !!e.part || !!e.ai?.invuln || (e.blockT ?? 0) > 0;
export function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number, tx?: number, ty?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n, ...(tx !== undefined ? { tx, ty } : {}) });
  if (s.abilityEvents.length > 40) s.abilityEvents.splice(0, s.abilityEvents.length - 40);
}
export const ringFx = (s: GameState, kind: 'slam' | 'ring' | 'rush', x: number, y: number, r: number, dur: number) => {
  s.hx.rings.push({ id: s.nextId++, x, y, r, t: 0, dur, kind });
  if (s.hx.rings.length > 24) s.hx.rings.shift();
};
export const once = (c: HeroCast, key: number) => {
  if (c.hits.includes(key)) return false;
  c.hits.push(key);
  return true;
};
