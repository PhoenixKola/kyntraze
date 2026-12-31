/** The perfect-dodge counters of Ren, Sora, Vex and Astra. Fired by the first auto after the dodge, along that auto's own strike direction; the second beats (Vex's echo, Astra's collapse) live in `hx.pd.after`. */
import type { Enemy, GameState } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { COUNTER } from '../content/counters';
import { SORA } from '../content/heroKits';
import { isBoss } from '../content/enemies';
import { slideMove } from './CollisionSystem';
import { damageEnemy } from './damage';
import { spawnBolt } from './heroBolts';
import { faceOf } from './bodyPoints';
import { strikeHand } from './Strike';
import { takeCounter } from './perfectDodge';

const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under,
  dist = (e: Enemy, x: number, y: number) => Math.hypot(e.x - x, e.y - y);
const power = (s: GameState) => s.player.attackDamage * (s.player.form ? 1.4 * s.mods.formPower : 1);
const hit = (s: GameState, e: Enemy, dmg: number) => damageEnemy(s, e, dmg, { area: true, slot: 'none', kill: 'auto' });
const movable = (e: Enemy) => alive(e) && !e.part && !isBoss(e.kind);

const emit = (s: GameState, kind: AbilityEventKind, x: number, y: number, n: number, tx: number, ty: number) => {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n, tx, ty });
};
const reachOf = (s: GameState) =>
  s.hero === 'ren'
    ? COUNTER.ren.radius
    : s.hero === 'vex'
      ? COUNTER.vex.len
      : s.hero === 'sora'
        ? s.player.attackRange * COUNTER.sora.range
        : s.player.attackRange;

