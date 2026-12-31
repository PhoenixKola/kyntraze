/** Helpers shared by Vex's two forms. */
import type { Enemy, GameState, VexFieldKind, VexField, HeroCast } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { isBoss } from '../content/enemies';
import { clamp, normalize } from '../core/Math';
import { damageEnemy } from './damage';
import { push, nearest } from './heroCast';
import { blocked } from './CollisionSystem';
import { bump } from '../b22/state';
import { freeAim } from './aim';
import { VEX1_V } from '../content/vexCombat';

export const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
export const byDistId = (x: number, y: number) => (a: Enemy, b: Enemy) =>
  (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2) || a.id - b.id;
export const legend = (s: GameState, id: string) => (s.b22.legendary as string[]).includes(id);
export const fixed = (e: Enemy) => isBoss(e.kind) || !!e.part || !!e.ai?.invuln || (e.blockT ?? 0) > 0;
export const FIELD_CAP = 12;
export function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number, tx?: number, ty?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n, ...(tx !== undefined ? { tx, ty } : {}) });
  if (s.abilityEvents.length > 40) s.abilityEvents.splice(0, s.abilityEvents.length - 40);
}
export const fields = (s: GameState) => (s.hx.vf ??= []);
export function addField(s: GameState, k: VexFieldKind, f: Omit<VexField, 'id' | 't' | 'hit' | 'k'>) {
  const a = fields(s);
  if (a.length >= FIELD_CAP) a.shift();
  a.push({ id: s.nextId++, k, t: 0, hit: [], ...f });
}
export const ringFx = (s: GameState, kind: 'slam' | 'ring' | 'rush', x: number, y: number, r: number, dur: number) => {
  s.hx.rings.push({ id: s.nextId++, x, y, r, t: 0, dur, kind });
  if (s.hx.rings.length > 24) s.hx.rings.shift();
};
export type Slot = 'q' | 'e' | 'r' | 'none';
/** One area hit, deterministic order (distance then id), capped target count; ordinary enemies are pushed outward, fixed ones never. Returns the number of enemies hurt. */
export function areaHit(
  s: GameState,
  x: number,
  y: number,
  r: number,
  dmg: number,
  pushPx: number,
  stagger: number,
  cap: number,
  /** 'slam': a flight landing, which belongs to no ability */ slot: Slot | 'slam',
): number {
  let n = 0;
  for (const e of s.enemies.filter(alive).sort(byDistId(x, y))) {
    if (n >= cap) break;
    const dx = e.x - x,
      dy = e.y - y,
      d = Math.hypot(dx, dy);
    if (d > r + e.radius) continue;
    const fall = 1 - 0.3 * clamp(d / r, 0, 1);
    if (
      !damageEnemy(s, e, dmg * fall, { area: true, slot: slot === 'slam' ? 'none' : slot, src: slot === 'none' ? 'v' : undefined }) &&
      pushPx > 0 &&
      !fixed(e)
    )
      push(s, e, dx || 0.01, dy || 0.01, (pushPx * fall) / 4, stagger * fall);
    n++;
  }
  return n;
}
/** distance from a point to a segment, with the position along it */
export function segDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0,
    dy = y1 - y0,
    l2 = dx * dx + dy * dy || 1,
    t = clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
  return { d: Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)), t };
}
export function freePoint(s: GameState, x: number, y: number): { x: number; y: number } {
  const p = s.player;
  let r = Math.hypot(x - p.x, y - p.y);
  const d = normalize(x - p.x, y - p.y);
  while (r > 0 && blocked(p.x + d.x * r, p.y + d.y * r, 0)) r -= 10;
  return { x: p.x + d.x * r, y: p.y + d.y * r };
}
export const coolMul = (s: GameState) => (s.player.form === 2 ? 0.9 : 1);
export function threatEvidence(s: GameState, hits: number) {
  // a real threat-timed answer: counts as a riposte (First Riposte / Exile's Measure) and arms Null Waltz
  if (hits <= 0) return;
  bump(s.b22, 'riposte', hits);
  if (s.player.form === 2) bump(s.b22, 'riposte.form', hits); // First Riposte is a Voidheart feat s.b22.vex.riposteT = s.time;
  if (legend(s, 'null_waltz') && s.time - (s.b22.legendCd.null_waltz ?? -99) > 8) {
    s.b22.legendCd.null_waltz = s.time;
    s.b22.vex.nullWaltz = 3;
    s.b22.vex.waltzAt = s.time + 0.2;
  }
}
export const isVAct = (c: HeroCast | null) => !!c && (c.act === 'abyssal_fang' || c.act === 'event_horizon');
export function vAim(s: GameState) {
  const fa = freeAim(s);
  if (fa) return { x: fa.x, y: fa.y };
  const t = nearest(s, VEX1_V.seek);
  return t ? normalize(t.x - s.player.x, t.y - s.player.y) : normalize(s.player.aimX, s.player.aimY);
}
/** An unreleased charge is cancelled for free (cooldown untouched); a released technique always finishes. */
export function cancelVexV(s: GameState) {
  const c = s.hx.act;
  if (c && isVAct(c) && !c.released) {
    s.hx.act = null;
    emit(s, 'vex_v_cancel', s.player.x, s.player.y);
  }
}
export const once = (f: VexField, key: number) => {
  const k = 1000 + key;
  if (f.hit.includes(k)) return false;
  f.hit.push(k);
  return true;
};
