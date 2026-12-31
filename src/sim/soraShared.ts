/** Helpers shared by Sora's two forms. */
import type { Enemy, GameState, SoraField } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { SORA_OD } from '../content/soraCombat';
import { isBoss } from '../content/enemies';
import { clamp, normalize } from '../core/Math';
import { damageEnemy } from './damage';
import { push } from './heroCast';
import { blocked } from './CollisionSystem';

export const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
export const byDistId = (x: number, y: number) => (a: Enemy, b: Enemy) =>
  (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2) || a.id - b.id;
export const odBit = (s: GameState) => (s.player.odT > 0 ? SORA_OD.bit : 0);
export const soraForm = (s: GameState) => s.hero === 'sora' && s.player.form >= 1;
export const fm = (s: GameState) => s.mods.formPower;
/** Boss bodies, boss parts, shielded or invulnerable enemies are never held, pulled or displaced. */
export const fixed = (e: Enemy) => isBoss(e.kind) || !!e.part || !!e.ai?.invuln || (e.blockT ?? 0) > 0;
export const FIELD_CAP = 10,
  BOLT_CAP = 90;
export function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number, tx?: number, ty?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n, ...(tx !== undefined ? { tx, ty } : {}) });
  if (s.abilityEvents.length > 40) s.abilityEvents.splice(0, s.abilityEvents.length - 40);
}
export const fields = (s: GameState) => (s.hx.sf ??= []);
export function addField(s: GameState, f: Omit<SoraField, 'id' | 't' | 'hit'>) {
  const a = fields(s);
  if (a.length >= FIELD_CAP) a.shift();
  a.push({ id: s.nextId++, t: 0, hit: [], ...f });
}
/** One area hit, deterministic order (distance then id), capped target count; ordinary enemies are pushed outward, fixed ones never. Returns the ids hurt. */
export function areaHit(
  s: GameState,
  x: number,
  y: number,
  r: number,
  dmg: number,
  pushPx: number,
  stagger: number,
  cap: number,
  /** 'slam': a flight landing, which belongs to no ability */ slot: 'q' | 'e' | 'r' | 'none' | 'slam',
  ids?: number[],
): number {
  let n = 0;
  for (const e of s.enemies.filter(alive).sort(byDistId(x, y))) {
    if (n >= cap) break;
    const dx = e.x - x,
      dy = e.y - y,
      d = Math.hypot(dx, dy);
    if (d > r + e.radius) continue;
    const fall = 1 - 0.35 * clamp(d / r, 0, 1);
    if (
      !damageEnemy(s, e, dmg * fall, { area: true, slot: slot === 'slam' ? 'none' : slot, src: slot === 'none' ? 'v' : undefined }) &&
      pushPx > 0 &&
      !fixed(e)
    )
      push(s, e, dx || 0.01, dy || 0.01, (pushPx * fall) / 4, stagger * fall);
    ids?.push(e.id);
    n++;
  }
  return n;
}
export const ringFx = (s: GameState, kind: 'slam' | 'ring' | 'horizon', x: number, y: number, r: number, dur: number) => {
  s.hx.rings.push({ id: s.nextId++, x, y, r, t: 0, dur, kind });
  if (s.hx.rings.length > 24) s.hx.rings.shift();
};
/** nearest free point on the way from the fighter to a wanted ground point (a mark never sits inside a wall) */
export function freePoint(s: GameState, x: number, y: number): { x: number; y: number } {
  const p = s.player;
  let r = Math.hypot(x - p.x, y - p.y);
  const d = normalize(x - p.x, y - p.y);
  while (r > 0 && blocked(p.x + d.x * r, p.y + d.y * r, 0)) r -= 10;
  return { x: p.x + d.x * r, y: p.y + d.y * r };
}