/** `struck`: the hero's own auto fired this tick. Otherwise (the dodge shoved everyone out of the auto's reach) the counter swings by itself as soon as a foe is inside its longer reach. */
export function heroCounter(s: GameState, struck: boolean) {
  const p = s.player,
    pd = s.hx.pd;
  if (!pd || pd.counter <= 0 || p.dashRemaining > 0) return; // the answer comes from where the dash lands
  if (!struck) {
    if (s.hx.act || s.cinema) return;
    let t: Enemy | null = null,
      bd = Infinity;
    for (const e of s.enemies) {
      const d = dist(e, p.x, p.y) - e.radius;
      if (alive(e) && d < bd) {
        bd = d;
        t = e;
      }
    }
    if (!t || bd > reachOf(s)) return;
    const d = Math.hypot(t.x - p.x, t.y - p.y) || 1,
      x = (t.x - p.x) / d,
      y = (t.y - p.y) / d,
      step = s.hx.strike.step;
    s.hx.strike = { x, y, t: s.time, step, hand: strikeHand(faceOf(x, y), x, y, step) };
    p.attackClock = p.attackPeriod;
  }
  const st = s.hx.strike;
  takeCounter(s);
  const near = s.enemies.filter(alive).sort((a, b) => dist(a, p.x, p.y) - dist(b, p.x, p.y)),
    t = near[0];
  if (!t) return;
  switch (s.hero) {
    case 'ren': {
      const C = COUNTER.ren;
      for (const e of near) {
        const d = dist(e, p.x, p.y);
        if (d > C.radius + e.radius) break;
        hit(s, e, power(s) * C.mul);
        if (movable(e)) slideMove(e, ((e.x - p.x) / (d || 1)) * C.push, ((e.y - p.y) / (d || 1)) * C.push, 0.12);
      }
      emit(s, 'hero_counter', p.x, p.y, C.radius, t.x, t.y);
      break;
    }
    case 'sora': {
      const C = COUNTER.sora,
        reach = near.filter(e => dist(e, p.x, p.y) <= p.attackRange * C.range + e.radius),
        aims = reach.length ? reach : [t];
      for (let i = 0; i < C.stars; i++) {
        const e = aims[i % aims.length],
          a = Math.atan2(e.y - p.y, e.x - p.x) + (i / (C.stars - 1) - 0.5) * C.fan,
          dx = Math.cos(a),
          dy = Math.sin(a);
        spawnBolt(s, {
          x: p.x + dx * 20,
          y: p.y + dy * 20,
          dirX: dx,
          dirY: dy,
          speed: C.speed,
          ttl: (p.attackRange * C.range + 120) / C.speed,
          damage: power(s) * C.mul,
          radius: C.radius,
          kind: 'needle',
          pierce: 0,
          homing: SORA.auto.homing,
          lock: e.id,
        });
      }
      emit(s, 'hero_counter', p.x, p.y, C.stars, t.x, t.y);
      break;
    }
    case 'vex': {
      const C = COUNTER.vex;
      let dx = st.x,
        dy = st.y,
        best = onSeam(s, p.x, p.y, dx, dy).length; // the line that takes the most foes, his strike's own line on a tie
      for (const e of near) {
        const d = dist(e, p.x, p.y);
        if (d > C.len) break;
        if (d < 1) continue;
        const x = (e.x - p.x) / d,
          y = (e.y - p.y) / d,
          n = onSeam(s, p.x, p.y, x, y).length;
        if (n > best) {
          best = n;
          dx = x;
          dy = y;
        }
      }
      st.x = dx;
      st.y = dy;
      st.hand = strikeHand(faceOf(dx, dy), dx, dy, st.step);
      seam(s, p.x, p.y, dx, dy);
      s.hx.pd!.after = { at: s.time + C.echoAt, x: p.x, y: p.y, dx, dy };
      emit(s, 'hero_counter', p.x, p.y, C.len, p.x + dx * C.len, p.y + dy * C.len);
      break;
    }
    case 'astra':
      s.hx.pd!.after = { at: s.time + COUNTER.astra.burstAt, x: t.x, y: t.y, dx: 0, dy: 0 };
      emit(s, 'hero_counter', p.x, p.y, COUNTER.astra.burst, t.x, t.y);
      break;
  }
}
function onSeam(s: GameState, x: number, y: number, dx: number, dy: number) {
  const C = COUNTER.vex;
  return s.enemies.filter(e => {
    const rx = e.x - x,
      ry = e.y - y,
      along = rx * dx + ry * dy;
    return alive(e) && along >= -e.radius && along <= C.len + e.radius && Math.abs(rx * dy - ry * dx) <= C.half + e.radius;
  });
}
function seam(s: GameState, x: number, y: number, dx: number, dy: number) {
  for (const e of onSeam(s, x, y, dx, dy)) hit(s, e, power(s) * COUNTER.vex.mul);
}
export function tickCounterAfter(s: GameState, dt: number) {
  const pd = s.hx.pd,
    a = pd?.after;
  if (!pd || !a) return;
  if (s.time < a.at) {
    if (s.hero === 'astra')
      for (const e of s.enemies) {
        const d = dist(e, a.x, a.y);
        if (!movable(e) || d > COUNTER.astra.pull + e.radius || d < 14) continue;
        const v = Math.min(COUNTER.astra.pullSpeed, d / dt);
        slideMove(e, ((a.x - e.x) / d) * v, ((a.y - e.y) / d) * v, dt);
      }
    return;
  }
  pd.after = undefined;
  if (s.hero === 'vex') {
    seam(s, a.x, a.y, a.dx, a.dy);
    emit(s, 'hero_counter_after', a.x, a.y, COUNTER.vex.len, a.x + a.dx * COUNTER.vex.len, a.y + a.dy * COUNTER.vex.len);
  } else if (s.hero === 'astra') {
    for (const e of s.enemies) if (alive(e) && dist(e, a.x, a.y) <= COUNTER.astra.burst + e.radius) hit(s, e, power(s) * COUNTER.astra.mul);
    emit(s, 'hero_counter_after', a.x, a.y, COUNTER.astra.burst, a.x, a.y);
  }
}
