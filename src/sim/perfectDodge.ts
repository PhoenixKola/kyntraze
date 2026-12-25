/** The perfect dodge (solo standard runs; Mastery Rules keep their own evade): a dash that carries the hero through a real attack staggers and shoves the foes around them and arms a counter. The next auto fires at once and spends it; what it does is each hero's own (heroCounters.ts, Kai's in KaiCombat.ts). */
import type { GameState } from './GameState';
import { isBoss } from '../content/enemies';
import { slideMove } from './CollisionSystem';

export const PDODGE = { cd: 1.4, counter: 1.6, mul: 3, radius: 150, stagger: 0.8, push: 520, iframes: 0.45 } as const;

export function perfectDodge(s: GameState, src: string) {
  const p = s.player;
  if (s.mastery || s.party || s.phase !== 'running' || p.dashRemaining <= 0 || src === 'contact') return false;
  const pd = (s.hx.pd ??= { cd: 0, counter: 0, n: 0 });
  if (pd.cd > 0) return false;
  pd.cd = PDODGE.cd;
  pd.counter = PDODGE.counter;
  pd.n++;
  pd.stun = { ids: [], until: s.time + PDODGE.stagger };
  p.invulnerable = Math.max(p.invulnerable, PDODGE.iframes);
  p.attackClock = Math.min(p.attackClock, 0);
  for (const e of s.enemies) {
    if (e.hp <= 0 || e.part || isBoss(e.kind)) continue;
    const dx = e.x - p.x,
      dy = e.y - p.y,
      d = Math.hypot(dx, dy);
    if (d > PDODGE.radius + e.radius) continue;
    e.stagger = Math.max(e.stagger, PDODGE.stagger);
    pd.stun.ids.push(e.id);
    if (e.mode === 'windup') {
      e.mode = 'recover';
      e.modeT = 0;
    }
    const k = d || 1;
    slideMove(e, (dx / k) * PDODGE.push, (dy / k) * PDODGE.push, 0.12);
  }
  s.abilityEvents.push({ id: s.nextId++, kind: s.hero === 'kai' ? 'kai_dodge' : 'hero_dodge', x: p.x, y: p.y, n: pd.n });
  return true;
}
export function tickPerfectDodge(s: GameState, dt: number) {
  const pd = s.hx.pd;
  if (!pd) return;
  pd.cd = Math.max(0, pd.cd - dt);
  pd.counter = Math.max(0, pd.counter - dt);
  const st = pd.stun;
  if (!st) return;
  const left = st.until - s.time; // the counter's own hit stagger must not cut the dodge's stagger short
  if (left <= 0) {
    pd.stun = undefined;
    return;
  }
  for (const e of s.enemies) if (e.hp > 0 && st.ids.includes(e.id)) e.stagger = Math.max(e.stagger, left);
}
/** Spends the armed counter; true when there was one. */
export function takeCounter(s: GameState): boolean {
  const pd = s.hx.pd;
  if (!pd || pd.counter <= 0) return false;
  pd.counter = 0;
  return true;
}
