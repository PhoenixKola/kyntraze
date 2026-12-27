import type { GameState, Bolt, Enemy } from './GameState';
import { BOLT_CAP, alive, driveGain } from './heroCast';
import { clamp } from '../core/Math';
import { blocked } from './CollisionSystem';
import { damageEnemy } from './damage';
import { asAuto } from './mastery/transient';
import { addTrace } from './SoraSeraph';

export function spawnBolt(
  s: GameState,
  o: {
    lock?: number;
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    speed: number;
    ttl: number;
    damage: number;
    radius: number;
    kind: Bolt['kind'];
    pierce: number;
    homing: number;
  },
) {
  if (s.hx.bolts.length >= BOLT_CAP) s.hx.bolts.shift();
  s.hx.bolts.push({
    id: s.nextId++,
    x: o.x,
    y: o.y,
    vx: o.dirX * o.speed,
    vy: o.dirY * o.speed,
    ttl: o.ttl,
    damage: o.damage,
    radius: o.radius,
    kind: o.kind,
    pierce: o.pierce,
    hits: [],
    homing: o.homing,
    form: s.player.form,
    ...(o.lock !== undefined ? { lock: o.lock } : {}),
  });
}
export function updateBolts(s: GameState, dt: number) {
  const bolts = s.hx.bolts;
  if (!bolts.length) return;
  const keep: Bolt[] = [];
  for (const b of bolts) {
    b.ttl -= dt;
    if (b.ttl <= 0) continue;
    const locked = b.lock !== undefined ? s.enemies.find(e => e.id === b.lock && alive(e) && !b.hits.includes(e.id)) : undefined;
    if (locked) {
      const sp = Math.hypot(b.vx, b.vy),
        want = Math.atan2(locked.y - b.y, locked.x - b.x),
        cur = Math.atan2(b.vy, b.vx);
      let da = want - cur;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const a = cur + clamp(da, -16 * dt, 16 * dt);
      b.vx = Math.cos(a) * sp;
      b.vy = Math.sin(a) * sp;
    } // an aimed needle chases its own target (turn rate capped), so it cannot slip past a moving foe
    else if (b.homing > 0) {
      // gentle steering toward the nearest enemy ahead, speed unchanged
      let best: Enemy | null = null,
        bd = 260 * 260;
      const sp = Math.hypot(b.vx, b.vy);
      for (const e of s.enemies) {
        if (!alive(e) || b.hits.includes(e.id)) continue;
        const dx = e.x - b.x,
          dy = e.y - b.y,
          d2 = dx * dx + dy * dy;
        if (d2 < bd && dx * b.vx + dy * b.vy > 0) {
          bd = d2;
          best = e;
        }
      }
      if (best) {
        const want = Math.atan2(best.y - b.y, best.x - b.x),
          cur = Math.atan2(b.vy, b.vx);
        let da = want - cur;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const a = cur + da * clamp(b.homing * 60 * dt, 0, 1);
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
      }
    }
    // swept movement: a fast thin bolt is tested every few pixels of its path, so it can never tunnel through a foe between two ticks
    const stepN = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6)),
      sx = (b.vx * dt) / stepN,
      sy = (b.vy * dt) / stepN;
    let dead = false,
      wall = false;
    for (let k = 0; k < stepN && !dead && !wall; k++) {
      b.x += sx;
      b.y += sy;
      if (blocked(b.x, b.y, 0)) {
        wall = true;
        break;
      }
      for (const e of s.enemies) {
        if (!alive(e) || b.hits.includes(e.id)) continue;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > (e.radius + b.radius) ** 2) continue;
        if (b.kind === 'volley') damageEnemy(s, e, b.damage, { proj: true, src: 'q' });
        else asAuto(s, () => damageEnemy(s, e, b.damage, { proj: true }));
        b.hits.push(e.id);
        if (b.kind === 'feather') addTrace(s, e);
        if (b.kind === 'needle') driveGain(s, 1.1);
        if (b.pierce <= 0) {
          dead = true;
          break;
        }
        b.pierce--;
      }
    }
    if (wall) continue;
    if (!dead) keep.push(b);
  }
  s.hx.bolts = keep;
}
